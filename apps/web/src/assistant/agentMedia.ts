import { asCrop, reframe, type CropRect } from '@flowdsiml/player-core';
import type { Change, Edit, EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 A3c : zoom, recadrage et liens des bulles (docs/tech/assistant-agent.md §1.5, §1.6). Fonctions pures : l'entrée
 * du modèle est validée contre la démo ouverte et traduite en changements de champs (avant / après), annulables comme
 * les textes. Le recadrage reprend la règle de l'éditeur (capture/crop.ts) : non destructif, bulles, flous, zoom,
 * champ de saisie et images ajoutées ramenés dans le nouveau cadre. Testé par agentMedia.test.ts.
 */
export const MEDIA_TOOLS: ReadonlySet<string> = new Set(['set_zoom', 'set_crop', 'set_link', 'unlink']);

type Patch = Record<string, unknown>;
type Box = { x: number; y: number; w: number; h: number };
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });
const isObj = (v: unknown): v is Patch => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// NUM-01 : nombre et unité insécables
const pct = (v: number) => `${Math.round(v * 100)}\u202f%`;
const edit = (e: Omit<Edit, 'count'>): EditResult =>
  e.changes.some((c) => !same(c.before, c.after))
    ? { ok: true, edit: { ...e, count: e.preview.length } }
    : bad('NO_CHANGE');

