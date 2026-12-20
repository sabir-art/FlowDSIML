/**
 * r107 (spec mes-demos-selection-vignettes §1 et §2) : sélection de démos dans Mes démos.
 * - Seule la case sélectionne ; Maj + clic coche la plage depuis la dernière case touchée, dans l'ordre affiché.
 * - La sélection ne garde que les démos visibles : un changement de filtre retire celles qui sortent de la vue
 *   (`prune`, qui rend leur nombre pour l'annonce).
 */
import { useCallback, useRef, useState } from 'react';

export interface DemoSelection {
  ids: ReadonlySet<string>;
  has: (id: string) => boolean;
  /** Case touchée ; `range` (Maj) coche la plage depuis la dernière case, dans l'ordre `order`. */
  toggle: (id: string, range: boolean, order: string[]) => void;
  /** Remplace la sélection (Ctrl + A, « Tout sélectionner », « Voir » après un refus). */
  set: (ids: string[]) => void;
  clear: () => void;
  /** Garde seulement les démos visibles ; rend le nombre de démos retirées. */
  prune: (visible: string[]) => number;
  /** Dernière case touchée (retour du focus après Échap). */
  last: () => string | null;
}

export function useDemoSelection(): DemoSelection {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const lastRef = useRef<string | null>(null);

  const toggle = useCallback((id: string, range: boolean, order: string[]) => {
    setIds((cur) => {
      const next = new Set(cur);
      const from = lastRef.current ? order.indexOf(lastRef.current) : -1;
      const to = order.indexOf(id);
      if (range && from >= 0 && to >= 0) {
        // La plage prend l'état de la case touchée : cochée si elle ne l'était pas
        const on = !cur.has(id);
        for (const x of order.slice(Math.min(from, to), Math.max(from, to) + 1)) {
          if (on) next.add(x);
          else next.delete(x);
        }
      } else if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    lastRef.current = id;
  }, []);

  const set = useCallback((list: string[]) => setIds(new Set(list)), []);
  const clear = useCallback(() => setIds(new Set()), []);
  const prune = useCallback(
    (visible: string[]) => {
      const keep = new Set(visible);
      const gone = [...ids].filter((x) => !keep.has(x));
      if (gone.length) setIds(new Set([...ids].filter((x) => keep.has(x))));
      return gone.length;
    },
    [ids],
  );

  return {
    ids,
    has: (id) => ids.has(id),
    toggle,
    set,
    clear,
    prune,
    last: () => lastRef.current,
  };
}
