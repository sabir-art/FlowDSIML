import { asCrop, croppedSize } from '@flowdsiml/player-core';
import { mediaUrl } from '../components/media/MediaLibrary';
import { placeNew } from '../lib/layers';
import { toRaster } from '../pages/editor/images/raster';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import type { Change, Edit } from './agentEdits';

/**
 * `add_image_layer` après « Appliquer » (agent-01-outils-plus-tard.md §1) : même chemin que « Ajouter une image » de
 * l'éditeur. Le fichier de la médiathèque est converti en image et copié dans les captures de la démo, puis l'image
 * est posée au centre, à 30 % de la largeur, au-dessus des autres. Rend le changement de l'étape (« Annuler » le
 * défait) ; null en cas d'échec. Le fichier copié n'est jamais retiré.
 */
export async function addImageLayer(edit: Edit, ed: DemoEditor): Promise<Change[] | null> {
  const a = edit.imageLayer;
  const step = a && ed.steps.find((s) => s.id === a.stepId);
  if (!a || !step) return null;
  try {
    const res = await fetch(mediaUrl(a.media.path));
    if (!res.ok) return null;
    const blob = await res.blob();
    const img = await toRaster(blob.type ? blob : new Blob([blob], { type: a.media.mime }));
    const path = await ed.uploadLayer(img.blob);
    if (!path) return null;
    const size = croppedSize(
      { width: step.image_width ?? 1280, height: step.image_height ?? 800 },
      asCrop((step.options as { crop?: unknown } | null)?.crop),
    );
    const ratio = img.width / Math.max(1, img.height);
    const opts = { ...((step.options ?? {}) as Record<string, unknown>) };
    const list = Array.isArray(opts.images) ? (opts.images as unknown[]) : [];
    const layer = {
      id: `i${crypto.randomUUID().slice(0, 8)}`,
      path,
      name: a.media.name.slice(0, 120),
      ratio: Math.round(ratio * 1000) / 1000,
      ...placeNew(ratio, size.width / Math.max(1, size.height)),
      // Texte alternatif proposé ; vide : image décorative
      ...(a.alt ? { alt: a.alt } : { decorative: true }),
    };
    return [
      {
        table: 'steps',
        id: step.id,
        before: { options: step.options ?? {} },
        after: { options: { ...opts, images: [...list, layer] } },
      },
    ];
  } catch {
    return null;
  }
}
