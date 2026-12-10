/**
 * AGENT-01 · `add_hotspot` : éléments désignables d'une étape et validation de l'appel (arbitrage du 09/12, option a).
 * Une bulle de l'agent ne se pose que sur un élément désigné, jamais à une position devinée :
 *  - capture image : l'élément cliqué à la capture (`element_meta`), cible `clicked` ;
 *  - page HTML : un élément repéré à la capture (`html_meta.links`), cible = son sélecteur.
 * Fonctions pures, sans écran (la carte arrive avec la spec UX). Testé par agentHotspotTarget.test.ts.
 */
import { inlineLabelValue, matchText } from '@flowdsiml/core';
import { asCrop } from '@flowdsiml/player-core';

export interface TargetStep {
  id: string;
  kind: string;
  element_meta?: unknown;
  html_meta?: unknown;
  /** Recadrage de la capture (`options.crop`) : les bulles sont relatives au cadre. */
  options?: unknown;
  /** Zones floutées de l'éditeur (relatives au cadre) : aucun élément dessous n'est proposé ni nommé. */
  blurs?: unknown;
}
export type Rect = { x: number; y: number; w: number; h: number };
/** Élément désignable, tel que l'agent le voit : identifiant, libellé, type, et rôle pour un élément relevé. */
export interface Target {
  id: string;
  label: string;
  kind: 'clicked' | 'element';
  role?: TargetRole;
  /** Capture image : position en mots (« top right »), pour choisir entre homonymes et la dire. */
  where?: string;
}
/** AGENT-01 (b) : rôles relevés par l'extension (`element_meta.targets`, liste fermée). */
export const TARGET_ROLES = [
  'link',
  'button',
  'textbox',
  'checkbox',
  'radio',
  'combobox',
  'tab',
  'menuitem',
  'switch',
  'other',
] as const;
export type TargetRole = (typeof TARGET_ROLES)[number];
export type Resolved =
  | { kind: 'rect'; rect: Rect; label: string; id: string; role?: TargetRole }
  | { kind: 'sel'; sel: string; label: string };

const MAX_TARGETS = 100;
/** Élément cliqué + 60 éléments relevés au plus (extension). */
const MAX_IMAGE_TARGETS = 60;
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const r4 = (v: number) => Math.round(v * 10000) / 10000;
const clean = (v: unknown, max = 80) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * Boîte relative à l'image entière → relative au cadre de l'étape recadrée, comme l'extension à l'envoi (intoCrop)
 * et le lecteur à l'affichage. Bornée au cadre ; null si elle en sort entièrement.
 */
function intoFrame(r: Rect, options: unknown): Rect | null {
  const crop = asCrop(isRec(options) ? options.crop : null);
  if (!crop) return r;
  const x1 = Math.max(0, (r.x - crop.x) / crop.w);
  const y1 = Math.max(0, (r.y - crop.y) / crop.h);
  const x2 = Math.min(1, (r.x + r.w - crop.x) / crop.w);
  const y2 = Math.min(1, (r.y + r.h - crop.y) / crop.h);
  if (x2 - x1 <= 0 || y2 - y1 <= 0) return null;
  return { x: r4(x1), y: r4(y1), w: r4(x2 - x1), h: r4(y2 - y1) };
}

/** Boîte relative de l'élément cliqué à la capture (0 à 1), ou null si elle manque ou sort de l'écran. */
function clickedRect(meta: unknown, options?: unknown): { rect: Rect; label: string } | null {
  if (!isRec(meta) || !isRec(meta.element) || !isRec(meta.viewport)) return null;
  const vw = num(meta.viewport.width);
  const vh = num(meta.viewport.height);
  const [l, t, w, h] = ['left', 'top', 'width', 'height'].map((k) =>
    num((meta.element as Record<string, unknown>)[k]),
  );
  if (!(vw > 0 && vh > 0 && w! > 0 && h! > 0) || [l, t].some((x) => Number.isNaN(x))) return null;
  const rect = { x: r4(l! / vw), y: r4(t! / vh), w: r4(w! / vw), h: r4(h! / vh) };
  if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > 1.0001 || rect.y + rect.h > 1.0001) return null;
  const framed = intoFrame(rect, options);
  return framed ? { rect: framed, label: clean(meta.label) || clean(meta.tag) } : null;
}