function stepRef(snap: EditSnapshot, ref: unknown) {
  const s = String(ref ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = i >= 0 ? snap.steps[i] : undefined;
  return step ? { step, n: i + 1 } : null;
}
function hotspotRef(snap: EditSnapshot, id: unknown) {
  const h = snap.hotspots.find((x) => x.id === id);
  if (!h) return null;
  const n = snap.steps.findIndex((s) => s.id === h.step_id) + 1;
  const bubble =
    snap.hotspots
      .filter((x) => x.step_id === h.step_id)
      .sort((a, b) => a.position - b.position)
      .indexOf(h) + 1;
  return n > 0 ? { h, n, bubble } : null;
}
/** Action d'une bulle en mots : « Étape suivante », « Aller à l'étape 4 »… (clé et valeur, traduites à l'écran). */
function actionText(snap: EditSnapshot, action: unknown): string {
  const a = isObj(action) ? action : {};
  if (a.type === 'goto') return `goto:${snap.steps.findIndex((s) => s.id === a.stepId) + 1}`;
  return String(a.type ?? 'next');
}

// ===== Zoom =====
function setZoom(input: Patch, snap: EditSnapshot): EditResult {
  const r = stepRef(snap, input.step);
  if (!r) return bad('UNKNOWN_TARGET');
  const scale = input.scale === undefined ? 2 : num(input.scale, 1, 4);
  const x = input.x === undefined ? 50 : num(input.x, 0, 100);
  const y = input.y === undefined ? 50 : num(input.y, 0, 100);
  if (scale === null || x === null || y === null) return bad('BAD_INPUT');
  const was = isObj(r.step.zoom) ? r.step.zoom : null;
  // Échelle 1 : plus de zoom
  const next = scale === 1 ? null : { ...(was ?? {}), x: x / 100, y: y / 100, scale };
  // Recette UX A3d : l'échelle seule (« ×2 »), jamais les coordonnées ; centre sur une bulle : « |on:titre » ; même
  // échelle, autre centre : « |moved ». La carte rend « ×2, centré sur la bulle « … » » ou « ×2, zone déplacée »
  const show = (z: Patch | null) => (z && typeof z.scale === 'number' ? `×${z.scale}` : '');
  // Centre sur une bulle de l'étape : « ×2, centré sur la bulle « … » » (recette UX A3c), jamais de coordonnées
  const on =
    next &&
    snap.hotspots.find(
      (h) =>
        h.step_id === r.step.id &&
        h.title.trim() &&
        x / 100 >= h.x &&
        x / 100 <= h.x + h.w &&
        y / 100 >= h.y &&
        y / 100 <= h.y + h.h,
    );
  const after = on
    ? `${show(next)}|on:${on.title.trim()}`
    : show(next) && show(next) === show(was)
      ? `${show(next)}|moved`
      : show(next);
  const preview: PreviewLine[] = [{ field: 'zoom', kind: 'setting', before: show(was), after, step: r.n }];
  return edit({
    tool: 'set_zoom',
    step: r.n,
    part: 'zoom',
    changes: [{ table: 'steps', id: r.step.id, before: { zoom: was }, after: { zoom: next } }],
    preview,
  });
}

// ===== Recadrage (règle de capture/crop.ts) =====
function setCrop(input: Patch, snap: EditSnapshot): EditResult {
  const r = stepRef(snap, input.step);
  if (!r) return bad('UNKNOWN_TARGET');
  if (r.step.kind !== 'image' || !r.step.image_path) return bad('BAD_INPUT');
  const vals = ['x', 'y', 'w', 'h'].map((k) =>
    input[k] === undefined
      ? k === 'w' || k === 'h'
        ? 100
        : 0
      : num(input[k], k === 'w' || k === 'h' ? 2 : 0, 100),
  );
  if (vals.some((v) => v === null)) return bad('BAD_INPUT');
  const [x, y, w, h] = (vals as number[]).map((v) => v / 100) as [number, number, number, number];
  if (x + w > 1.0001 || y + h > 1.0001) return bad('BAD_INPUT');
  const full = x === 0 && y === 0 && w === 1 && h === 1;
  const to: CropRect | null = full ? null : asCrop({ x, y, w, h });
  const raw = isObj(r.step.options) ? r.step.options : {};
  const from = asCrop(raw.crop);
  const changes: Change[] = [];
  for (const hs of snap.hotspots.filter((b) => b.step_id === r.step.id)) {
    const box = { x: hs.x, y: hs.y, w: hs.w, h: hs.h };
    const next = reframe(box, from, to);
    changes.push({ table: 'hotspots', id: hs.id, before: box, after: next as Box });
  }
  const opts: Patch = { ...raw };
  if (to) opts.crop = to;
  else delete opts.crop;
  const anim = raw.animation as { type?: string; field?: Box | null } | undefined;
  if (anim?.type === 'typing' && anim.field)
    opts.animation = { ...anim, field: reframe(anim.field, from, to) };
  if (Array.isArray(raw.images))
    opts.images = (raw.images as Box[]).map((l) => ({
      ...l,
      ...reframe({ x: l.x, y: l.y, w: l.w, h: l.h }, from, to),
    }));
  const before: Patch = { options: raw };
  const after: Patch = { options: opts };
  if (Array.isArray(r.step.blurs) && r.step.blurs.length) {
    before.blurs = r.step.blurs;
    after.blurs = (r.step.blurs as Box[]).map((b) => reframe(b, from, to));
  }
  const z = isObj(r.step.zoom) ? r.step.zoom : null;
  if (z && typeof z.x === 'number' && typeof z.y === 'number') {
    before.zoom = z;
    after.zoom = { ...z, ...reframe({ x: z.x, y: z.y }, from, to) };
  }
  changes.unshift({ table: 'steps', id: r.step.id, before, after });
  const show = (c: CropRect | null) => (c ? `${pct(c.w)} × ${pct(c.h)}` : '');
  return edit({
    tool: 'set_crop',
    step: r.n,
    part: 'crop',
    changes,
    preview: [{ field: 'crop', kind: 'setting', before: show(from), after: show(to), step: r.n }],
  });
}

// ===== Liens des bulles =====
function setLink(input: Patch, snap: EditSnapshot): EditResult {
  const hs = hotspotRef(snap, input.zone);
  const target = stepRef(snap, input.step);
  if (!hs || !target) return bad('UNKNOWN_TARGET');
  if (target.step.id === hs.h.step_id) return bad('BAD_INPUT');
  const after = { type: 'goto', stepId: target.step.id };
  return edit({
    tool: 'set_link',
    step: hs.n,
    part: 'bubble',
    bubble: hs.bubble,
    changes: [{ table: 'hotspots', id: hs.h.id, before: { action: hs.h.action }, after: { action: after } }],
    preview: [
      {
        field: 'action',
        kind: 'setting',
        before: actionText(snap, hs.h.action),
        after: actionText(snap, after),
        step: hs.n,
        bubble: hs.bubble,
      },
    ],
  });
}

function unlink(input: Patch, snap: EditSnapshot): EditResult {
  const zones = input.zones;
  if (!Array.isArray(zones) || !zones.length || zones.length > 100) return bad('BAD_INPUT');
  const changes: Change[] = [];
  const preview: PreviewLine[] = [];
  for (const z of zones) {
    const hs = hotspotRef(snap, z);
    if (!hs) return bad('UNKNOWN_TARGET');
    const a = isObj(hs.h.action) ? hs.h.action : {};
    if (a.type !== 'goto') continue;
    changes.push({
      table: 'hotspots',
      id: hs.h.id,
      before: { action: hs.h.action },
      after: { action: { type: 'next' } },
    });
    preview.push({
      field: 'action',
      kind: 'setting',
      before: actionText(snap, hs.h.action),
      after: 'next',
      step: hs.n,
      bubble: hs.bubble,
    });
  }
  if (!changes.length) return bad('NO_CHANGE');
  return edit({
    tool: 'unlink',
    step: preview[0]!.step,
    part: 'bubble',
    bubble: preview[0]!.bubble,
    changes,
    preview,
  });
}

export function planMedia(tool: string, input: Patch, snap: EditSnapshot): EditResult {
  switch (tool) {
    case 'set_zoom':
      return setZoom(input, snap);
    case 'set_crop':
      return setCrop(input, snap);
    case 'set_link':
      return setLink(input, snap);
    default:
      return unlink(input, snap);
  }
}
