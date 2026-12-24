/**
 * « Se connecter avec TutoClick », côté extension (docs/tech/extension-connexion-app.md) : ouverture de la
 * demande depuis le popup, puis réception du code dans le service de fond. Les vérifications sont dans
 * `appConnect.ts`. Rien n'est écrit dans un journal : ni le nonce, ni le code.
 */
import { browser } from 'wxt/browser';
import { APP_URL } from './config';
import { originOf } from './external';
import { supabase } from './supabase';
import {
  CONNECT_KEY,
  checkConnect,
  connectUrl,
  newNonce,
  type ConnectRefusal,
  type PendingConnect,
} from './appConnect';

/** Popup : nouvelle demande (elle remplace la précédente), puis la page de l'app dans un nouvel onglet. */
export async function startConnect(): Promise<void> {
  const pending: PendingConnect = { nonce: newNonce(), at: Date.now() };
  await browser.storage.session.set({ [CONNECT_KEY]: pending });
  await browser.tabs.create({ url: connectUrl(APP_URL, pending.nonce), active: true });
}

/**
 * Service de fond : message `fd:connect` venu d'une page. `senderOrigin` est l'origine donnée par Chrome,
 * sans repli sur l'adresse de la page. La demande est effacée AVANT l'échange du code : usage unique.
 */
export async function receiveConnect(
  msg: unknown,
  senderOrigin: string | undefined,
): Promise<{ ok: true } | { ok: false; error: ConnectRefusal | 'refused' }> {
  const stored = await browser.storage.session.get(CONNECT_KEY);
  const pending = stored[CONNECT_KEY] as PendingConnect | undefined;
  const checked = checkConnect(msg, senderOrigin, originOf(APP_URL), pending, Date.now());
  if (!checked.ok) {
    // Une demande périmée ne sert plus à rien : elle est retirée
    if (checked.error === 'expired') await browser.storage.session.remove(CONNECT_KEY);
    return checked;
  }
  await browser.storage.session.remove(CONNECT_KEY);
  // Le code donne à l'extension SA session : celle de l'app n'est ni lue ni partagée
  const { error } = await supabase.auth.verifyOtp({ token_hash: checked.tokenHash, type: 'magiclink' });
  return error ? { ok: false, error: 'refused' } : { ok: true };
}
