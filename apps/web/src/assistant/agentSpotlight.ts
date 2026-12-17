import { FREE_SPOTLIGHT } from '@flowdsiml/manifest';
import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * Outils « plus tard », groupe 2 : projecteur de la démo ouverte (panneau « Projecteur », EXT-02 §6.3), classe M.
 * Fonction pure : allumé ou éteint, taille du halo (px sur une capture de 1 280 px) et assombrissement (%), aux bornes du
 * panneau. Les clés données remplacent celles de `settings.spotlight` ; le reste est gardé. Testé par
 * agentSpotlight.test.ts.
 */
export const SPOTLIGHT_TOOLS: ReadonlySet<string> = new Set(['set_spotlight']);

type Patch = Record<string, unknown>;
const isObj = (v: unknown): v is Patch => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });
const KEYS = new Set(['enabled', 'size', 'dim']);
const within = (n: unknown, r: { min: number; max: number }) =>
  typeof n === 'number' && Number.isFinite(n) && n >= r.min && n <= r.max ? Math.round(n) : null;

export function planSpotlight(input: Patch, snap: EditSnapshot): EditResult {
  const demo = snap.demo;
  if (!demo) return bad('UNKNOWN_TARGET');
  for (const k of Object.keys(input)) if (!KEYS.has(k)) return bad('BAD_INPUT');
  if (input.enabled !== undefined && typeof input.enabled !== 'boolean') return bad('BAD_INPUT');
  const size = input.size === undefined ? undefined : within(input.size, FREE_SPOTLIGHT.size);
  const dim = input.dim === undefined ? undefined : within(input.dim, FREE_SPOTLIGHT.dim);
  if (size === null || dim === null) return bad('BAD_INPUT');

  const settings = isObj(demo.settings) ? demo.settings : {};
  const raw = isObj(settings.spotlight) ? settings.spotlight : {};
  // Valeurs montrées dans le panneau (freeSpotlightOf) : réglage absent = valeur initiale
  const cur = {
    enabled: raw.enabled === true,
    size: within(raw.size, FREE_SPOTLIGHT.size) ?? FREE_SPOTLIGHT.size.initial,
    dim: within(raw.dim, FREE_SPOTLIGHT.dim) ?? FREE_SPOTLIGHT.dim.initial,
  };
  // Une taille ou un assombrissement donné seul allume le projecteur
  const enabled =
    input.enabled === undefined
      ? size !== undefined || dim !== undefined
        ? true
        : cur.enabled
      : input.enabled;
  const out = { enabled, size: size ?? cur.size, dim: dim ?? cur.dim };

  const preview: PreviewLine[] = [];
  const line = (field: PreviewLine['field'], before: unknown, after: unknown) =>
    preview.push({ field, kind: 'setting', before: String(before), after: String(after), step: 0 });
  if (out.enabled !== cur.enabled) line('spotlight', cur.enabled, out.enabled);
  // Taille et assombrissement : montrés seulement quand le projecteur reste ou devient allumé
  if (out.enabled && out.size !== cur.size) line('spotlightSize', cur.size, out.size);
  if (out.enabled && out.dim !== cur.dim) line('spotlightDim', cur.dim, out.dim);
  if (!preview.length) return bad('NO_CHANGE');
  const next: Patch = { ...settings, spotlight: { ...raw, ...out } };
  return {
    ok: true,
    edit: {
      tool: 'set_spotlight',
      step: 0,
      part: 'spotlight',
      count: preview.length,
      changes: [{ table: 'demos', id: demo.id, before: { settings }, after: { settings: next } }],
      preview,
    },
  };
}
