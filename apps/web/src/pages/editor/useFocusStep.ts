import { useEffect, useRef, type RefObject } from 'react';

/** Au-delà, la personne est passée à autre chose : on ne lui reprend pas le focus. */
const GIVE_UP_MS = 2000;

/**
 * Focus sur une étape de la liste, à son rang. Après un déplacement ou une suppression, la liste n'est pas forcément
 * redessinée à l'image suivante (machine chargée) : le même rang y désigne encore une autre étape. On attend donc que
 * l'étape `id` soit affichée au rang `at`.
 */
export function useFocusStep(list: RefObject<HTMLElement | null>) {
  const wanted = useRef<{ at: number; id: string; since: number } | null>(null);
  const apply = () => {
    const w = wanted.current;
    if (!w) return;
    if (performance.now() - w.since > GIVE_UP_MS) return void (wanted.current = null);
    const row = list.current?.querySelector<HTMLButtonElement>(`[data-step-index="${w.at}"]`);
    if (row?.closest<HTMLElement>('[data-flip]')?.dataset.flip !== w.id) return;
    wanted.current = null;
    row.focus();
  };
  // Après chaque rendu : la liste vient peut-être de prendre l'ordre attendu
  useEffect(apply);
  return (at: number, id: string | undefined) => {
    if (!id) return;
    wanted.current = { at, id, since: performance.now() };
    requestAnimationFrame(apply);
  };
}
