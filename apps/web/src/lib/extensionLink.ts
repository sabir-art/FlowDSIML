import { EXTENSION_ID } from './env';
import { supabase } from './supabase';

/**
 * EXT-CONNECT : seul message de l'app vers l'extension (spec L48-G §5) : « attacher une capture HTML à un
 * Sandbox ». Aucun jeton ni donnée de session : l'extension agit avec sa propre session, et la base (RLS)
 * vérifie le droit de modifier ce Sandbox. `chrome.runtime.sendMessage` n'existe dans la page que si
 * l'extension l'autorise (externally_connectable, origine exacte de l'app).
 */
export type AttachResult =
  | { ok: true; started: boolean }
  | { ok: false; error: 'unavailable' | 'signed-out' | 'busy' | 'origin' | 'schema' | string };

type ChromeRuntime = {
  sendMessage: (id: string, msg: unknown, cb: (r: unknown) => void) => void;
  lastError?: unknown;
};

export function captureInExtension(req: {
  demoId: string;
  workspaceId: string;
  url: string;
}): Promise<AttachResult> {
  const rt = (window as unknown as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
  if (!EXTENSION_ID || typeof rt?.sendMessage !== 'function')
    return Promise.resolve({ ok: false, error: 'unavailable' });
  return new Promise((resolve) => {
    try {
      rt.sendMessage(
        EXTENSION_ID,
        { type: 'fd:sandbox-attach', v: 1, demoId: req.demoId, workspaceId: req.workspaceId, url: req.url },
        (r) => {
          if (rt.lastError || !r || typeof r !== 'object') resolve({ ok: false, error: 'unavailable' });
          else resolve(r as AttachResult);
        },
      );
    } catch {
      resolve({ ok: false, error: 'unavailable' });
    }
  });
}

/**
 * EXT-02 §8 : « Capturer de nouvelles étapes » depuis l'éditeur (extension 0.3.0). Mêmes garanties que
 * ci-dessus : messages au schéma strict, origine exacte de l'app, aucun jeton. L'app ne donne que la
 * cible (démo, étape d'insertion) et la page de départ ; l'extension lit le titre de la démo et de
 * l'étape avec sa propre session, et la base (RLS) refuse l'ajout sans droit de modification.
 */
function ask<T>(msg: Record<string, unknown>): Promise<T | null> {
  const rt = (window as unknown as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
  if (!EXTENSION_ID || typeof rt?.sendMessage !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      rt.sendMessage(EXTENSION_ID, { ...msg, v: 1 }, (r) =>
        resolve(rt.lastError || !r || typeof r !== 'object' ? null : (r as T)),
      );
    } catch {
      resolve(null);
    }
  });
}

/** Version de l'extension capable d'ajouter des étapes à une démo. */
export const ADD_STEPS_MIN = '0.3.0';
/** Version à partir de laquelle l'ajout accepte une capture HTML. */
export const ADD_HTML_MIN = '0.3.1';
export function versionAtLeast(v: string, min: string): boolean {
  const a = v.split('.').map((n) => parseInt(n, 10) || 0);
  const b = min.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
}

/** Extension présente et à jour ? (null : absente, ou trop ancienne pour répondre) */
export async function pingExtension(): Promise<{ version: string; ready: boolean; html: boolean } | null> {
  const r = await ask<{ ok: boolean; version?: string }>({ type: 'fd:ping' });
  if (!r?.ok || typeof r.version !== 'string') return null;
  return {
    version: r.version,
    ready: versionAtLeast(r.version, ADD_STEPS_MIN),
    html: versionAtLeast(r.version, ADD_HTML_MIN),
  };
}

export type AddStepsError = 'unavailable' | 'signed-out' | 'busy' | 'origin' | 'schema' | 'demo';
export type AddStepsResult = { ok: true; started: boolean } | { ok: false; error: AddStepsError | string };
export async function addStepsInExtension(req: {
  demoId: string;
  workspaceId: string;
  afterStepId: string | null;
  url: string;
  /** Captures d'écran (défaut) ou capture HTML ; « html » n'est envoyé qu'à une extension qui le comprend. */
  mode?: 'clicks' | 'html';
}): Promise<AddStepsResult> {
  return (
    (await ask<AddStepsResult>({
      type: 'fd:add-steps',
      demoId: req.demoId,
      workspaceId: req.workspaceId,
      afterStepId: req.afterStepId,
      url: req.url,
      ...(req.mode === 'html' ? { mode: 'html' } : {}),
    })) ?? { ok: false, error: 'unavailable' }
  );
}

