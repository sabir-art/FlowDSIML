import { useEffect, useState } from 'preact/hooks';
import type { Mask, Step } from '@flowdsiml/manifest';
import type { MaskLayer } from './MaskLayer';
import { maskStyle } from './logic';

/** Masques d'une capture avant publication (aucun dans une démo publiée). `ratio` : largeur sur hauteur de l'image affichée. */
export function Masks({
  url,
  masks,
  ratio,
  options,
  moving = false,
}: {
  url: string;
  masks: Mask[];
  ratio: number;
  options?: Step['options'];
  /** La page défile sous les masques : filtre CSS, qui suit ce qui passe dessous. */
  moving?: boolean;
}) {
  const [Layer, setLayer] = useState<typeof MaskLayer | null>(null);
  const [drawn, setDrawn] = useState(false);
  const some = masks.length > 0;
  useEffect(() => {
    if (some) void import('./MaskLayer').then((x) => setLayer(() => x.MaskLayer)).catch(() => undefined);
  }, [some]);
  if (!some) return null;
  const draw = !!Layer && !moving;
  return (
    <>
      {draw && <Layer url={url} masks={masks} options={options} onDrawn={setDrawn} />}
      {!(draw && drawn) &&
        masks.map((b, i) => (
          <div
            key={i}
            class={`p-blur${b.style === 'solid' ? ' p-blur--solid' : b.style === 'pixels' ? ' p-blur--pixels' : ''}`}
            style={{
              left: `${b.x * 100}%`,
              top: `${b.y * 100}%`,
              width: `${b.w * 100}%`,
              height: `${b.h * 100}%`,
              ...maskStyle(b, ratio),
              ...(b.style === 'solid' ? { background: b.color } : {}),
            }}
          >
            {b.style === 'solid' && b.text ? <span>{b.text}</span> : null}
          </div>
        ))}
    </>
  );
}
