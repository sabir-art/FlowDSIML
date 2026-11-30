/**
 * Pages liées, variante B (spec du 30/11, §2.3) : capture en série des pages choisies dans « Autres
 * pages ». Machine d'états pure (sans navigateur) : passe de 20 pages au plus, pages ajoutées, en échec
 * (page introuvable, délai dépassé), décochées, restantes, et les reprises (Reprendre, Réessayer, passe
 * suivante). Le service l'applique et ouvre les pages une à une dans l'onglet capturé.
 */
import { PASS_MAX, type SitePage } from './linkedPages';

export type FailReason = '404' | 'timeout';
export interface Series {
  status: 'running' | 'done' | 'stopped' | 'error';
  /** Passe en cours : pages à ouvrir, dans l'ordre ; `i` est la page en cours. */
  queue: SitePage[];
  i: number;
  added: SitePage[];
  /** Pages ajoutées pendant la passe en cours (messages Terminé, Arrêté, Erreur). */
  passAdded: number;
  failed: Array<SitePage & { reason: FailReason }>;
  /** Décochées par l'auteur (jamais ouvertes ; « Vérifier avant l'envoi » et le plan les listent). */
  unchecked: SitePage[];
  /** Au-delà de la limite de 20 : pour la passe suivante. */
  rest: SitePage[];
}

export function startSeries(checked: SitePage[], unchecked: SitePage[], prev?: Series | null): Series {
  return {
    status: checked.length ? 'running' : 'done',
    queue: checked.slice(0, PASS_MAX),
    i: 0,
    added: prev?.added ?? [],
    passAdded: 0,
    failed: [],
    unchecked: mergeUnique(prev?.unchecked ?? [], unchecked).filter(
      (u) => !checked.some((c) => c.url === u.url),
    ),
    rest: checked.slice(PASS_MAX),
  };
}

const mergeUnique = (a: SitePage[], b: SitePage[]) => [
  ...a,
  ...b.filter((x) => !a.some((y) => y.url === x.url)),
];

/** Page en cours d'ouverture, s'il y en a une. */
export const currentPage = (s: Series | null | undefined): SitePage | null =>
  s?.status === 'running' ? (s.queue[s.i] ?? null) : null;

function advance(s: Series): Series {
  const i = s.i + 1;
  if (i < s.queue.length) return { ...s, i };
  return { ...s, i, status: s.failed.length ? 'error' : 'done' };
}

export const pageCaptured = (s: Series): Series =>
  s.status === 'running' && s.queue[s.i]
    ? advance({ ...s, added: mergeUnique(s.added, [s.queue[s.i]!]), passAdded: s.passAdded + 1 })
    : s;

export const pageFailed = (s: Series, reason: FailReason): Series =>
  s.status === 'running' && s.queue[s.i]
    ? advance({ ...s, failed: [...s.failed, { ...s.queue[s.i]!, reason }] })
    : s;

/** « Arrêter » : les pages ajoutées restent ; le reste de la passe attend « Reprendre ». */
export const stopSeries = (s: Series): Series => (s.status === 'running' ? { ...s, status: 'stopped' } : s);

/** Pages de la passe qui restent à capturer (après un arrêt). */
export const remaining = (s: Series): SitePage[] => (s.status === 'stopped' ? s.queue.slice(s.i) : []);

export const resumeSeries = (s: Series): Series =>
  s.status === 'stopped' && s.i < s.queue.length ? { ...s, status: 'running' } : s;

/** « Réessayer » : seulement les pages en échec. */
export const retrySeries = (s: Series): Series =>
  s.failed.length
    ? { ...s, status: 'running', queue: s.failed.map(({ url, title }) => ({ url, title })), i: 0, failed: [] }
    : s;

/** « Capturer les {r} pages suivantes ». */
export const nextPass = (s: Series): Series =>
  s.rest.length
    ? {
        ...s,
        status: 'running',
        queue: s.rest.slice(0, PASS_MAX),
        rest: s.rest.slice(PASS_MAX),
        i: 0,
        failed: [],
        passAdded: 0,
      }
    : s;

/** Badge de « Autres pages » selon l'état (spec §2.3) ; `checked` : pages cochées du résumé. */
export function badgeOf(s: Series | null | undefined, checked: number): number {
  if (!s) return checked;
  if (s.status === 'running') return 0;
  if (s.status === 'stopped') return s.queue.length - s.i;
  if (s.status === 'error') return s.failed.length;
  return checked;
}
