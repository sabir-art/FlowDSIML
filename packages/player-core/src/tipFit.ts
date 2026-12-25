/**
 * LM-01 : une bulle entière dans son cadre. Le placement demandé est gardé tant que la bulle tient ; sinon le premier
 * qui convient (côté opposé, dessous, dessus, à droite, à gauche) ; faute de place partout, un bandeau collé au bord
 * du cadre, à l'opposé de l'élément montré pour ne pas le couvrir. Pur : les tailles, en pixels, sont mesurées par
 * l'appelant.
 */
import { resolvePlacement, tipClass, type Box, type Placement } from './index';

interface Size {
  w: number;
  h: number;
}
/** Écart entre la pastille et la bulle, et retrait d'une bulle décalée : `--gap` et `p-tip-shift-*` de player-core.css. */
const GAP = 22;
const SHIFT = 24;
/** Débord toléré : arrondis de mise en page. */
const SLACK = 1;
const OPPOSITE: Record<Placement, Placement> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

/** Classes de la bulle ; `p-tip-dock` : bandeau, que l'appelant ne positionne pas sur la pastille. */
export function fitTip(h: Box, requested: string, frame: Size, tip: Size): string {
  const own = tipClass(h, requested);
  if (!frame.w || !frame.h || !tip.w || !tip.h) return own;
  const x = (h.x + h.w / 2) * frame.w;
  const y = (h.y + h.h / 2) * frame.h;
  const inside = (left: number, top: number) =>
    left >= -SLACK && top >= -SLACK && left + tip.w <= frame.w + SLACK && top + tip.h <= frame.h + SLACK;
  const fits = (cls: string) => {
    if (cls.includes('p-tip-left') || cls.includes('p-tip-right'))
      return inside(cls.includes('p-tip-left') ? x - GAP - tip.w : x + GAP, y - tip.h / 2);
    const left = cls.includes('shift-r')
      ? x - SHIFT
      : cls.includes('shift-l')
        ? x - tip.w + SHIFT
        : x - tip.w / 2;
    return inside(left, cls.includes('p-tip-top') ? y - GAP - tip.h : y + GAP);
  };
  const first = resolvePlacement(requested, h);
  const classes = [first, OPPOSITE[first], 'bottom', 'top', 'right', 'left'].flatMap((p) =>
    p === 'top' || p === 'bottom'
      ? ['', ' p-tip-shift-r', ' p-tip-shift-l'].map((s) => `p-tip p-tip-${p}${s}`)
      : [`p-tip p-tip-${p}`],
  );
  return [own, ...classes].find(fits) ?? `p-tip p-tip-dock${h.y + h.h / 2 > 0.5 ? ' p-tip-dock--top' : ''}`;
}