/** Position en mots d'une boîte (spec agent-01-elements §1) : tiers vertical et horizontal de son centre. */
export function whereOf(r: Rect): { v: 'top' | 'middle' | 'bottom'; h: 'left' | 'center' | 'right' } {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  return {
    v: cy < 1 / 3 ? 'top' : cy < 2 / 3 ? 'middle' : 'bottom',
    h: cx < 1 / 3 ? 'left' : cx < 2 / 3 ? 'center' : 'right',
  };
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Zones floutées de l'étape (éditeur), relatives au cadre. */
function blurRects(blurs: unknown): Rect[] {
  if (!Array.isArray(blurs)) return [];
  return blurs.flatMap((b) => {
    if (!isRec(b)) return [];
    const r = { x: num(b.x), y: num(b.y), w: num(b.w), h: num(b.h) };
    return Object.values(r).every((v) => !Number.isNaN(v)) && r.w > 0 && r.h > 0 ? [r] : [];
  });
}

/** Libellé contenant une donnée personnelle (e-mail, téléphone, IBAN…) : jamais nommé. */
const personal = (label: string) => matchText(label).length > 0 || inlineLabelValue(label) !== null;

export type ImageTarget = { id: string; rect: Rect; label: string; role?: TargetRole };

/**
 * AGENT-01 (b) : éléments désignables d'une capture image, dans le cadre de l'étape. L'élément cliqué, puis les
 * éléments relevés à la capture (`element_meta.targets`). Jamais un élément hors du cadre, sous un flou de l'éditeur
 * ou dont le libellé contient une donnée personnelle : il n'est ni proposé ni nommé, comme un élément introuvable.
 */
export function imageTargets(step: TargetStep): ImageTarget[] {
  const blurs = blurRects(step.blurs);
  const shown = (rect: Rect, label: string) => !blurs.some((b) => overlaps(rect, b)) && !personal(label);
  const out: ImageTarget[] = [];
  const c = clickedRect(step.element_meta, step.options);
  if (c && shown(c.rect, c.label)) out.push({ id: 'clicked', rect: c.rect, label: c.label });
  const list =
    isRec(step.element_meta) && Array.isArray(step.element_meta.targets) ? step.element_meta.targets : [];
  const seen = new Set<string>();
  for (const t of list) {
    if (out.length > MAX_IMAGE_TARGETS) break;
    if (!isRec(t) || typeof t.id !== 'string' || !/^t\d{1,3}$/.test(t.id) || seen.has(t.id)) continue;
    const r = isRec(t.rect)
      ? { x: num(t.rect.x), y: num(t.rect.y), w: num(t.rect.w), h: num(t.rect.h) }
      : null;
    if (!r || Object.values(r).some((v) => Number.isNaN(v)) || r.w <= 0 || r.h <= 0) continue;
    if (r.x < 0 || r.y < 0 || r.x + r.w > 1.0001 || r.y + r.h > 1.0001) continue;
    const label = clean(t.label);
    if (!label) continue;
    const rect = intoFrame({ x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) }, step.options);
    if (!rect || !shown(rect, label)) continue;
    const role = (TARGET_ROLES as readonly string[]).includes(t.role as string)
      ? (t.role as TargetRole)
      : 'other';
    seen.add(t.id);
    out.push({ id: t.id, rect, label, role });
  }
  return out;
}

/**
 * Libellés des éléments relevés entièrement hors du cadrage de l'étape (spec §3 : « en dehors du cadrage »). Jamais un
 * libellé avec une donnée personnelle. Un flou de l'éditeur est relatif au cadre : il ne peut pas les couvrir.
 */
export function croppedOutLabels(step: TargetStep): string[] {
  if (step.kind !== 'image' || !isRec(step.element_meta) || !Array.isArray(step.element_meta.targets))
    return [];
  return step.element_meta.targets.flatMap((t) => {
    if (!isRec(t) || !isRec(t.rect)) return [];
    const r = { x: num(t.rect.x), y: num(t.rect.y), w: num(t.rect.w), h: num(t.rect.h) };
    if (Object.values(r).some((v) => Number.isNaN(v)) || r.w <= 0 || r.h <= 0) return [];
    const label = clean(t.label);
    return label && !personal(label) && !intoFrame(r, step.options) ? [label] : [];
  });
}

