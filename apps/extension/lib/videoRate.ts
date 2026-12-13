import { AUDIO_BPS, MAX_BYTES, MAX_MS } from './video';

/**
 * VIDEO-ZOOM-01 §4, option B (décision du propriétaire du 08/12) : la limite d'envoi reste de 50 Mo, le débit
 * s'adapte pour que toute vidéo de 10 min au plus tienne dedans, son compris. Fonctions pures, testées.
 *  - Base : 1,5 Mb/s si la capture fait au moins 1 000 px de haut, sinon 1 Mb/s ; plancher de 300 kb/s.
 *  - Budget : 95 % de 50 Mio pour le fichier principal (image et son). La webcam est un fichier à part.
 *  - Durée connue (gravure des masques) : min(base, budget / durée − son).
 *  - Durée inconnue (enregistrement en direct) : paliers de −20 % ; toutes les 10 s, le palier le plus haut tel
 *    que « ce palier pendant 60 s, puis le plancher jusqu'à 10 min » tienne encore, octets déjà produits comptés
 *    pour leur taille réelle. On ne remonte jamais.
 */
export const RATE_BUDGET_BYTES = Math.floor(MAX_BYTES * 0.95);
export const BASE_HD_BPS = 1_500_000;
export const BASE_BPS = 1_000_000;
export const FLOOR_BPS = 300_000;
/** Hauteur de capture à partir de laquelle la base est celle du 1 080 p. */
export const HD_MIN_HEIGHT = 1000;
/** Intervalle entre deux décisions, et durée pendant laquelle un palier doit pouvoir tenir. */
export const RATE_CHECK_MS = 10_000;
export const RATE_LOOK_MS = 60_000;

/** Débit image de départ selon la hauteur de la capture. */
export function baseBps(height: number | null | undefined): number {
  return (height ?? 0) >= HD_MIN_HEIGHT ? BASE_HD_BPS : BASE_BPS;
}

/** Paliers de −20 % de la base au plancher (dernier palier : le plancher). */
export function rateTiers(base: number, floor = FLOOR_BPS): number[] {
  const out: number[] = [];
  for (let r = base; r > floor; r = Math.floor((r * 0.8) / 1000) * 1000) out.push(r);
  out.push(floor);
  return out;
}

/** Débit image pour une vidéo de durée connue : la base tant qu'elle tient, puis budget / durée − son. */
export function knownDurationBps(
  durationMs: number,
  height: number | null | undefined,
  budgetBytes = RATE_BUDGET_BYTES,
): number {
  const base = baseBps(height);
  if (!(durationMs > 0)) return base;
  const fit = Math.floor((budgetBytes * 8) / (durationMs / 1000) - AUDIO_BPS);
  return Math.max(FLOOR_BPS, Math.min(base, fit));
}

export interface RatePlan {
  tiers: number[];
  budgetBytes: number;
  maxMs: number;
  lookMs: number;
  audioBps: number;
}

/** Plan d'un enregistrement en direct ; `scale` (e2e seulement) raccourcit le temps et le budget d'autant. */
export function ratePlan(height: number | null | undefined, scale = 1): RatePlan {
  const s = scale > 1 ? scale : 1;
  return {
    tiers: rateTiers(baseBps(height)),
    budgetBytes: Math.floor(RATE_BUDGET_BYTES / s),
    maxMs: MAX_MS / s,
    lookMs: RATE_LOOK_MS / s,
    audioBps: AUDIO_BPS,
  };
}

/**
 * Palier à tenir maintenant : le plus haut, au plus `current`, tel que le garder `lookMs` puis passer au plancher
 * jusqu'à `maxMs` tienne dans le budget, compte tenu des octets déjà produits. Au pire, le plancher.
 */
export function nextTier(plan: RatePlan, current: number, usedBytes: number, elapsedMs: number): number {
  const left = Math.max(0, plan.maxMs - elapsedMs) / 1000;
  const look = Math.min(plan.lookMs / 1000, left);
  const floor = plan.tiers[plan.tiers.length - 1]!;
  const bytes = (bps: number, s: number) => ((bps + plan.audioBps) * s) / 8;
  for (const r of plan.tiers) {
    if (r > current) continue;
    if (usedBytes + bytes(r, look) + bytes(floor, left - look) <= plan.budgetBytes) return r;
  }
  return floor;
}

// ===== Dernier recours : images par seconde, puis résolution (décision du chef, lot 5 du 12/12) =====
// Au plancher, l'encodeur VP9 de Chrome peut produire bien plus que le débit visé (contenu très animé : environ
// 3,3 Mb/s mesurés pour 300 kb/s visés). La projection se fait alors sur le débit réellement produit ; tant
// qu'elle dépasse le budget, on baisse d'abord les images par seconde, puis la résolution (540 px de haut au
// moins), une marche par contrôle, sans jamais remonter.

/** Images par seconde de la piste de l'onglet, de la plus haute à la plus basse. */
export const FPS_TIERS = [30, 20, 15, 10, 5];
/** Échelles de l'image, après les images par seconde. */
export const SCALE_TIERS = [0.75, 0.5];
/** Hauteur d'image sous laquelle on ne descend pas. */
export const MIN_SCALED_HEIGHT = 540;
/** Fenêtre de mesure minimale du débit produit (deux tranches de 1 s de MediaRecorder). */
export const MEASURE_MIN_MS = 2000;

