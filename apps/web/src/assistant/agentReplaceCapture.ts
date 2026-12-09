import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 · `replace_capture` (spec agent-01-outils-reportes.md §2) : la capture d'une étape remplacée par une image
 * déjà importée dans la médiathèque, désignée par son identifiant (lu avec list_media). Bulles, flous et zoom sont
 * gardés ; si la nouvelle image n'a pas les mêmes proportions, la carte compte ce qui peut ne plus correspondre.
 * Fonction pure ; le panneau fait le remplacement après « Appliquer ». Testé par agentReplaceCapture.test.ts.
 */
export const REPLACE_CAPTURE_TOOLS: ReadonlySet<string> = new Set(['replace_capture']);

export interface MediaRow {
  id: string;
  name: string;
  path: string;
  mime: string;
  width: number | null;
  height: number | null;
  created_at: string;
}

/** Écart de proportions au-delà duquel bulles, flous et zoom peuvent ne plus tomber au bon endroit. */
const RATIO_TOLERANCE = 0.01;

export function planReplaceCapture(input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  const ref = String(input.step ?? '').trim();
  const i = /^\d{1,4}$/.test(ref) ? Number(ref) - 1 : snap.steps.findIndex((s) => s.id === ref);
  const step = i >= 0 ? snap.steps[i] : undefined;
  if (!step || step.kind !== 'image') return { ok: false, code: 'UNKNOWN_TARGET' };
  const media = (snap.media ?? []).find((m) => m.id === input.media);
  if (!media || !['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(media.mime))
    return { ok: false, code: 'UNKNOWN_TARGET' };
  // Ce qui peut ne plus correspondre : seulement si les proportions changent
  const w0 = step.image_width ?? 0;
  const h0 = step.image_height ?? 0;
  const moved =
    !w0 || !h0 || !media.width || !media.height
      ? false
      : Math.abs(media.width / media.height - w0 / h0) / (w0 / h0) > RATIO_TOLERANCE;
  const bubbles = snap.hotspots.filter((h) => h.step_id === step.id).length;
  const blurs = Array.isArray(step.blurs) ? step.blurs.length : 0;
  const zoom = !!step.zoom;
  return {
    ok: true,
    edit: {
      tool: 'replace_capture',
      step: i + 1,
      part: 'step',
      count: 1,
      changes: [],
      preview: [],
      capture: {
        stepId: step.id,
        before: step.image_path ?? null,
        media: { id: media.id, name: media.name, path: media.path, mime: media.mime, at: media.created_at },
        mismatch: moved ? { bubbles, blurs, zoom } : null,
      },
    },
  };
}
