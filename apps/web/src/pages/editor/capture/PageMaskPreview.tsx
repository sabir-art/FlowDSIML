import { useEffect, useMemo, useRef, useState } from 'react';
import { maskGroups, previewGroup } from '@flowdsiml/player-core';
import { MaskPreview } from '../MaskPreview';
import type { MaskRect } from '../types';

/** Sans changement pendant ce temps : le geste est fini. */
const STILL_MS = 200;

/**
 * Masques d'une page entière, dessinés par le code de la publication. Pendant qu'une zone bouge, un dessin par groupe de zones
 * qui se touchent : sur une page de plusieurs milliers de pixels, seule la zone déplacée est redessinée. Il diffère un peu au
 * bord des zones (l'image réduite n'est pas la même) : une fois la zone posée, le rendu exact de l'image publiée le recouvre.
 */
export function PageMaskPreview({ url, masks }: { url: string; masks: MaskRect[] }) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let live = true;
    const img = new Image();
    img.onload = () => live && setImage(img);
    img.src = url;
    return () => {
      live = false;
    };
  }, [url]);
  const key = JSON.stringify(masks);
  const [still, setStill] = useState(key);
  useEffect(() => {
    const id = window.setTimeout(() => setStill(key), STILL_MS);
    return () => window.clearTimeout(id);
  }, [key]);
  if (!image || !masks.length) return null;
  const [w, h] = [image.naturalWidth, image.naturalHeight];
  return (
    <>
      {maskGroups(masks, { w, h }).map((g) => (
        <Group
          key={g.masks.join()}
          image={image}
          drawing={JSON.stringify([g.masks.map((i) => masks[i]), g.box])}
          style={{
            left: `${(g.box.x / w) * 100}%`,
            top: `${(g.box.y / h) * 100}%`,
            width: `${(g.box.w / w) * 100}%`,
            height: `${(g.box.h / h) * 100}%`,
          }}
        />
      ))}
      {still === key && <MaskPreview url={url} masks={masks} />}
    </>
  );
}

function Group({
  image,
  drawing,
  style,
}: {
  image: HTMLImageElement;
  /** Zones et boîte du groupe : redessiné seulement si elles changent. */
  drawing: string;
  style: { left: string; top: string; width: string; height: string };
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [masks, box] = useMemo(
    () => JSON.parse(drawing) as [MaskRect[], { x: number; y: number; w: number; h: number }],
    [drawing],
  );
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (canvas.current) previewGroup(canvas.current, image, masks, box);
    });
    return () => cancelAnimationFrame(frame);
  }, [image, masks, box]);
  return <canvas ref={canvas} className="cap-pg__mask" style={style} aria-hidden="true" />;
}
