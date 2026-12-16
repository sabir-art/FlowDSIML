import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

/** Écart minimal entre la sélection (hotspot, bulle) et le bord haut du panneau Commentaires. */
const GAP = 16;

/**
 * Retours client 21/11 §1 : panneau Commentaires ouvert, la sélection (hotspot et sa bulle) reste à 16 px au moins
 * du bord bas de la zone visible. Le recadrage (« Ajuster » : le cadre tient en hauteur) est fait par useCanvasZoom.
 */
export function useDockFit(
  inner: RefObject<HTMLElement | null>,
  open: boolean,
  fit: boolean,
  deps: unknown[],
) {
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el || !open) return;
    // r088 (16/12) : la taille du cadre (« Ajuster » qui tient en hauteur) n'est plus réglée ici. Elle l'est par
    // useCanvasZoom, qui suit la hauteur de la zone ; deux réglages du même cadre se relançaient en boucle et le
    // zoom oscillait. Ici, seule la sélection reste visible.
    const apply = () => {
      const sel = [...el.querySelectorAll<HTMLElement>('.canvas-hotspot.selected, .canvas-tip')];
      if (!sel.length) return;
      const box = el.getBoundingClientRect();
      const bottom = Math.max(...sel.map((s) => s.getBoundingClientRect().bottom));
      const top = Math.min(...sel.map((s) => s.getBoundingClientRect().top));
      const below = bottom - (box.bottom - GAP);
      // Défiler pour garder la sélection visible, sans faire sortir son haut par le haut
      if (below > 0) el.scrollTop += Math.min(below, Math.max(0, top - box.top - GAP));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recalcul à chaque changement d'étape, de sélection ou de zoom
  }, [inner, open, fit, ...deps]);
}

/**
 * La zone du canevas défile quand son contenu dépasse (zoom 100 %, page HTML, panneau Commentaires
 * ouvert) : elle doit alors être atteignable au clavier (RGAA 7.3, axe scrollable-region-focusable).
 */
export function useScrollable(el: RefObject<HTMLElement | null>, deps: unknown[]): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const update = () =>
      setOn(node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(node);
    const mo = new MutationObserver(() => {
      ro.disconnect();
      ro.observe(node);
      for (const c of node.children) ro.observe(c);
      update();
    });
    mo.observe(node, { childList: true });
    for (const c of node.children) ro.observe(c);
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rattaché quand la zone apparaît ou change
  }, [el, ...deps]);
  return on;
}