export interface ImageState {
  /** Images par seconde actuelles de la piste. */
  fps: number;
  /** Échelle actuelle de l'image (1 : taille de l'onglet). */
  scale: number;
  /** Hauteur de l'image à l'échelle 1. */
  height: number;
}
export type ImageStep = { fps: number } | { scale: number } | null;

/** Octets projetés à `maxMs` si le débit réellement produit (`measuredBps`, image et son) se maintient. */
export function projectedBytes(
  plan: RatePlan,
  usedBytes: number,
  elapsedMs: number,
  measuredBps: number,
): number {
  const left = Math.max(0, plan.maxMs - elapsedMs) / 1000;
  return usedBytes + (measuredBps * left) / 8;
}

/**
 * Marche suivante quand le débit visé est déjà au plancher et que la projection sur le débit produit dépasse le
 * budget : images par seconde d'abord, résolution ensuite ; null si la vidéo tient, ou s'il n'y a plus de marche.
 */
export function nextImageStep(
  plan: RatePlan,
  img: ImageState,
  usedBytes: number,
  elapsedMs: number,
  measuredBps: number,
  /** Résolution permise : seulement au plancher du débit, quand plus aucun nouveau morceau ne démarre. */
  scaleOk = true,
): ImageStep {
  if (projectedBytes(plan, usedBytes, elapsedMs, measuredBps) <= plan.budgetBytes) return null;
  const fps = FPS_TIERS.find((f) => f < img.fps);
  if (fps !== undefined) return { fps };
  if (!scaleOk) return null;
  const scale = SCALE_TIERS.find((s) => s < img.scale && Math.round(img.height * s) >= MIN_SCALED_HEIGHT);
  return scale !== undefined ? { scale } : null;
}

/** Piste vidéo réglable (MediaStreamTrack, ou un double dans les tests). */
export interface ConstrainableTrack {
  applyConstraints(c: MediaTrackConstraints): Promise<void>;
}

/** Applique l'état d'image à la piste de l'onglet : images par seconde au plus, taille au plus. */
export function applyImage(
  track: ConstrainableTrack,
  img: ImageState,
  size: { w: number; h: number },
): Promise<void> {
  return track.applyConstraints({
    frameRate: { max: img.fps },
    width: { max: Math.round(size.w * img.scale) },
    height: { max: Math.round(size.h * img.scale) },
  });
}

/** L'encodeur dépasse le débit visé de plus de 25 % : baisser ce débit ne sert à rien (ajustement du 13/12). */
export const OVERSHOOT = 1.25;

/** Marches d'image dues : débit visé au plancher, ou encodeur au-delà de 125 % du débit visé (image seule). */
export function imageDue(plan: RatePlan, bps: number, measuredBps: number): boolean {
  return bps <= plan.tiers[plan.tiers.length - 1]! || measuredBps - plan.audioBps > OVERSHOOT * bps;
}

export interface RateState {
  /** Débit image visé du morceau en cours. */
  bps: number;
  img: ImageState;
  /** Dernière mesure : octets produits et temps enregistré à ce moment. */
  mark: { bytes: number; at: number };
}

/**
 * Contrôle périodique complet (enregistreur et simulation) : palier de débit d'après les octets produits, et,
 * sur une fenêtre d'au moins `MEASURE_MIN_MS`, marche d'image si elle est due et si la projection sur le débit
 * produit dépasse le budget. `bps` : nouveau palier (nouveau morceau) ; `step` : marche d'image à appliquer.
 */
export function rateCheck(
  plan: RatePlan,
  s: RateState,
  usedBytes: number,
  elapsedMs: number,
): { state: RateState; bps?: number; step?: ImageStep } {
  const next = nextTier(plan, s.bps, usedBytes, elapsedMs);
  const bps = next < s.bps ? next : undefined;
  const win = elapsedMs - s.mark.at;
  if (win < MEASURE_MIN_MS) return { state: { ...s, bps: bps ?? s.bps }, bps };
  const measured = ((usedBytes - s.mark.bytes) * 8) / (win / 1000);
  const mark = { bytes: usedBytes, at: elapsedMs };
  // Taille d'image changée seulement au plancher, sans nouveau palier à ce contrôle : aucun nouvel enregistreur ne
  // démarre ensuite sur une piste redimensionnée (précaution : le banc du 13/12 a fait tomber le document en
  // relançant un enregistreur après applyConstraints sur la piste de sa toile ; non vérifiable sans vrai onglet)
  const floor = plan.tiers[plan.tiers.length - 1]!;
  const step = imageDue(plan, s.bps, measured)
    ? nextImageStep(plan, s.img, usedBytes, elapsedMs, measured, s.bps <= floor && bps === undefined)
    : null;
  const img = step ? { ...s.img, ...step } : s.img;
  return { state: { bps: bps ?? s.bps, img, mark }, bps, step: step ?? undefined };
}
