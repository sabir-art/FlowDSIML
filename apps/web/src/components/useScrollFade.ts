import { useCallback, useRef } from 'react';

/** Largeur du fondu (spec r109 A4). */
const FADE = 24;
/** Élément actif de la rangée : onglet, lien de la page ouverte ou choix d'un groupe. */
const ACTIVE = '[aria-selected="true"], [aria-current="page"], [aria-checked="true"], .an-more.is-active';

/** Masque de la rangée : fondu de 24 px au bord où il reste du contenu caché (aucun, droite, gauche ou les deux). */
export function fadeMask(start: boolean, end: boolean): string {
  if (!start && !end) return '';
  const left = start ? `transparent, #000 ${FADE}px` : '#000';
  const right = end ? `#000 calc(100% - ${FADE}px), transparent` : '#000';
  return `linear-gradient(to right, ${left}, ${right})`;
}

/**
 * Rangée qui défile horizontalement (onglets, ou choix d'un filtre : R2-01) : r109 A4.
 * - Fondu de 24 px au bord droit tant qu'il reste des onglets cachés à droite, au bord gauche si l'on a défilé
 *   (masque : le contenu s'efface vers le fond de la barre ; il ne capte aucun clic). `data-more` et
 *   `data-more-start` restent posés pour les styles et les tests.
 * - L'onglet actif (`ACTIVE`) est ramené dans la vue à l'ouverture et à chaque changement, sans
 *   animation si le mouvement est réduit.
 * Référence par rappel : la rangée peut n'être montée qu'après le chargement de la page.
 */
export function useScrollFade<T extends HTMLElement>() {
  const stop = useRef<(() => void) | null>(null);
  return useCallback((el: T | null) => {
    stop.current?.();
    stop.current = null;
    if (!el) return;
    const sync = () => {
      const start = el.scrollLeft > 1;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      if (end) el.dataset.more = '';
      else delete el.dataset.more;
      if (start) el.dataset.moreStart = '';
      else delete el.dataset.moreStart;
      const mask = fadeMask(start, end);
      el.style.maskImage = mask;
      el.style.setProperty('-webkit-mask-image', mask || null);
    };
    const reveal = () => {
      const active = el.querySelector<HTMLElement>(ACTIVE);
      if (!active) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Seulement dans la rangée : la page ne défile pas verticalement
      const a = active.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (a.left < r.left)
        el.scrollBy({ left: a.left - r.left - FADE, behavior: reduce ? 'auto' : 'smooth' });
      else if (a.right > r.right)
        el.scrollBy({ left: a.right - r.right + FADE, behavior: reduce ? 'auto' : 'smooth' });
    };
    sync();
    reveal();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = new ResizeObserver(() => {
      sync();
      reveal();
    });
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    // Changement d'onglet (clic, clavier, adresse) : ramené dans la vue
    const mo = new MutationObserver(reveal);
    mo.observe(el, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-selected', 'aria-current', 'aria-checked', 'class'],
    });
    stop.current = () => {
      el.removeEventListener('scroll', sync);
      ro.disconnect();
      mo.disconnect();
    };
  }, []);
}