export type AddStatus = {
  /** none : aucune capture pour cette démo ; sent : étapes envoyées, à insérer par l'éditeur. */
  state: 'none' | 'recording' | 'review' | 'sent';
  steps: number;
  stepIds: string[];
};
export async function addStatus(demoId: string): Promise<AddStatus | null> {
  const r = await ask<{ ok: boolean } & Partial<AddStatus>>({ type: 'fd:add-status', demoId });
  if (!r?.ok || !r.state) return null;
  return { state: r.state, steps: r.steps ?? 0, stepIds: Array.isArray(r.stepIds) ? r.stepIds : [] };
}
/** « Revenir à la capture » : active l'onglet de la capture (ou de la vérification). */
export const focusAddCapture = (demoId: string) => ask<{ ok: boolean }>({ type: 'fd:add-focus', demoId });
/** « Annuler l'ajout », ou accusé de réception après l'insertion : la cible est effacée. */
export const clearAddCapture = (demoId: string) => ask<{ ok: boolean }>({ type: 'fd:add-clear', demoId });

/**
 * « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md) : seule exception à « aucun jeton ». La demande
 * (nonce) vient de l'extension ; `code` est un code à usage unique, que l'extension échange contre sa propre session.
 * Sans réponse dans le délai (extension arrêtée pendant l'échange), null.
 */
type ConnectReply = { ok: boolean; error?: string };
const within = <T>(ms: number, p: Promise<T | null>): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
/** La demande est-elle encore valable ? Ne la consomme pas. */
export const checkConnect = (nonce: string) =>
  within(5_000, ask<ConnectReply>({ type: 'fd:connect-check', nonce }));
/** Après « Autoriser » : donne le code à l'extension, qui répond une fois sa session ouverte. */
export const sendConnect = (nonce: string, code: string) =>
  within(20_000, ask<ConnectReply>({ type: 'fd:connect', nonce, code }));

/**
 * Capture en direct (r013, docs/tech/capture-en-direct.md §4.2) : l'extension montre les étapes qu'elle garde dans le
 * navigateur, déjà floutées. Rien ne vient du serveur, rien n'y va ; la réponse brute est contrôlée par lib/liveCapture.
 */
type LiveMessage = { type: 'fd:live' | 'fd:live-image' | 'fd:live-focus' } & Record<string, unknown>;
/** Extension d'avant la comparaison des comptes : elle refuse la clé `user` (« schema »), on ne la lui envoie plus. */
let withoutUser = false;
/**
 * Le message porte l'identifiant du compte ouvert dans l'app : l'extension ne montre rien d'un autre compte (« account »).
 * Sans session, rien n'est demandé.
 */
async function askAsUser<T extends { ok: boolean; error?: unknown }>(msg: LiveMessage): Promise<T | null> {
  if (withoutUser) return ask<T>(msg);
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user.id;
  if (!user) return { ok: false, error: 'account' } as T;
  const r = await ask<T>({ ...msg, user });
  if (r?.error !== 'schema') return r;
  const again = await ask<T>(msg);
  if (again && again.error !== 'schema') withoutUser = true;
  return again;
}
export const askLive = (demoId: string | null, have: string[]) =>
  askAsUser<{ ok: boolean } & Record<string, unknown>>({ type: 'fd:live', demoId, have });
/** Étape choisie, en grand, pour le canevas (même flou que la vignette). */
export const askLiveImage = (id: string) =>
  askAsUser<{ ok: boolean; image?: unknown }>({ type: 'fd:live-image', id });
/** Met devant l'onglet de la capture, ou celui de la vérification. */
export const focusLive = () => askAsUser<{ ok: boolean }>({ type: 'fd:live-focus' });
