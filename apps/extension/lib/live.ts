import { matchText } from '@flowdsiml/core';

/**
 * r013, voie A (docs/tech/capture-en-direct.md §4.2) : l'app montre les étapes de la capture en cours, que
 * l'extension garde dans le navigateur. Rien n'est envoyé au serveur : l'app interroge l'extension par le
 * canal existant (origine exacte de l'app), l'extension ne pousse rien.
 * Ce fichier ne contient que le contrat : forme des messages et des réponses, pures et testées.
 *
 * Sections : 1. messages reçus · 2. réponse · 3. titre montré.
 */

// ===== 1. Messages reçus =====

export const LIVE_TYPES = ['fd:live', 'fd:live-image', 'fd:live-focus'] as const;
export type LiveType = (typeof LIVE_TYPES)[number];
/** `account` : le compte ouvert dans l'app n'est pas celui de l'extension (rien d'autre n'est dit). */
export type LiveRefusal = 'origin' | 'schema' | 'signed-out' | 'account';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Identifiants que l'app dit déjà avoir : 200 au plus. */
export const LIVE_HAVE_MAX = 200;

/**
 * `user` : identifiant du compte ouvert dans l'app (lot 23). L'extension le compare au sien avant de répondre ;
 * absent (app plus ancienne), la comparaison n'a pas lieu.
 */
export type LiveRequest = (
  | { type: 'fd:live'; demoId: string | null; have: string[] }
  | { type: 'fd:live-image'; id: string }
  | { type: 'fd:live-focus' }
) & { user?: string };

const KEYS: Record<LiveType, string[]> = {
  'fd:live': ['demoId', 'have', 'type', 'v'],
  'fd:live-image': ['id', 'type', 'v'],
  'fd:live-focus': ['type', 'v'],
};

/** Vrai si le message appartient à ce contrat, quelle que soit sa validité. */
export function isLive(msg: unknown): boolean {
  const type = !!msg && typeof msg === 'object' ? (msg as { type?: unknown }).type : undefined;
  return typeof type === 'string' && (LIVE_TYPES as readonly string[]).includes(type);
}

/** Origine exacte de l'app, puis schéma strict : aucune clé en plus ni en moins. */
export function parseLive(
  msg: unknown,
  senderOrigin: string | undefined,
  appOrigin: string | null,
): { ok: true; req: LiveRequest } | { ok: false; error: LiveRefusal } {
  if (!appOrigin || !senderOrigin || senderOrigin !== appOrigin) return { ok: false, error: 'origin' };
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, error: 'schema' };
  const m = msg as Record<string, unknown>;
  const type = m.type as LiveType;
  const keys = KEYS[type];
  // Seule clé facultative : `user`, le compte ouvert dans l'app
  const got = Object.keys(m)
    .filter((k) => k !== 'user')
    .sort();
  if (!keys || m.v !== 1 || got.length !== keys.length || got.some((k, i) => k !== keys[i]))
    return { ok: false, error: 'schema' };
  if ('user' in m && (typeof m.user !== 'string' || !UUID.test(m.user)))
    return { ok: false, error: 'schema' };
  const user = typeof m.user === 'string' ? { user: m.user } : {};
  if (type === 'fd:live-focus') return { ok: true, req: { type, ...user } };
  if (type === 'fd:live-image')
    return typeof m.id === 'string' && UUID.test(m.id)
      ? { ok: true, req: { type, id: m.id, ...user } }
      : { ok: false, error: 'schema' };
  const demoOk = m.demoId === null || (typeof m.demoId === 'string' && UUID.test(m.demoId));
  const have = m.have;
  if (
    !demoOk ||
    !Array.isArray(have) ||
    have.length > LIVE_HAVE_MAX ||
    have.some((h) => typeof h !== 'string' || !UUID.test(h))
  )
    return { ok: false, error: 'schema' };
  return { ok: true, req: { type, demoId: m.demoId as string | null, have: have as string[], ...user } };
}

// ===== 2. Réponse =====

export type LiveState = 'none' | 'recording' | 'paused' | 'review' | 'sending' | 'stopped' | 'sent';
export type LiveMode = 'clicks' | 'mobile' | 'html' | 'sandbox';
export interface LiveStep {
  id: string;
  title: string;
  /** Vignette de 320 px, zones repérées floutées ; absente en HTML et Sandbox, ou si l'app l'a déjà. */
  thumb?: string;
}
export type LiveReply =
  | { ok: true; state: 'none' }
  | {
      ok: true;
      state: Exclude<LiveState, 'none'>;
      demoId: string;
      newDemo: boolean;
      workspaceId: string;
      mode: LiveMode;
      afterStepId: string | null;
      steps: LiveStep[];
      done: number;
    }
  | { ok: false; error: LiveRefusal };

/** Vignettes par réponse : 20 au plus, 1 Mo au plus ; les autres partent au message suivant. */
export const LIVE_THUMBS_MAX = 20;
export const LIVE_BYTES_MAX = 1_000_000;

/**
 * Pose les vignettes sur les étapes que l'app n'a pas encore (`have`), dans l'ordre, sans dépasser 20 vignettes
 * ni 1 Mo. `thumbOf` rend la vignette d'une étape (ou null : pas d'image, vignette trop lourde).
 */
export async function withThumbs(
  steps: Array<{ id: string; title: string }>,
  have: string[],
  thumbOf: (id: string) => Promise<string | null>,
): Promise<LiveStep[]> {
  const known = new Set(have);
  let count = 0;
  let bytes = 0;
  const out: LiveStep[] = [];
  for (const s of steps) {
    if (known.has(s.id) || count >= LIVE_THUMBS_MAX) {
      out.push({ id: s.id, title: s.title });
      continue;
    }
    const thumb = await thumbOf(s.id);
    if (!thumb || bytes + thumb.length > LIVE_BYTES_MAX) {
      out.push({ id: s.id, title: s.title });
      continue;
    }
    count++;
    bytes += thumb.length;
    out.push({ id: s.id, title: s.title, thumb });
  }
  return out;
}

// ===== 3. Titre montré =====

/**
 * Titre d'une étape montré à l'app avant l'envoi : celui de la page, sauf si une donnée personnelle y est
 * reconnue (e-mail, téléphone…), auquel cas « Étape n ». Il ne quitte pas le navigateur de la personne.
 */
export function liveTitle(title: string | undefined, n: number): string {
  const t = (title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return !t || matchText(t).length ? `Étape ${n}` : t;
}
