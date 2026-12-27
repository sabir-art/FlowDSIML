import { useRef, useState } from 'react';
import { between } from './stepSelection';

/**
 * SEL-M : étapes cochées dans la liste. Distincte de l'étape ouverte sur le canevas. Une étape supprimée ailleurs sort de la
 * sélection d'elle-même ; rien n'est gardé en quittant l'éditeur.
 */
export function useStepSelection(
  /** Toutes les étapes, dans l'ordre de la démo. */
  ids: readonly string[],
  /** L'écran de fin ne se sélectionne pas. */
  selectable: (id: string) => boolean,
  /** Faux : lecture seule ou liste réduite en pastilles. */
  enabled: boolean,
) {
  const [state, setState] = useState<{ picked: ReadonlySet<string>; said: string }>({
    picked: new Set(),
    said: '',
  });
  if (!enabled && state.picked.size) setState({ picked: new Set(), said: '' });
  /** Dernière étape cochée : départ de Maj + clic. */
  const anchor = useRef<string | null>(null);
  const picked = enabled ? ids.filter((id) => state.picked.has(id) && selectable(id)) : [];
  const set = new Set(picked);
  const put = (next: Iterable<string>, said = '') => setState({ picked: new Set(next), said });
  const add = (more: readonly string[]) => put([...picked, ...more.filter(selectable)]);

  return {
    enabled,
    /** Étapes cochées, dans l'ordre de la démo. */
    ids: picked,
    count: picked.length,
    has: (id: string) => set.has(id),
    selectable: (id: string) => enabled && selectable(id),
    /** Message dit après une action (« Sélection effacée », déplacement), dans la zone du compteur. */
    said: state.said,
    /** Une étape cochée a disparu : le compteur change sans être annoncé. */
    quiet: picked.length !== state.picked.size,
    toggle(id: string) {
      if (!selectable(id)) return;
      if (set.has(id)) return put(picked.filter((x) => x !== id));
      anchor.current = id;
      add([id]);
    },
    /** Maj + clic : de la dernière étape cochée à celle-ci ; aucune : celle-ci seulement. */
    range(id: string) {
      const from = anchor.current && set.has(anchor.current) ? anchor.current : id;
      if (from === id && selectable(id)) anchor.current = id;
      add(between(ids, from, id));
    },
    /** Maj + flèche : l'étape de départ et sa voisine. */
    extend(from: string, to: string) {
      if (selectable(to)) anchor.current = to;
      add([from, to]);
    },
    all: () => put(ids.filter(selectable)),
    clear: (said = '') => put([], said),
    say: (said: string) => setState((s) => ({ ...s, said })),
  };
}
export type StepSelection = ReturnType<typeof useStepSelection>;
