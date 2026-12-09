import { useEffect, useRef, type RefObject } from 'react';

/**
 * L30 §0 7 bis (précision UX 475a0ff9) : le focus ne retombe jamais sur la page autour de l'état « en cours ».
 * - entrée dans l'état : le focus va sur « Arrêter » ;
 * - fin de l'état : premier bouton du résultat, ou bouton principal après une erreur ou un refus.
 * Les cibles sont marquées dans la fenêtre par `data-focus` (`stop`, `result`, `main`) ; `targets` associe une
 * phase à l'une d'elles (le premier élément marqué ; sans résultat, le bouton principal). Un bouton principal qui
 * ne peut pas porter la marque (déclencheur de menu) est désigné par son conteneur `data-focus-main`. `root` peut
 * être une liste (fenêtre sans racine commune). Le focus n'est jamais pris à un champ de saisie.
 */
export function usePhaseFocus(
  phase: string,
  root: RefObject<HTMLElement | null> | Array<RefObject<HTMLElement | null>>,
  targets: Partial<Record<string, 'stop' | 'result' | 'main'>>,
  /** Fenêtre ouverte déjà « en cours » (Correction) : le focus va sur Arrêter dès l'ouverture. */
  busyAtOpen = false,
) {
  const prev = useRef<string | null>(busyAtOpen ? null : phase);
  useEffect(() => {
    const was = prev.current;
    prev.current = phase;
    if (was === phase || (phase !== 'busy' && was !== 'busy')) return;
    const target = targets[phase];
    // Résultat vide (aucune suggestion…) : le bouton principal
    const roots = (Array.isArray(root) ? root : [root]).map((r) => r.current).filter((r) => r !== null);
    const one = (sel: string) => roots.map((r) => r.querySelector<HTMLElement>(sel)).find((e) => e) ?? null;
    const find = (k: string) =>
      one(`[data-focus="${k}"]`) ?? (k === 'main' ? one('[data-focus-main] button') : null);
    const el = target ? (find(target) ?? (target === 'result' ? find('main') : null)) : null;
    if (!el) return;
    const a = document.activeElement;
    const typing =
      a instanceof HTMLElement &&
      a !== el &&
      (a.isContentEditable || a instanceof HTMLTextAreaElement || a instanceof HTMLInputElement);
    if (!typing) el.focus();
  });
}
