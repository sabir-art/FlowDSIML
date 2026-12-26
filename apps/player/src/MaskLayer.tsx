import { useEffect, useRef } from 'preact/hooks';
import type { Mask, Step } from '@flowdsiml/manifest';
import { asCrop, previewMasks, type DrawnLayer } from '@flowdsiml/player-core';

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = no;
    img.src = src;
  });

/**
 * Masques d'une capture pas encore publiée (aperçu), dessinés par le code de la publication (player-core, maskDraw.ts). Une
 * démo publiée n'en a pas : ils sont dans l'image. Fichier à part, lu seulement par un aperçu. Avant le dessin, ou s'il
 * échoue, les zones gardent leur filtre CSS.
 */
export function MaskLayer({
  url,
  masks,
  options,
  onDrawn,
}: {
  url: string;
  masks: Mask[];
  options?: Step['options'];
  onDrawn: (drawn: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([url, masks, options?.crop, options?.images]);
  useEffect(() => {
    let live = true;
    const shown = (options?.images ?? []).filter((l) => !l.hidden && l.url);
    Promise.all([load(url), ...shown.map((l) => load(l.url!))])
      .then(([image, ...images]) => {
        if (!live || !canvas.current) return;
        const layers: DrawnLayer[] = shown.map((l, i) => ({ ...l, image: images[i]! }));
        previewMasks(canvas.current, image!, { masks, layers, crop: asCrop(options?.crop) });
        onDrawn(true);
      })
      .catch(() => undefined);
    return () => {
      live = false;
      onDrawn(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` porte tout ce qui se voit
  }, [key]);
  return <canvas ref={canvas} class="p-masks" aria-hidden="true" />;
}
