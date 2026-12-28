import type { PxRect } from './geometry';
import type { Detection } from './scan';

/**
 * 0.4.33 : zones de même nature qui se touchent ou se chevauchent, réunies en une seule. La zone réunie couvre
 * toujours toutes les places vues : elle n'est jamais plus petite que l'ensemble de celles qu'elle remplace.
 */

/** Écart admis entre deux bords pour dire que deux zones se touchent, en pixels CSS. */
const TOUCH_PX = 1;

const touches = (a: PxRect, b: PxRect) =>
  a.left <= b.left + b.width + TOUCH_PX &&
  b.left <= a.left + a.width + TOUCH_PX &&
  a.top <= b.top + b.height + TOUCH_PX &&
  b.top <= a.top + a.height + TOUCH_PX;

/** Boîte qui couvre les deux. */
const both = (a: PxRect, b: PxRect): PxRect => {
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  return {
    left,
    top,
    width: Math.max(a.left + a.width, b.left + b.width) - left,
    height: Math.max(a.top + a.height, b.top + b.height) - top,
  };
};

function join(a: Detection, b: Detection): Detection {
  const excerpts = [...new Set([...a.excerpt.split(' · '), ...b.excerpt.split(' · ')].filter(Boolean))];
  const grown = !!a.grown || !!b.grown;
  return {
    type: a.type,
    rect: both(a.rect, b.rect),
    excerpt: excerpts.join(' · '),
    // La place la plus juste de l'ensemble : celle de chaque donnée au moment de l'image, réunies
    ...(grown ? { grown: true, tight: both(a.tight ?? a.rect, b.tight ?? b.rect) } : {}),
  };
}

/** Réunit jusqu'à ce que plus aucune paire de même nature ne se touche (une réunion peut en toucher une autre). */
export function mergeTouching(list: readonly Detection[]): Detection[] {
  const out = [...list];
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < out.length && !again; i++)
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = [out[i]!, out[j]!];
        if (a.type !== b.type || !touches(a.rect, b.rect)) continue;
        out.splice(j, 1);
        out[i] = join(a, b);
        again = true;
        break;
      }
  }
  return out;
}
