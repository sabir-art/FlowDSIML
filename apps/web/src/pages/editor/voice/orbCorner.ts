import type { OrbPlace } from '@flowdsiml/manifest';

export type Corner = Exclude<OrbPlace, 'auto'>;
/** Coin le plus proche du centre de l'orbe (quart du cadre où il est déposé). */
export function nearestCorner(cx: number, cy: number, w: number, h: number): Corner {
  return `${cy < h / 2 ? 'top' : 'bottom'}-${cx < w / 2 ? 'left' : 'right'}` as Corner;
}

/** Flèches du clavier : passer d'un coin à l'autre (Automatique part du bas à droite). */
export function cornerByKey(place: OrbPlace, key: string): Corner | null {
  const [v, h] = (place === 'auto' ? 'bottom-right' : place).split('-') as [string, string];
  if (key === 'ArrowUp') return `top-${h}` as Corner;
  if (key === 'ArrowDown') return `bottom-${h}` as Corner;
  if (key === 'ArrowLeft') return `${v}-left` as Corner;
  if (key === 'ArrowRight') return `${v}-right` as Corner;
  return null;
}
