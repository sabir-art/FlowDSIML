/**
 * SG-01 : quelle démo ouvrir dans « Sondages et tests », et dans quel ordre les proposer (survey_overview).
 */

// ===== Démos qui ont des sondages, tests ou menus de choix =====
export interface SurveyDemo {
  id: string;
  title: string;
  /** Sondages, tests et menus de choix de la démo, comme les cartes de l'onglet (0 : aucun). */
  items: number;
}
export interface OverviewRow {
  demo_id: string;
  items: number;
  responses: number;
}

/** Démos à proposer : d'abord celles qui ont des sondages (le plus de réponses en premier), puis les autres. */
export function orderDemos(
  demos: ReadonlyArray<{ id: string; title: string }>,
  overview: readonly OverviewRow[],
): SurveyDemo[] {
  const rank = new Map(
    [...overview]
      .sort((a, b) => b.responses - a.responses || b.items - a.items)
      .map((r, i) => [r.demo_id, { i, items: r.items }]),
  );
  return demos
    .map((d) => ({ id: d.id, title: d.title, items: rank.get(d.id)?.items ?? 0 }))
    .sort((a, b) => (rank.get(a.id)?.i ?? Infinity) - (rank.get(b.id)?.i ?? Infinity) || 0);
}

/** Démo affichée : le filtre du haut, sinon la dernière choisie, sinon celle qui a le plus de réponses. */
export function surveyDemo(filter: string, chosen: string, ordered: readonly SurveyDemo[]): string {
  if (filter) return filter;
  return ordered.some((d) => d.id === chosen) ? chosen : (ordered[0]?.id ?? '');
}

// ===== Dernière démo choisie (par espace, sur cet appareil) =====
const key = (wsId: string) => `fd.sondages.${wsId}`;
export function lastSurveyDemo(wsId: string): string {
  try {
    return localStorage.getItem(key(wsId)) ?? '';
  } catch {
    return '';
  }
}
export function rememberSurveyDemo(wsId: string, demo: string) {
  try {
    localStorage.setItem(key(wsId), demo);
  } catch {
    /* préférence non gardée */
  }
}
