import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';
import { layerRefs, shortName } from './agentContentDeletes';

/**
 * Derniers outils « plus tard » (spec agent-01-outils-plus-tard.md §1, §2) : images posées par-dessus la capture d'une
 * étape (`options.images`). Fonctions pures, classe M ; testé par agentImageLayers.test.ts.
 *  - add_image_layer : image de la médiathèque posée au centre, à 30 % de la largeur, au-dessus des autres. Le fichier
 *    est copié dans les captures de la démo après « Appliquer » (agentImageLayerRun.ts), comme dans l'éditeur.
 *  - set_image_layer : position (centre), largeur, opacité, texte alternatif, masquée ; seuls les champs donnés changent.
 */
export const IMAGE_LAYER_TOOLS: ReadonlySet<string> = new Set(['add_image_layer', 'set_image_layer']);

type Patch = Record<string, unknown>;
/** 10 images par étape au plus (comme l'éditeur, lib/layers.ts). */
const MAX_LAYERS = 10;
const ALT_MAX = 120;
const LAYER_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

const objOf = (v: unknown): Patch => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Patch) : {});
type Layer = { id?: string; x?: number; y?: number; w?: number; h?: number; opacity?: number } & Patch;
const layersOf = (step: { options?: unknown }): Layer[] => {
  const raw = objOf(step.options).images;
  return Array.isArray(raw) ? (raw as Layer[]) : [];
};

function stepRef(snap: EditSnapshot, ref: unknown) {
  const s = String(ref ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = snap.steps[i];
  return step ? { step, n: i + 1 } : null;
}

// ===== Position en mots : 9 zones (en haut / au milieu / en bas × à gauche / au centre / à droite) =====
export type Zone = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';
/** Zone du centre d'une image (fractions de la capture). */
export function zoneOf(cx: number, cy: number): Zone {
  const col = cx < 1 / 3 ? 'l' : cx < 2 / 3 ? 'c' : 'r';
  const row = cy < 1 / 3 ? 't' : cy < 2 / 3 ? 'm' : 'b';
  return `${row}${col}` as Zone;
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;
const pct = (v: number) => Math.round(v * 100);

// ===== add_image_layer =====
export function planAddImageLayer(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input))
    if (!['step', 'media', 'alt'].includes(k)) return { ok: false, code: 'BAD_INPUT' };
  const at = stepRef(snap, input.step);
  if (!at) return { ok: false, code: 'UNKNOWN_TARGET' };
  // Étape sans capture (texte, écran de fin, chapitre) : rien où poser une image
  if (at.step.kind !== 'image' || !at.step.image_path) return { ok: false, code: 'NO_CAPTURE' };
  const media = (snap.media ?? []).find((m) => m.id === input.media);
  if (!media || !LAYER_TYPES.includes(media.mime)) return { ok: false, code: 'MEDIA_NOT_FOUND' };
  if (layersOf(at.step).length >= MAX_LAYERS)
    return { ok: false, code: 'LAYERS_FULL', params: { n: at.n, max: MAX_LAYERS } };
  if (input.alt !== undefined && typeof input.alt !== 'string') return { ok: false, code: 'BAD_INPUT' };
  // Texte alternatif proposé par l'agent ; vide : image décorative (dit dans l'aperçu)
  const alt = String(input.alt ?? '').trim();
  if (alt.length > ALT_MAX || /[{}]/.test(alt)) return { ok: false, code: 'BAD_INPUT' };
  const preview: PreviewLine[] = [
    { field: 'layerAdded', kind: 'setting', before: '', after: shortName(media.name), step: at.n },
    { field: 'layerAltAdded', kind: 'setting', before: '', after: alt, step: at.n },
  ];
  return {
    ok: true,
    edit: {
      tool: 'add_image_layer',
      step: at.n,
      part: 'step',
      count: 1,
      // Les champs changés sont connus après la copie du fichier (agentImageLayerRun.ts)
      changes: [],
      preview,
      imageLayer: {
        stepId: at.step.id,
        media: { id: media.id, name: media.name, path: media.path, mime: media.mime },
        alt,
      },
    },
  };
}

// ===== set_image_layer =====
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;

