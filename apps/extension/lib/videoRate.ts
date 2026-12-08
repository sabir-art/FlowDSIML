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
