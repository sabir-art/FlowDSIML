import { useCallback, useRef } from 'react';
import { followScrollX } from '@flowdsiml/ui/scroll-fade';

/**
 * Rangée `fd-scroll-x` qui défile horizontalement (onglets, ou choix d'un filtre : R2-01) : fondu aux bords qui
 * cachent du contenu, élément actif ramené dans la vue. Le comportement est dans `packages/ui` (scrollFade.ts).
 * Référence par rappel : la rangée peut n'être montée qu'après le chargement de la page.
 */
export function useScrollFade<T extends HTMLElement>() {
  const stop = useRef<(() => void) | null>(null);
  return useCallback((el: T | null) => {
    stop.current?.();
    stop.current = el && followScrollX(el);
  }, []);
}