export function planSetImageLayer(input: Patch, snap: EditSnapshot): EditResult {
  const KEYS = ['layer', 'x', 'y', 'w', 'opacity', 'alt', 'hidden'];
  for (const k of Object.keys(input)) if (!KEYS.includes(k)) return { ok: false, code: 'BAD_INPUT' };
  const ref = String(input.layer ?? '').trim();
  let found: { si: number; li: number } | null = null;
  for (const [si, s] of snap.steps.entries()) {
    const li = layerRefs(s).findIndex((r) => r.id === ref);
    if (li >= 0) {
      found = { si, li };
      break;
    }
  }
  if (!ref || !found) return { ok: false, code: 'LAYER_NOT_FOUND' };
  const step = snap.steps[found.si]!;
  const n = found.si + 1;
  const list = layersOf(step);
  const l = list[found.li]!;
  const [x0, y0, w0, h0] = [l.x ?? 0, l.y ?? 0, l.w ?? 0.3, l.h ?? 0.3];
  // Valeurs demandées, en % de la capture ; une valeur hors bornes est refusée (jamais ramenée en silence)
  const has = (k: string) => input[k] !== undefined;
  const cx = has('x') ? num(input.x, 0, 100) : (x0 + w0 / 2) * 100;
  const cy = has('y') ? num(input.y, 0, 100) : (y0 + h0 / 2) * 100;
  const wp = has('w') ? num(input.w, 5, 100) : w0 * 100;
  const op = has('opacity') ? num(input.opacity, 10, 100) : null;
  if (cx === null || cy === null || wp === null || (has('opacity') && op === null))
    return { ok: false, code: 'BAD_INPUT' };
  if (
    has('alt') &&
    (typeof input.alt !== 'string' || input.alt.trim().length > ALT_MAX || /[{}]/.test(input.alt))
  )
    return { ok: false, code: 'BAD_INPUT' };
  if (has('hidden') && typeof input.hidden !== 'boolean') return { ok: false, code: 'BAD_INPUT' };

  // Largeur nouvelle, hauteur dans les mêmes proportions ; le centre est gardé s'il n'est pas donné
  // L'image reste dans la capture (le manifeste borne x, y, w, h entre 0 et 1) : au plus près du centre demandé
  let w = wp / 100;
  let h = w0 > 0 ? (w * h0) / w0 : h0;
  if (h > 1) {
    w = h0 > 0 ? w0 / h0 : w;
    h = 1;
  }
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max));
  const next: Layer = { ...l };
  if (has('x') || has('y') || has('w')) {
    next.x = r4(clamp(cx / 100 - w / 2, 1 - w));
    next.y = r4(clamp(cy / 100 - h / 2, 1 - h));
    next.w = r4(w);
    next.h = r4(h);
  }
  if (op !== null) next.opacity = op;
  if (has('alt')) {
    const alt = String(input.alt).trim();
    if (alt) next.alt = alt;
    else delete next.alt;
  }
  if (has('hidden')) {
    if (input.hidden) next.hidden = true;
    else delete next.hidden;
  }

  const preview: PreviewLine[] = [];
  const line = (field: PreviewLine['field'], before: string, after: string) =>
    preview.push({ field, kind: 'setting', before, after, step: n });
  // Position : seulement si le centre change (une largeur seule garde le centre)
  const moved =
    Math.round(cx * 100) !== Math.round((x0 + w0 / 2) * 10000) ||
    Math.round(cy * 100) !== Math.round((y0 + h0 / 2) * 10000);
  if (moved) {
    const z0 = zoneOf(x0 + w0 / 2, y0 + h0 / 2);
    const z1 = zoneOf(cx / 100, cy / 100);
    // Même zone : « Position : déplacée légèrement »
    line('layerPos', z0, z1 === z0 ? '|same' : z1);
  }
  if (has('w') && pct(w) !== pct(w0)) line('layerSize', String(pct(w0)), String(pct(w)));
  const op0 = typeof l.opacity === 'number' ? l.opacity : 100;
  if (op !== null && op !== op0) line('layerOpacity', String(op0), String(op));
  const alt0 = typeof l.alt === 'string' ? l.alt : '';
  const alt1 = typeof next.alt === 'string' ? next.alt : '';
  if (alt1 !== alt0) line('layerAlt', alt0, alt1);
  const hid0 = l.hidden === true;
  const hid1 = next.hidden === true;
  if (hid1 !== hid0) line('layerHidden', String(hid0), String(hid1));
  if (!preview.length) return { ok: false, code: 'NO_CHANGE' };

  const opts = objOf(step.options);
  const after = { ...opts, images: list.map((x, i) => (i === found!.li ? next : x)) };
  // Seul « masquée » change : « Masquer l’image » → « Image masquée » (ou « Afficher »)
  const onlyHidden = preview.length === 1 && preview[0]!.field === 'layerHidden';
  return {
    ok: true,
    edit: {
      tool: 'set_image_layer',
      step: n,
      part: 'step',
      count: preview.length,
      changes: [{ table: 'steps', id: step.id, before: { options: opts }, after: { options: after } }],
      preview,
      ...(onlyHidden ? { labelKey: hid1 ? 'set_image_layer_hide' : 'set_image_layer_show' } : {}),
    },
  };
}
