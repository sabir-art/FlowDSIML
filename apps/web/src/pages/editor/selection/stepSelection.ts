/**
 * SEL-M « Sélectionner plusieurs étapes » : calculs de la sélection et du déplacement en bloc. Fonctions pures, sur les
 * identifiants des étapes dans l'ordre de la démo ; testées par stepSelection.test.ts.
 */

/** Étapes de `from` à `to`, comprises, dans l'ordre de la démo. */
export function between(ids: readonly string[], from: string, to: string): string[] {
  const [a, b] = [ids.indexOf(from), ids.indexOf(to)];
  return a < 0 || b < 0 ? [] : ids.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/** Étape qui prend le focus après une suppression : la suivante de la dernière supprimée, sinon la précédente. */
export function nextAfter(ids: readonly string[], gone: ReadonlySet<string>): string | null {
  const last = ids.reduce((n, id, i) => (gone.has(id) ? i : n), -1);
  return ids[last + 1] ?? ids.filter((id) => !gone.has(id)).at(-1) ?? null;
}

const split = (ids: readonly string[], picked: ReadonlySet<string>) => ({
  block: ids.filter((id) => picked.has(id)),
  rest: ids.filter((id) => !picked.has(id)),
});
const insert = (rest: string[], block: string[], at: number) => [
  ...rest.slice(0, at),
  ...block,
  ...rest.slice(at),
];

/**
 * Alt + flèche sur une étape cochée : le bloc avance d'un rang. Étapes non voisines : elles se regroupent d'abord autour de
 * celle qui a le focus. Au bord de la liste : ordre inchangé.
 */
export function shiftBlock(
  ids: readonly string[],
  picked: ReadonlySet<string>,
  focus: string,
  by: -1 | 1,
): string[] {
  const { block, rest } = split(ids, picked);
  const first = ids.indexOf(block[0]!);
  const together = block.every((id, i) => ids[first + i] === id);
  const at = together ? first + by : ids.slice(0, ids.indexOf(focus)).filter((id) => !picked.has(id)).length;
  return insert(rest, block, Math.max(0, Math.min(rest.length, at)));
}

/** Glisser une étape cochée sur `target` : le bloc se pose après elle en descendant, avant elle en montant. */
export function dropBlock(
  ids: readonly string[],
  picked: ReadonlySet<string>,
  dragged: string,
  target: string,
): string[] {
  if (picked.has(target)) return [...ids];
  const { block, rest } = split(ids, picked);
  const down = ids.indexOf(dragged) < ids.indexOf(target);
  return insert(rest, block, rest.indexOf(target) + (down ? 1 : 0));
}
