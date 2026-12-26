/**
 * Message d'erreur montré à la personne (popup, vérification avant l'envoi) : toujours en français et en mots
 * simples (D5, microcopy §erreurs : ce qui s'est passé, puis quoi faire). Un message technique de Chrome ou
 * du serveur (souvent en anglais) n'est jamais affiché tel quel : il est reconnu, ou remplacé par une phrase
 * selon le moment de l'échec.
 */
import { PAGE_NOT_CAPTURABLE } from './capturable';
import { strings } from './i18n';

/** Moment de l'échec : connexion, chargement des espaces, démarrage, capture en cours, envoi. */
export type ErrorMoment = 'login' | 'load' | 'start' | 'capture' | 'send';

/** `resend` : le bandeau propose de renvoyer l'e-mail de confirmation (recette UX 0.4.3, EXT-043-02). */
export type ErrorText = { title?: string; text: string; retry?: boolean; resend?: boolean };

/** Messages écrits par l'extension elle-même, déjà en français : affichés tels quels. */
const OWN = new Set<string>(['Format mobile : pas encore disponible dans cette version.']);

const NETWORK = /failed to fetch|networkerror|network request failed|load failed|err_internet|err_network/i;

const SESSION =
  /^non connecté$|jwt|not authenticated|invalid refresh token|session (?:not found|missing|expired)|\b401\b/i;

const RULES: Array<{ re: RegExp; to: (moment: ErrorMoment) => ErrorText }> = [
  // Adresse connue d'avance comme impossible à capturer : la capture n'a pas été tentée
  {
    re: new RegExp(`^${PAGE_NOT_CAPTURABLE}$`),
    to: () => ({ title: strings.errPageTitle, text: strings.errPageText, retry: true }),
  },
  { re: /invalid login credentials/i, to: () => ({ text: strings.badCredentials }) },
  { re: /email not confirmed/i, to: () => ({ text: strings.errEmailUnconfirmed, resend: true }) },
  { re: /rate limit|too many requests|\b429\b/i, to: () => ({ text: strings.errTooMany }) },
  {
    re: NETWORK,
    // À l'envoi, on dit aussi que rien n'est perdu (EXT-043-05)
    to: (moment) =>
      moment === 'send'
        ? { text: strings.sendOffline }
        : { title: strings.errNetworkTitle, text: strings.errNetworkText },
  },
  {
    re: SESSION,
    // À l'envoi, on dit aussi que rien n'est perdu et où se reconnecter
    to: (moment) => ({ text: moment === 'send' ? strings.sendSession : strings.errSession }),
  },
  {
    // Page système, boutique de Chrome, onglet fermé : Chrome refuse la capture
    re: /activetab|chrome pages cannot|cannot access|cannot be scripted|extensions gallery|no tab with id|chrome:\/\//i,
    to: () => ({ title: strings.errPageTitle, text: strings.errPageText, retry: true }),
  },
];

const FALLBACK: Record<ErrorMoment, () => string> = {
  login: () => strings.errLogin,
  load: () => strings.errLoad,
  start: () => strings.errStart,
  capture: () => strings.errCapture,
  send: () => strings.sendServer,
};

/** Vrai si le message est un texte de l'extension (table des textes, ou message français du service). */
function isOwn(raw: string): boolean {
  return OWN.has(raw) || (Object.values(strings) as string[]).includes(raw);
}

export function errorText(raw: string, moment: ErrorMoment): ErrorText {
  const msg = raw.trim();
  if (isOwn(msg)) return { text: msg };
  // Le texte technique n'est jamais affiché. Il n'est écrit dans la console que dans une construction de
  // test, pour le diagnostic : rien de technique dans la console d'une construction de la boutique.
  if (import.meta.env.WXT_E2E === '1') console.debug('[TutoClick] erreur technique :', msg);
  for (const r of RULES) if (r.re.test(msg)) return r.to(moment);
  return { text: FALLBACK[moment]() };
}

/** Message d'une erreur d'envoi : celui d'une Error, ou d'un objet simple rendu par un appel à la base. */
function saidBy(err: unknown): string {
  const said = (err as { message?: unknown } | null)?.message;
  return typeof said === 'string' ? said : String(err ?? '');
}

/** Refus du serveur à l'envoi que réessayer ne règle pas (docs/ux/specs/extension-echecs.md, D2 à D5). */
export type RefusalKind = 'session' | 'forbidden' | 'planSteps' | 'tooBig';

/**
 * Nature du refus : session expirée, droits retirés ou espace supprimé, limite d'étapes de l'offre, envoi trop
 * lourd. Null pour toute autre erreur (coupure de réseau, panne du serveur : réessayer a un sens).
 */
export function refusalKind(err: unknown): RefusalKind | null {
  const e = (err ?? {}) as { code?: unknown; status?: unknown; statusCode?: unknown };
  const code = String(e.code ?? '');
  const status = String(e.status ?? e.statusCode ?? '');
  const msg = saidBy(err).trim();
  if (NETWORK.test(msg)) return null;
  if (SESSION.test(msg) || status === '401') return 'session';
  if (/PLAN_LIMIT/.test(msg)) return 'planSteps';
  if (status === '413' || /TOO_BIG|payload too large|exceeded the maximum allowed size|\b413\b/i.test(msg))
    return 'tooBig';
  if (code === '42501' || status === '403' || /^FORBIDDEN$|row-level security|permission denied/i.test(msg))
    return 'forbidden';
  return null;
}

