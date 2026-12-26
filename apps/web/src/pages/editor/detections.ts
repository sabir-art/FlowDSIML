import { matchText } from '@flowdsiml/core';
import type { Json } from '@flowdsiml/supabase-types';
import { clipRect, mapRect, type Layout, type Rect } from './format/format';
import { asMasks, type StepRow } from './types';

/**
 * ED-01 : données personnelles repérées à la capture (`element_meta.pii` : type et boîte, jamais le texte) et encore
 * lisibles. Logique pure, testée ; `private.pii_open` (bilan gardé à la publication) suit les mêmes règles.
 *  - floutée à la capture : les pixels sont déjà remplacés ;
 *  - couverte par une zone de l'éditeur, en entier : retirer la zone la fait réapparaître ;
 *  - ignorée par l'auteur, ou sortie du cadre par un changement de format.
 * S'y ajoutent, dans l'éditeur seulement, les boutons et liens relevés à la capture (`element_meta.targets`) dont le
 * libellé est un nom que la détection d'alors ne voyait pas (« Élodie LEFÈVRE »).
 */
export interface Detection {
  /** Rang dans `element_meta.pii` ; au-delà de la liste : rang d'un bouton ou lien relevé (`missedTargets`). */
  index: number;
  type: string;
  /** Boîte relative au cadre actuel ; null : boîte absente ou illisible, comptée mais pas montrée. */
  rect: Rect | null;
}
type PiiEntry = { type?: unknown; rect?: unknown; blurred?: unknown; ignored?: unknown };
type Step = Pick<StepRow, 'blurs' | 'element_meta'> & Partial<Pick<StepRow, 'original'>>;

/** Arrondi des zones à 4 décimales, dans l'éditeur. */
const TOLERANCE = 0.002;

const entries = (step: Step): PiiEntry[] => {
  const pii = (step.element_meta as { pii?: unknown } | null)?.pii;
  return Array.isArray(pii) ? (pii as PiiEntry[]) : [];
};
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function asRect(v: unknown): Rect | null {
  const r = v as Partial<Rect> | null | undefined;
  return r && num(r.x) && num(r.y) && num(r.w) && num(r.h) ? { x: r.x, y: r.y, w: r.w, h: r.h } : null;
}
function asLayout(original: unknown): Layout | null {
  const l = (original as { layout?: Partial<Layout> } | null | undefined)?.layout;
  return l &&
    num(l.ox) &&
    num(l.oy) &&
    num(l.dw) &&
    num(l.dh) &&
    num(l.tw) &&
    num(l.th) &&
    l.tw > 0 &&
    l.th > 0
    ? (l as Layout)
    : null;
}

/** Une ellipse laisse voir les coins de sa boîte : elle ne couvre jamais une donnée. */
const covers = (zone: Rect & { shape?: string }, r: Rect) =>
  zone.shape !== 'ellipse' &&
  zone.x <= r.x + TOLERANCE &&
  zone.y <= r.y + TOLERANCE &&
  zone.x + zone.w >= r.x + r.w - TOLERANCE &&
  zone.y + zone.h >= r.y + r.h - TOLERANCE;

/** Boutons et liens relevés dont le libellé est un nom, hors des boîtes déjà repérées. */
function missedTargets(step: Step): PiiEntry[] {
  const targets = (step.element_meta as { targets?: unknown } | null)?.targets;
  if (!Array.isArray(targets)) return [];
  const known = entries(step).flatMap((p) => asRect(p?.rect) ?? []);
  return (targets as Array<{ label?: unknown; rect?: unknown } | null>).flatMap((t): PiiEntry[] => {
    const r = asRect(t?.rect);
    if (!r || typeof t?.label !== 'string' || !matchText(t.label).some((m) => m.type === 'name')) return [];
    const over = known.some((k) => k.x < r.x + r.w && r.x < k.x + k.w && k.y < r.y + r.h && r.y < k.y + k.h);
    return over ? [] : [{ type: 'name', rect: r }];
  });
}

/** Données repérées et encore lisibles sur l'étape. */
export function openDetections(step: Step): Detection[] {
  const zones = asMasks(step.blurs);
  const layout = asLayout(step.original);
  return [...entries(step), ...missedTargets(step)].flatMap((p, index): Detection[] => {
    if (p?.blurred === true || p?.ignored === true) return [];
    const type = typeof p?.type === 'string' ? p.type : 'zone';
    const raw = asRect(p?.rect);
    if (!raw) return [{ index, type, rect: null }];
    const rect = clipRect(layout ? mapRect(raw, layout) : raw);
    if (!rect || zones.some((z) => covers(z, rect))) return [];
    return [{ index, type, rect }];
  });
}

/** Détections ignorées par l'auteur, avec leur rang dans `element_meta.pii`. */
export const ignoredEntries = (step: Step): Array<{ index: number; type: string }> =>
  entries(step).flatMap((p, index) =>
    p?.blurred !== true && p?.ignored === true
      ? [{ index, type: typeof p.type === 'string' ? p.type : 'zone' }]
      : [],
  );
/** Leur type seul : dites dans le bilan de Publier. */
export const ignoredDetections = (step: Step): string[] => ignoredEntries(step).map((d) => d.type);

/** `element_meta` avec une détection ignorée de nouveau signalée. */
export function restoreDetection(step: Step, index: number): Json {
  return {
    ...((step.element_meta as Record<string, unknown> | null) ?? {}),
    pii: entries(step).map((p, i) => (i === index ? { ...p, ignored: false } : p)),
  } as unknown as Json;
}

const TYPES = ['name', 'nir', 'phone', 'email', 'address', 'birthdate', 'iban', 'identifier'];
/** Clé du libellé d'une donnée (« Nom », « Adresse e-mail »…). */
export const typeKey = (type: string) => `type_${TYPES.includes(type) ? type : 'zone'}`;

/** `element_meta` avec une détection ignorée. */
export function ignoreDetection(step: Step, index: number): Json {
  return {
    ...((step.element_meta as Record<string, unknown> | null) ?? {}),
    // Un bouton relevé rejoint la liste une fois ignoré : la base ne le compte pas non plus
    pii: [...entries(step), ...missedTargets(step)].flatMap((p, i) =>
      i === index ? [{ ...p, ignored: true }] : i < entries(step).length ? [p] : [],
    ),
  } as unknown as Json;
}

/** Zone de flou posée sur une détection : un peu plus large que le texte, sans sortir du cadre. */
export function zoneOver(rect: Rect): Rect {
  const pad = 0.004;
  const x = Math.max(0, rect.x - pad);
  const y = Math.max(0, rect.y - pad);
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  return {
    x: r4(x),
    y: r4(y),
    w: r4(Math.min(1, rect.x + rect.w + pad) - x),
    h: r4(Math.min(1, rect.y + rect.h + pad) - y),
  };
}
