import { mediaUrl } from '../components/media/MediaLibrary';
import { toRaster } from '../pages/editor/images/raster';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import type { Edit } from './agentEdits';

/**
 * AGENT-01 · `replace_capture`, après « Appliquer » : même chemin que « Remplacer la capture » de l'éditeur (fichier de la
 * médiathèque converti en image, puis captureStep). Les champs changés deviennent la modification de la carte, pour
 * que « Annuler » remette l'ancienne capture ; l'ancien fichier n'est jamais retiré. Null en cas d'échec.
 */
const FIELDS = ['image_path', 'image_width', 'image_height', 'element_meta'] as const;

const pick = (row: object) =>
  Object.fromEntries(FIELDS.map((k) => [k, (row as Record<string, unknown>)[k] ?? null]));

export async function replaceCapture(edit: Edit, ed: DemoEditor): Promise<Edit | null> {
  const c = edit.capture;
  const cur = c && ed.steps.find((s) => s.id === c.stepId);
  if (!c || !cur) return null;
  try {
    const res = await fetch(mediaUrl(c.media.path));
    if (!res.ok) return null;
    const blob = await res.blob();
    const img = await toRaster(blob.type ? blob : new Blob([blob], { type: c.media.mime }));
    const next = await ed.captureStep(c.stepId, new File([img.blob], c.media.name, { type: img.blob.type }));
    if (!next) return null;
    return {
      ...edit,
      changes: [{ table: 'steps', id: c.stepId, before: pick(cur), after: pick(next) }],
      capture: { ...c, after: String(next.image_path ?? '') },
    };
  } catch {
    return null;
  }
}