/**
 * Phrase d'un refus : la cause, et que les captures restent dans le navigateur. `space` : nom de l'espace visé,
 * quand il est connu. Sans autre recours à l'écran (`ask`), les droits retirés disent à qui demander l'accès.
 */
export function refusalText(kind: RefusalKind, space?: string | null, ask = true): string {
  if (kind === 'session') return strings.sendSession;
  if (kind === 'planSteps') return strings.sendPlanSteps;
  if (kind === 'tooBig') return strings.sendTooBig;
  const what = space ? strings.sendForbidden.replace('{space}', space) : strings.sendForbiddenUnnamed;
  // `ask` faux : l'écran propose de choisir un autre espace, inutile de renvoyer vers un administrateur
  return ask ? `${what} ${strings.sendForbiddenAsk}` : what;
}

/**
 * D5 : étape refusée pour son poids, quand l'envoi sait laquelle (captures d'écran). Le poids est dit s'il est
 * connu ; la limite du serveur ne l'est pas d'ici. Null si l'erreur ne nomme pas d'étape. `redo` : l'étape ne
 * peut pas être retirée (capture guidée), le texte dit de la refaire.
 */
export function tooBigStep(err: unknown, redo = false): { step: number; text: string } | null {
  const e = (err ?? {}) as { step?: unknown; bytes?: unknown };
  if (refusalKind(err) !== 'tooBig' || typeof e.step !== 'number') return null;
  const mb = typeof e.bytes === 'number' ? e.bytes / (1024 * 1024) : 0;
  // En dessous de 1 Mo, le poids n'explique rien (le refus vient d'ailleurs) : il n'est pas dit
  const size = mb >= 1 ? ` (${mb < 10 ? mb.toFixed(1).replace('.', ',') : Math.round(mb)}\u00a0Mo)` : '';
  return {
    step: e.step,
    // `redo` : capture guidée, l'étape ne se retire pas de l'écran de vérification : on la refait
    text: (redo ? strings.sendTooBigRedo : strings.sendTooBigStep)
      .replace('{n}', String(e.step))
      .replace('{size}', size),
  };
}

/** Phrase du refus d'une erreur d'envoi, ou null si ce n'en est pas un. */
export function sendRefusal(err: unknown, space?: string | null): string | null {
  const kind = refusalKind(err);
  return kind ? refusalText(kind, space) : null;
}

/**
 * EXT-043-05 : phrase d'un envoi échoué, pour les deux écrans de vérification et la vidéo.
 * Sans réseau : les captures sont gardées, on le dit. Refus que réessayer ne règle pas : sa cause (sendRefusal).
 * Sinon la phrase de l'écran (erreur du serveur).
 * `adding` : l'envoi ajoute à une démo existante.
 */
export function sendFailure(err: unknown, serverText: string, adding = false, space?: string | null): string {
  const msg = saidBy(err);
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (offline || NETWORK.test(msg)) return strings.sendOffline;
  // Ajout à une démo qui a disparu (ou droits retirés) : réessayer ne servirait à rien, on le dit
  if (adding && demoGone(err) && !SESSION.test(msg)) return strings.destGone;
  return sendRefusal(err, space) ?? serverText;
}

/**
 * Ajout à une démo (EXT-02 §8.5) : la démo visée a-t-elle disparu, ou la personne n'a-t-elle plus le droit de
 * la modifier ? Vrai seulement pour un refus de la base ou du stockage qui le dit (droits, démo absente). Une
 * coupure de réseau ou une erreur passagère n'en est pas une : « Envoyer » reprendra, il ne faut pas pousser
 * la personne à annuler son ajout.
 */
export function demoGone(err: unknown): boolean {
  const e = (err ?? {}) as { code?: unknown; status?: unknown; statusCode?: unknown; message?: unknown };
  const code = String(e.code ?? '');
  const status = String(e.status ?? e.statusCode ?? '');
  const message = typeof e.message === 'string' ? e.message : '';
  if (NETWORK.test(message)) return false;
  // 42501 : droits refusés (RLS) ; 23503 : la démo n'existe plus (clé étrangère)
  if (code === '42501' || code === '23503') return true;
  // Lue avant l'envoi (lib/demoAlive.ts), ou dite par html-ingest : effacée, ou dans la corbeille
  if (code === 'DEMO_GONE' || /DEMO_GONE|DEMO_NOT_FOUND/.test(message)) return true;
  // Démo effacée pour de bon : un déclencheur répond avant la clé étrangère (P0001 est aussi le code de PLAN_LIMIT)
  if (code === 'P0001' && /introuvable/i.test(message)) return true;
  if (status === '403' || status === '404') return true;
  return /row-level security|violates foreign key|permission denied/i.test(message);
}
