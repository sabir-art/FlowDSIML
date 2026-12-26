import { useId } from 'react';

/**
 * Zone dont la forme n'est pas le rectangle : son rectangle en pointillé, et des hachures sur les coins restés
 * visibles ; montré au survol, au focus et sur la zone sélectionnée. Repère de l'éditeur seulement, jamais dans l'image publiée. `radius` : arrondi CSS de la zone (« 50% » ou
 * « 4% / 9% »), en parts de la zone.
 */
export function MaskCorners({ radius }: { radius: string }) {
  const id = useId();
  const [rx, ry = rx] = radius.split(' / ');
  return (
    <svg className="canvas-mask-corners" aria-hidden="true" focusable="false">
      <defs>
        <pattern
          id={`${id}h`}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect className="canvas-mask-corners__line" width="1.25" height="8" />
          <rect className="canvas-mask-corners__under" x="1.25" width="1.25" height="8" />
        </pattern>
        <mask id={`${id}m`}>
          <rect width="100%" height="100%" fill="#fff" />
          <rect width="100%" height="100%" rx={rx} ry={ry} fill="#000" />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id}h)`} mask={`url(#${id}m)`} />
      <rect className="canvas-mask-corners__box" width="100%" height="100%" />
      <rect className="canvas-mask-corners__box" width="100%" height="100%" />
      <rect className="canvas-mask-corners__box" width="100%" height="100%" />
    </svg>
  );
}
