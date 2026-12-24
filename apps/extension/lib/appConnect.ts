/**
 * « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md) : la personne, déjà connectée à
 * l'app, autorise l'extension d'un clic. L'app envoie un code à usage unique ; l'extension l'échange contre
 * sa propre session. Ce fichier ne contient que les vérifications, pures : aucun accès au réseau ni au
 * stockage.
 *
 * Sections : 1. demande en attente · 2. vérification des messages reçus.
 */

// ===== 1. Demande en attente =====

/** Clé de `chrome.storage.session` : la demande disparaît à la fermeture du navigateur. */
export const CONNECT_KEY = 'fd.connect';
export const CONNECT_TYPE = 'fd:connect';
/** Durée de vie d'une demande. */
export const CONNECT_TTL = 5 * 60_000;

export interface PendingConnect {
  nonce: string;
  at: number;
}

/** Nonce de 128 bits, en hexadécimal (32 caractères) : format convenu avec la page de l'app. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Page de l'app qui demande l'accord. Le nonce seul ne donne accès à rien : il peut être dans l'adresse.
 * `ext` est l'identifiant de cette extension : la page le compare à celui de sa construction et refuse s'il
 * diffère (elle n'envoie jamais ailleurs qu'à l'identifiant de sa construction).
 */
export function connectUrl(appUrl: string, nonce: string, extensionId: string): string {
  return `${appUrl.replace(/\/$/, '')}/#/extension/connexion?n=${nonce}&ext=${extensionId}`;
}

/** Demande encore valable à cet instant. */
export function isFresh(pending: PendingConnect | undefined, now: number): pending is PendingConnect {
  return !!pending && now - pending.at >= 0 && now - pending.at <= CONNECT_TTL;
}

// ===== 2. Vérification des messages reçus =====

/** Message de contrôle : la demande est-elle encore valable ? Ne consomme rien, ne connecte rien. */
export const CHECK_TYPE = 'fd:connect-check';

export type CheckRefusal = 'origin' | 'schema' | 'no-request' | 'expired' | 'nonce';
/** `code` : forme du code refusée, ou échange refusé par le serveur. */
export type ConnectRefusal = CheckRefusal | 'code';

const NONCE = /^[0-9a-f]{32}$/;
/** Code de connexion : jeton haché rendu par le serveur (lettres, chiffres, tirets), jamais une adresse. */
const CODE = /^[A-Za-z0-9_-]{20,200}$/;

/** Comparaison à temps constant de deux chaînes de même alphabet. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Vrai si le message appartient à ce parcours (contrôle ou connexion), quelle que soit sa validité. */
export function isConnect(msg: unknown): boolean {
  const type = !!msg && typeof msg === 'object' ? (msg as { type?: unknown }).type : undefined;
  return type === CONNECT_TYPE || type === CHECK_TYPE;
}

/** Vérifications communes, dans l'ordre : origine exacte, forme stricte, demande en attente, délai, nonce. */
function checkRequest(
  msg: unknown,
  type: string,
  keys: string[],
  senderOrigin: string | undefined,
  appOrigin: string | null,
  pending: PendingConnect | undefined,
  now: number,
): { ok: true; m: Record<string, unknown> } | { ok: false; error: CheckRefusal } {
  if (!appOrigin || !senderOrigin || senderOrigin !== appOrigin) return { ok: false, error: 'origin' };
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, error: 'schema' };
  const m = msg as Record<string, unknown>;
  const got = Object.keys(m).sort();
  if (got.length !== keys.length || got.some((k, i) => k !== keys[i])) return { ok: false, error: 'schema' };
  if (m.type !== type || m.v !== 1 || typeof m.nonce !== 'string') return { ok: false, error: 'schema' };
  if (!pending || typeof pending.nonce !== 'string' || !NONCE.test(pending.nonce))
    return { ok: false, error: 'no-request' };
  if (!isFresh(pending, now)) return { ok: false, error: 'expired' };
  if (!sameText(m.nonce, pending.nonce)) return { ok: false, error: 'nonce' };
  return { ok: true, m };
}

/** `fd:connect-check` : `{ type, v, nonce }`, rien de plus. */
export function checkProbe(
  msg: unknown,
  senderOrigin: string | undefined,
  appOrigin: string | null,
  pending: PendingConnect | undefined,
  now: number,
): { ok: true } | { ok: false; error: CheckRefusal } {
  const r = checkRequest(msg, CHECK_TYPE, ['nonce', 'type', 'v'], senderOrigin, appOrigin, pending, now);
  return r.ok ? { ok: true } : r;
}

/**
 * `fd:connect` : `{ type, v, nonce, code }`, rien de plus (ni e-mail, ni jeton de session). Sur un succès,
 * l'appelant EFFACE la demande avant d'utiliser le code : elle ne sert qu'une fois, même si l'échange échoue.
 */
export function checkConnect(
  msg: unknown,
  senderOrigin: string | undefined,
  appOrigin: string | null,
  pending: PendingConnect | undefined,
  now: number,
): { ok: true; code: string } | { ok: false; error: ConnectRefusal } {
  const r = checkRequest(
    msg,
    CONNECT_TYPE,
    ['code', 'nonce', 'type', 'v'],
    senderOrigin,
    appOrigin,
    pending,
    now,
  );
  if (!r.ok) return r;
  if (typeof r.m.code !== 'string') return { ok: false, error: 'schema' };
  if (!CODE.test(r.m.code)) return { ok: false, error: 'code' };
  return { ok: true, code: r.m.code };
}
