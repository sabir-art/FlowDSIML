import { followsPath, pathState, type PathInfo, type ProgressData } from './progress';

/**
 * F3 §2 : pilotage par structure (chefs de projet). Calcul pur, à partir des données déjà chargées par la page
 * Apprenants (statut et dernière activité par module). Données agrégées seulement : une structure de moins de
 * `MIN_GROUP` personnes n'a aucune valeur affichée (anonymat). Testé par structures.test.ts.
 */

// ===== Règles =====
/** En dessous, une case ou une structure est masquée (« — »). */
export const MIN_GROUP = 5;
const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** Palier de la carte de chaleur (classes h0 à h4 de la maquette) : 0, < 25, < 50, < 80, ≥ 80 %. */
export function heatLevel(pct: number): 0 | 1 | 2 | 3 | 4 {
  if (pct <= 0) return 0;
  if (pct < 0.25) return 1;
  if (pct < 0.5) return 2;
  if (pct < 0.8) return 3;
  return 4;
}

// ===== Types =====
export interface HeatRow {
  id: string;
  name: string;
  /** Personnes de la structure qui suivent le parcours. */
  people: number;
  /** Part validée par module, dans l'ordre du parcours ; null : moins de 5 personnes. */
  cells: Array<number | null>;
  /** Part des personnes formées ; null : moins de 5 personnes. */
  trained: number | null;
}

export interface StructureStats {
  people: number;
  /** Part des personnes formées (tous les modules obligatoires validés). */
  trained: number;
  /** Modules à valider pour être « formée » (obligatoires, sinon tous). */
  mustDo: number;
  /** Objectif du parcours, en fraction (0,8 pour 80 %). */
  goal: number;
  /** Structures d'au moins 5 personnes : au-dessus de l'objectif, et combien en tout. */
  above: string[];
  counted: number;
  /** Part formée il y a 7 jours (même population). */
  weekAgo: number;
  /** Module le moins validé (part moyenne sur toutes les personnes). */
  weakest: { title: string; index: number; pct: number } | null;
  modules: Array<{ title: string; index: number }>;
  rows: HeatRow[];
}

// ===== Calcul =====
export function structureStats(data: ProgressData, path: PathInfo, now: number): StructureStats {
  const learners = data.learners.filter((l) => followsPath(l, path));
  const states = learners.map((l) => ({ l, s: pathState(l, path, now) }));
  const trainedAt = (at: number) =>
    states.filter(({ s }) => s.done && Date.parse(s.doneAt ?? '') <= at).length;
  const people = learners.length;
  const ratio = (n: number, d: number) => (d ? n / d : 0);
  const validated = (ids: string[], demoId: string) =>
    learners.filter(
      (l) => ids.includes(l.id) && l.modules.find((m) => m.demoId === demoId)?.status === 'validated',
    ).length;
  const required = path.modules.filter((m) => m.required);

  const rows: HeatRow[] = data.structures
    .map((st) => {
      const ids = learners.filter((l) => l.structureId === st.id).map((l) => l.id);
      const small = ids.length < MIN_GROUP;
      const done = states.filter(({ l, s }) => ids.includes(l.id) && s.done).length;
      return {
        id: st.id,
        name: st.name,
        people: ids.length,
        cells: path.modules.map((m) => (small ? null : ratio(validated(ids, m.demoId), ids.length))),
        trained: small ? null : ratio(done, ids.length),
      };
    })
    .filter((r) => r.people > 0);

  const all = learners.map((l) => l.id);
  const mods = path.modules.map((m, i) => ({
    title: m.title,
    index: i + 1,
    pct: ratio(validated(all, m.demoId), people),
  }));
  const weakest = people ? mods.reduce((a, b) => (b.pct < a.pct ? b : a), mods[0]!) : null;
  const counted = rows.filter((r) => r.trained !== null);
  return {
    people,
    trained: ratio(trainedAt(now), people),
    mustDo: (required.length ? required : path.modules).length,
    goal: path.goal / 100,
    above: counted.filter((r) => (r.trained ?? 0) >= path.goal / 100).map((r) => r.name),
    counted: counted.length,
    weekAgo: ratio(trainedAt(now - WEEK), people),
    weakest: weakest ?? null,
    modules: path.modules.map((m, i) => ({ title: m.title, index: i + 1 })),
    rows,
  };
}

/** Semaines ISO (« S45 ») et part formée à la fin de chacune, de la plus ancienne à la semaine en cours. */
/**
 * Semaines étiquetées sous la courbe (recette UX d0a61e7c) : au plus `max` étiquettes, `minGap` px d'écart
 * au moins, la dernière toujours affichée. On part de la dernière et on recule d'un pas régulier.
 */
export function weekTicks(count: number, width: number, max = 4, minGap = 40): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const dx = width / (count - 1);
  let step = Math.max(1, Math.ceil((count - 1) / (max - 1)), Math.ceil(minGap / Math.max(dx, 1e-6)));
  if (step > count - 1) step = count; // une seule étiquette tient : la dernière
  const out: number[] = [];
  for (let i = count - 1; i >= 0 && out.length < max; i -= step) out.unshift(i);
  return out;
}

export function trainedByWeek(
  data: ProgressData,
  path: PathInfo,
  now: number,
  weeks: number | 'all',
): Array<{ label: string; pct: number }> {
  const learners = data.learners.filter((l) => followsPath(l, path));
  if (!learners.length) return [];
  const done = learners
    .map((l) => pathState(l, path, now))
    .map((s) => (s.done ? Date.parse(s.doneAt ?? '') : NaN));
  const first = Math.min(...learners.map((l) => Date.parse(l.createdAt)).filter(Number.isFinite), now);
  const span = weeks === 'all' ? Math.max(1, Math.ceil((now - first) / WEEK) + 1) : weeks;
  return Array.from({ length: span }, (_, i) => {
    const end = now - (span - 1 - i) * WEEK;
    return { label: `S${isoWeek(end)}`, pct: done.filter((d) => d <= end).length / learners.length };
  });
}

function isoWeek(t: number): number {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - y.getTime()) / DAY - 3 + ((y.getUTCDay() + 6) % 7)) / 7);
}

// ===== Export CSV (structure × module) =====
export function structuresCsv(
  stats: StructureStats,
  labels: { structure: string; people: string; trained: string; masked: string },
): string {
  const cell = (v: number | null) => (v === null ? labels.masked : String(Math.round(v * 100)));
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = [
    labels.structure,
    labels.people,
    ...stats.modules.map((m) => `${m.index} · ${m.title}`),
    labels.trained,
  ];
  const lines = stats.rows.map((r) => [
    r.name,
    r.people < MIN_GROUP ? labels.masked : String(r.people),
    ...r.cells.map(cell),
    cell(r.trained),
  ]);
  return [head, ...lines].map((l) => l.map(esc).join(';')).join('\n');
}
