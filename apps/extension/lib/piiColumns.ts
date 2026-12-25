/**
 * Écran « Vérifier avant l'envoi » (HTML et Sandbox), spec vivant-repli §6 : quand plus de 20 données repérées
 * viennent d'une même colonne de tableau, une seule ligne les présente (« 503 valeurs de la colonne « Name » ») au
 * lieu de 503 lignes à traiter une à une. La détection ne change pas : seul l'affichage regroupe.
 */

/** À partir de ce nombre de valeurs, une colonne a sa ligne unique (« plus de 20 »). */
export const COLUMN_MIN = 21;
/** Début de la marque d'une colonne sans en-tête (posée par le repérage, jamais affichée). */
export const BARE_COLUMN = '\u0001';
export const hasHeader = (column: string) => !column.startsWith(BARE_COLUMN);

const same = (label: string) => label.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Colonnes à présenter en une ligne : en-tête (tel qu'écrit la première fois) → clés de leurs valeurs, dans l'ordre
 * de la capture. La même colonne sur plusieurs pages compte ensemble.
 */
export function columnGroups<T extends { key: string; column?: string }>(
  items: readonly T[],
  min = COLUMN_MIN,
): Map<string, string[]> {
  const all = new Map<string, { label: string; keys: string[] }>();
  for (const it of items) {
    if (!it.column?.trim()) continue;
    const id = same(it.column);
    const g = all.get(id) ?? { label: it.column.trim(), keys: [] };
    g.keys.push(it.key);
    all.set(id, g);
  }
  return new Map([...all.values()].filter((g) => g.keys.length >= min).map((g) => [g.label, g.keys]));
}
