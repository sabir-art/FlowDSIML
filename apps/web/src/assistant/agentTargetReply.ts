/**
 * AGENT-01 (b) · Réponses fixes de l'app sur les éléments d'une capture (spec agent-01-elements.md §2 à §4). Le
 * modèle signale le cas (decline, ask_user avec targets) ; l'app recalcule le cas depuis l'étape et construit la
 * phrase, jamais le modèle. Un élément flouté ou avec une donnée personnelle n'existe pas ici : la réponse qui le vise
 * est, au caractère près, celle d'un élément introuvable. Fonctions pures, testées par agentTargetReply.test.ts.
 */
import {
  croppedOutLabels,
  hasCaptureMeta,
  imageTargets,
  targetsOf,
  whereOf,
  type TargetRole,
  type TargetStep,
} from './agentHotspotTarget';

export type TargetKind = 'not_found' | 'out_of_crop' | 'old_capture' | 'no_elements';

/** Au plus 8 libellés dans « Les éléments que je vois » (§3). */
const MAX_SEEN = 8;
/** Au-delà de 3 homonymes : « Précisez où il se trouve sur l'écran. », sans choix rapides (§2). */
export const MAX_CHOICES = 3;

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('fr')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const words = (s: string) => norm(s).split(' ').filter(Boolean);
const matches = (label: string, query: string) => {
  const a = norm(label);
  const b = norm(query);
  return !!b && !!a && (a.includes(b) || b.includes(a));
};

/** Proximité d'un libellé avec la demande : 0 identique, 1 contenu, 2 un mot en commun, 3 rien. */
function distance(label: string, query: string): number {
  const a = norm(label);
  const b = norm(query);
  if (!b) return 3;
  if (a === b) return 0;
  if (a.includes(b) || b.includes(a)) return 1;
  const q = new Set(words(query));
  return words(label).some((w) => q.has(w)) ? 2 : 3;
}

/** « Les éléments que je vois » : libellés distincts des éléments désignables, les plus proches d'abord. */
export function seenLabels(step: TargetStep, query: string): string[] {
  const seen = new Map<string, string>();
  for (const t of targetsOf(step)) if (t.label && !seen.has(norm(t.label))) seen.set(norm(t.label), t.label);
  return [...seen.values()]
    .map((label, i) => ({ label, i, d: distance(label, query) }))
    .sort((x, y) => x.d - y.d || x.i - y.i)
    .slice(0, MAX_SEEN)
    .map((x) => x.label);
}

/**
 * Cas d'un refus sur un élément, recalculé depuis l'étape (le modèle ne voit ni les éléments hors cadre ni les
 * flous) : pas d'élément du tout, ancienne capture (seulement l'élément cliqué), hors du cadrage, ou introuvable.
 */
export function targetCase(
  step: TargetStep | undefined,
  query: string,
): { kind: TargetKind; list: string[] } {
  if (!step) return { kind: 'no_elements', list: [] };
  const elements = targetsOf(step).filter((t) => t.id !== 'clicked');
  if (step.kind === 'image' && !elements.length)
    return { kind: hasCaptureMeta(step) ? 'old_capture' : 'no_elements', list: [] };
  if (croppedOutLabels(step).some((l) => matches(l, query))) return { kind: 'out_of_crop', list: [] };
  const list = seenLabels(step, query);
  return list.length ? { kind: 'not_found', list } : { kind: 'no_elements', list: [] };
}

/** Rôle dit dans la question : celui de tous les homonymes s'ils le partagent, sinon « élément ». */
const SAID_ROLES: readonly TargetRole[] = [
  'button',
  'link',
  'textbox',
  'checkbox',
  'combobox',
  'tab',
  'menuitem',
];

export interface Pick {
  role: TargetRole;
  label: string;
  count: number;
  /** Choix rapides (au plus 3), dans l'ordre des cibles ; vide au-delà de 3. */
  options: Array<{ id: string; label: string; v: string; h: string }>;
}

/**
 * Question « Lequel ? » (§2) : les cibles demandées par le modèle, seulement celles que l'étape propose (jamais un
 * élément flouté, hors cadre ou personnel). Moins de 2 : pas d'homonymes, null.
 */
export function pickOf(step: TargetStep | undefined, ids: string[]): Pick | null {
  if (!step || step.kind !== 'image') return null;
  const shown = imageTargets(step);
  const picked = [...new Set(ids)]
    .map((id) => shown.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t);
  if (picked.length < 2) return null;
  const roles = new Set(picked.map((t) => t.role ?? 'other'));
  const role = roles.size === 1 ? [...roles][0]! : 'other';
  return {
    role: SAID_ROLES.includes(role) ? role : 'other',
    label: picked[0]!.label,
    count: picked.length,
    options:
      picked.length > MAX_CHOICES
        ? []
        : picked.map((t) => {
            const w = whereOf(t.rect);
            return { id: t.id, label: t.label, v: w.v, h: w.h };
          }),
  };
}
