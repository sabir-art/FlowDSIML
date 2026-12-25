/** LM-01 : classes de la bulle, recalculées quand le cadre, la bulle ou l'élément montré changent de taille ou de place. */
import type { RefObject } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { fitTip, tipClass, type Box } from '@flowdsiml/player-core';

/** box null : bulle sans ancrage (feuille du bas, bulle centrée), rien à calculer. */
export function useTipFit(ref: RefObject<HTMLElement>, box: Box | null, requested: string) {
  const [cls, setCls] = useState<string | null>(null);
  const { x = 0, y = 0, w = 0, h = 0 } = box ?? {};
  const on = !!box;
  useLayoutEffect(() => {
    const el = ref.current;
    const frame = el?.offsetParent;
    if (!on || !el || !frame) return;
    const measure = () => {
      // Taille de la bulle hors bandeau : la classe est ôtée le temps de la mesure, sans affichage entre les deux
      const docked = el.classList.contains('p-tip-dock');
      if (docked) el.classList.remove('p-tip-dock');
      const tip = { w: el.offsetWidth, h: el.offsetHeight };
      if (docked) el.classList.add('p-tip-dock');
      setCls(fitTip({ x, y, w, h }, requested, { w: frame.clientWidth, h: frame.clientHeight }, tip));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, on, x, y, w, h, requested]);
  const value = cls ?? (box ? tipClass(box, requested) : '');
  return { cls: value, docked: value.includes('p-tip-dock') };
}
