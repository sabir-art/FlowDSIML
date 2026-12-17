import { MASK_INTENSITY } from '@flowdsiml/manifest';
import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * Outils « plus tard », groupe 2 : zones floutées ajoutées à une étape capture (panneau « Flou ou masque »), classe M,
 * C au-delà de 25 zones (seuil commun, §1.2). Fonction pure : chaque zone est un rectangle en % de la capture, ajouté
 * après les zones existantes, comme une zone tracée dans l'éditeur (forme rectangle, intensité par défaut). Retirer un
 * flou n'a pas d'outil (explique seulement, grille critère 3). Testé par agentBlur.test.ts.
 */
export const BLUR_TOOLS: ReadonlySet<string> = new Set(['add_blur_zones']);

type Patch = Record<string, unknown>;
const isObj = (v: unknown): v is Patch => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (code: 'UNKNOWN_TARGET' | 'BAD_INPUT' | 'NO_CHANGE'): EditResult => ({ ok: false, code });
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
// Même arrondi que le tracé de l'éditeur (Canvas.tsx)
const r4 = (n: number) => Math.round(n * 10000) / 10000;
const STYLES = ['blur', 'pixels', 'solid'];
const ZONE_KEYS = new Set(['x', 'y', 'w', 'h', 'style']);

export function planBlur(input: Patch, snap: EditSnapshot): EditResult {
  for (const k of Object.keys(input)) if (k !== 'step' && k !== 'zones') return bad('BAD_INPUT');
  const s = String(input.step ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = i >= 0 ? snap.steps[i] : undefined;
  if (!step) return bad('UNKNOWN_TARGET');
  // Une zone floute une capture : étapes image avec leur capture seulement
  if (step.kind !== 'image' || !step.image_path) return bad('BAD_INPUT');
  if (!Array.isArray(input.zones) || !input.zones.length) return bad('BAD_INPUT');
  const added: Patch[] = [];
  for (const z of input.zones) {
    if (!isObj(z) || Object.keys(z).some((k) => !ZONE_KEYS.has(k))) return bad('BAD_INPUT');
    const x = num(z.x, 0, 100);
    const y = num(z.y, 0, 100);
    const w = num(z.w, 1, 100);
    const h = num(z.h, 1, 100);
    if (x === null || y === null || w === null || h === null) return bad('BAD_INPUT');
    if (x + w > 100.01 || y + h > 100.01) return bad('BAD_INPUT');
    if (z.style !== undefined && (typeof z.style !== 'string' || !STYLES.includes(z.style)))
      return bad('BAD_INPUT');
    added.push({
      x: r4(x / 100),
      y: r4(y / 100),
      w: r4(w / 100),
      h: r4(h / 100),
      intensity: MASK_INTENSITY.initial,
      ...(z.style && z.style !== 'blur' ? { style: z.style } : {}),
    });
  }
  const was = Array.isArray(step.blurs) ? (step.blurs as Patch[]) : [];
  const next = [...was, ...added];
  return {
    ok: true,
    edit: {
      tool: 'add_blur_zones',
      step: i + 1,
      part: 'step',
      count: 1,
      changes: [{ table: 'steps', id: step.id, before: { blurs: was }, after: { blurs: next } }],
      preview: [
        {
          field: 'blurZones',
          kind: 'setting',
          before: String(was.length),
          after: String(next.length),
          step: i + 1,
        },
      ],
    },
  };
}
