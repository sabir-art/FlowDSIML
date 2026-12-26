import { useEffect, useRef, useState } from 'react';
import { asCrop, previewMasks, type DrawnLayer } from '@flowdsiml/player-core';
import { asLayers } from '../../lib/layers';
import type { MaskRect } from './types';

/** Image chargée (gardée d'un rendu à l'autre), ou null. */
function useImages(urls: string[]): Record<string, HTMLImageElement> {
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({});
  const key = urls.join('\n');
  useEffect(() => {
    let live = true;
    for (const url of key ? key.split('\n') : []) {
      const img = new Image();
      img.onload = () => live && setImages((m) => ({ ...m, [url]: img }));
      img.src = url;
    }
    return () => {
      live = false;
    };
  }, [key]);
  return images;
}

/**
 * Masques d'une capture dessinés par le code de la publication (player-core, maskDraw.ts) : l'éditeur montre ce que l'image
 * publiée montrera. Calque transparent hors des zones, posé sur la capture et ses images ajoutées. `onDrawn` : le dessin est
 * prêt ; avant, ou si l'image ne se charge pas, les zones gardent leur filtre CSS.
 */
export function MaskPreview({
  url,
  masks,
  options,
  urls = {},
  onDrawn,
}: {
  url: string;
  masks: MaskRect[];
  /** Options de l'étape : recadrage et images ajoutées. */
  options?: unknown;
  /** Adresses des images ajoutées, par chemin. */
  urls?: Record<string, string>;
  onDrawn?: (drawn: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layers = asLayers(options).filter((l) => !l.hidden && urls[l.path]);
  const images = useImages([url, ...layers.map((l) => urls[l.path]!)]);
  const image = images[url];
  const ready = !!image && layers.every((l) => images[urls[l.path]!]);
  const crop = asCrop((options as { crop?: unknown } | null)?.crop);
  // Redessiné seulement si ce qui se voit change
  const key = JSON.stringify([masks, layers, crop]);
  useEffect(() => {
    if (!ready || !canvas.current || !image) return;
    const drawn: DrawnLayer[] = layers.map((l) => ({ ...l, image: images[urls[l.path]!]! }));
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      previewMasks(canvas.current, image, { masks, layers: drawn, crop });
      onDrawn?.(true);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` porte les masques, les images et le recadrage
  }, [ready, image, key]);
  useEffect(() => () => onDrawn?.(false), [url, onDrawn]);
  return <canvas ref={canvas} className="canvas-masks" aria-hidden="true" />;
}
