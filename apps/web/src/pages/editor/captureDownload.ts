import { asCrop } from '@flowdsiml/player-core';
import { burnStep, type BurnLayer } from '../../lib/publish';
import { asLayers } from '../../lib/layers';
import { downloadFile } from './api';
import { asMasks, type StepRow } from './types';

/**
 * P1-1 « Télécharger la capture » (spec editeur-densite-p1.md §2.2) : PNG de la capture, avec ce que le visiteur voit
 * dans l'image, gravé par le même code que la publication (burnStep) : images ajoutées visibles (un calque peut cacher
 * quelque chose, recette UX), puis flous, pavés et aplats par-dessus. Ni bulle, ni hotspot, ni zoom, ni projecteur.
 * Jamais la capture brute : sans zone, l'image est tout de même redessinée en PNG ; si une image ajoutée ou la gravure
 * échoue, rien n'est téléchargé. Rend false en cas d'échec.
 */
export async function downloadCapture(step: StepRow, name: string): Promise<boolean> {
  if (!step.image_path) return false;
  try {
    const dl = await downloadFile('captures', step.image_path);
    if (dl.error || !dl.data) return false;
    const crop = asCrop((step.options as { crop?: unknown } | null)?.crop);
    const layers: BurnLayer[] = [];
    for (const l of asLayers(step.options).filter((x) => !x.hidden)) {
      const img = await downloadFile('captures', l.path);
      if (img.error || !img.data) return false;
      layers.push({ ...l, image: await createImageBitmap(img.data) });
    }
    const png = await burnStep(dl.data, { blurs: asMasks(step.blurs), layers, crop, type: 'image/png' });
    if (png.type !== 'image/png') return false;
    const url = URL.createObjectURL(png);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
