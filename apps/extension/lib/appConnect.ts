/**
 * « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md) : la personne, déjà connectée à
 * l'app, autorise l'extension d'un clic. L'app envoie un code à usage unique ; l'extension l'échange contre
 * sa propre session. Ce fichier ne contient que les vérifications, pures : aucun accès au réseau ni au
 * stockage.
 *
 * Sections : 1. demande en attente · 2. vérification du message reçu.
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

/** Nonce de 256 bits, en hexadécimal. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Page de l'app qui demande l'accord. Le nonce seul ne donne accès à rien : il peut être dans l'adresse. */
export function connectUrl(appUrl: string, nonce: string): string {
  return `${appUrl.replace(/\/$/, '')}/#/extension/connexion?n=${nonce}`;
}

// ===== 2. Vérification du message reçu =====

export type ConnectRefusal = 'origin' | 'schema' | 'no-request' | 'expired' | 'nonce' | 'token';

const NONCE = /^[0-9a-f]{64}$/;
/** Code de connexion : jeton haché rendu par le serveur (lettres, chiffres, tirets), jamais une adresse. */
const TOKEN = /^[A-Za-z0-9_-]{16,256}$/;
const KEYS = ['nonce', 'tokenHash', 'type', 'v'];

/** Comparaison à temps constant de deux chaînes de même alphabet. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Vrai si le message est une demande de connexion (quelle que soit sa validité). */
export function isConnect(msg: unknown): boolean {
  return !!msg && typeof msg === 'object' && (msg as { type?: unknown }).type === CONNECT_TYPE;
}

/**
 * Vérifie, dans l'ordre : origine exacte de l'app, forme du message, demande en attente, délai, nonce, forme
 * du code. Un seul échec et c'est un refus. Sur un succès, l'appelant EFFACE la demande avant d'utiliser le
 * code : elle ne sert qu'une fois, même si la suite échoue.
 */
export function checkConnect(
  msg: unknown,
  senderOrigin: string | undefined,
  appOrigin: string | null,
  pending: PendingConnect | undefined,
  now: number,
): { ok: true; tokenHash: string } | { ok: false; error: ConnectRefusal } {
  if (!appOrigin || !senderOrigin || senderOrigin !== appOrigin) return { ok: false, error: 'origin' };
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, error: 'schema' };
  const m = msg as Record<string, unknown>;
  const keys = Object.keys(m).sort();
  if (keys.length !== KEYS.length || keys.some((k, i) => k !== KEYS[i]))
    return { ok: false, error: 'schema' };
  if (m.type !== CONNECT_TYPE || m.v !== 1) return { ok: false, error: 'schema' };
  if (typeof m.nonce !== 'string' || typeof m.tokenHash !== 'string') return { ok: false, error: 'schema' };
  if (!pending || typeof pending.nonce !== 'string' || !NONCE.test(pending.nonce))
    return { ok: false, error: 'no-request' };
  if (!(now - pending.at >= 0 && now - pending.at <= CONNECT_TTL)) return { ok: false, error: 'expired' };
  if (!sameText(m.nonce, pending.nonce)) return { ok: false, error: 'nonce' };
  if (!TOKEN.test(m.tokenHash)) return { ok: false, error: 'token' };
  return { ok: true, tokenHash: m.tokenHash };
}
