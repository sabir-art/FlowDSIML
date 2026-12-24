/**
 * « Se connecter avec TutoClick », côté extension (docs/tech/extension-connexion-app.md) : demande ouverte
 * depuis le popup, puis réception des messages de l'app dans le service de fond. Les vérifications sont dans
 * `appConnect.ts`. Rien n'est écrit dans un journal : ni le nonce, ni le code.
 */
import { browser } from 'wxt/browser';
import { APP_URL } from './config';
import { originOf } from './external';
import { supabase } from './supabase';
import {
  CHECK_TYPE,
  CONNECT_KEY,
  checkConnect,
  checkProbe,
  connectUrl,
  isFresh,
  newNonce,
  type ConnectRefusal,
  type PendingConnect,
} from './appConnect';

async function stored(): Promise<PendingConnect | undefined> {
  return (await browser.storage.session.get(CONNECT_KEY))[CONNECT_KEY] as PendingConnect | undefined;
}

/** Popup : nouvelle demande (elle remplace la précédente), puis la page de l'app dans un nouvel onglet. */
export async function startConnect(): Promise<void> {
  const pending: PendingConnect = { nonce: newNonce(), at: Date.now() };
  await browser.storage.session.set({ [CONNECT_KEY]: pending });
  await browser.tabs.create({
    url: connectUrl(APP_URL, pending.nonce, browser.runtime.id),
    active: true,
  });
}

/** Popup, « Annuler » : la demande est retirée, le nonce ne vaut plus rien. */
export async function cancelConnect(): Promise<void> {
  await browser.storage.session.remove(CONNECT_KEY);
}

/**
 * Popup : où en est la demande ? `waiting` avec le temps restant, `expired` (elle est alors retirée), ou
 * `none`.
 */
export async function connectState(): Promise<
  { state: 'none' | 'expired' } | { state: 'waiting'; left: number }
> {
  const pending = await stored();
  if (!pending) return { state: 'none' };
  const now = Date.now();
  if (isFresh(pending, now)) return { state: 'waiting', left: pending.at + 5 * 60_000 - now };
  await browser.storage.session.remove(CONNECT_KEY);
  return { state: 'expired' };
}

/**
 * Service de fond : message `fd:connect-check` ou `fd:connect` venu d'une page. `senderOrigin` est l'origine
 * donnée par Chrome, sans repli sur l'adresse de la page.
 */
export async function receiveConnect(
  msg: unknown,
  senderOrigin: string | undefined,
): Promise<{ ok: true } | { ok: false; error: ConnectRefusal }> {
  const pending = await stored();
  const appOrigin = originOf(APP_URL);
  const expire = async <T extends { ok: boolean; error?: string }>(r: T): Promise<T> => {
    // Une demande périmée ne sert plus à rien : elle est retirée
    if (!r.ok && r.error === 'expired') await browser.storage.session.remove(CONNECT_KEY);
    return r;
  };
  // Contrôle : aucun effet, la demande reste en attente
  if ((msg as { type?: unknown }).type === CHECK_TYPE)
    return expire(checkProbe(msg, senderOrigin, appOrigin, pending, Date.now()));
  const checked = await expire(checkConnect(msg, senderOrigin, appOrigin, pending, Date.now()));
  if (!checked.ok) return checked;
  // Usage unique : la demande est effacée AVANT l'échange du code
  await browser.storage.session.remove(CONNECT_KEY);
  // Le code donne à l'extension SA session : celle de l'app n'est ni lue ni partagée
  const { error } = await supabase.auth.verifyOtp({ token_hash: checked.code, type: 'magiclink' });
  return error ? { ok: false, error: 'code' } : { ok: true };
}