/** Capture image avec au moins l'élément cliqué ou une liste d'éléments (sinon : image importée, vidéo). */
export function hasCaptureMeta(step: TargetStep): boolean {
  if (step.kind !== 'image' || !isRec(step.element_meta)) return false;
  return isRec(step.element_meta.element) || Array.isArray(step.element_meta.targets);
}

/** Éléments de la page HTML repérés à la capture : sélecteur unique et libellé, sans l'adresse visée. */
function pageElements(meta: unknown): Array<{ sel: string; label: string }> {
  if (!isRec(meta) || !Array.isArray(meta.links)) return [];
  const seen = new Set<string>();
  const out: Array<{ sel: string; label: string }> = [];
  for (const l of meta.links) {
    if (!isRec(l)) continue;
    const sel = typeof l.sel === 'string' ? l.sel.trim() : '';
    if (!sel || sel.length > 500 || seen.has(sel)) continue;
    seen.add(sel);
    out.push({ sel, label: clean(l.label) });
    if (out.length >= MAX_TARGETS) break;
  }
  return out;
}

/** Éléments désignables d'une étape (lus par l'agent avant d'appeler add_hotspot). */
export function targetsOf(step: TargetStep): Target[] {
  if (step.kind === 'image')
    return imageTargets(step).map((t) => {
      const w = whereOf(t.rect);
      const where = `${w.v} ${w.h}`;
      return t.id === 'clicked'
        ? { id: t.id, label: t.label, kind: 'clicked', where }
        : { id: t.id, label: t.label, kind: 'element', role: t.role, where };
    });
  if (step.kind === 'html')
    return pageElements(step.html_meta).map((e) => ({ id: e.sel, label: e.label, kind: 'element' }));
  return [];
}

/** Cible désignée → boîte (capture) ou sélecteur (page HTML) ; null si elle n'est pas un élément connu de l'étape. */
export function resolveTarget(step: TargetStep, target: string): Resolved | null {
  if (step.kind === 'image') {
    const t = imageTargets(step).find((x) => x.id === target);
    return t
      ? { kind: 'rect', rect: t.rect, label: t.label, id: t.id, ...(t.role ? { role: t.role } : {}) }
      : null;
  }
  if (step.kind === 'html') {
    const e = pageElements(step.html_meta).find((x) => x.sel === target);
    return e ? { kind: 'sel', sel: e.sel, label: e.label } : null;
  }
  return null;
}

export type AddHotspotCheck =
  | { ok: true; step: TargetStep; n: number; target: Resolved; title: string; body: string }
  | { ok: false; code: 'UNKNOWN_TARGET' | 'NO_ELEMENT' | 'BAD_INPUT' };

/** Validation de l'appel add_hotspot contre la démo ouverte (étape par numéro ou identifiant). */
export function checkAddHotspot(input: Record<string, unknown>, steps: TargetStep[]): AddHotspotCheck {
  const ref = String(input.step ?? '').trim();
  const i = /^\d{1,4}$/.test(ref) ? Number(ref) - 1 : steps.findIndex((s) => s.id === ref);
  const step = i >= 0 ? steps[i] : undefined;
  if (!step) return { ok: false, code: 'UNKNOWN_TARGET' };
  const title = input.title === undefined ? '' : input.title;
  const body = input.body === undefined ? '' : input.body;
  if (typeof title !== 'string' || typeof body !== 'string' || title.length > 200 || body.length > 4000)
    return { ok: false, code: 'BAD_INPUT' };
  if (typeof input.target !== 'string' || !input.target.trim()) return { ok: false, code: 'BAD_INPUT' };
  const target = resolveTarget(step, input.target.trim());
  // Aucune position devinée : sans élément connu, pas de bulle
  if (!target) return { ok: false, code: 'NO_ELEMENT' };
  return { ok: true, step, n: i + 1, target, title, body };
}
