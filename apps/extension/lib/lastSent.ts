import { browser } from 'wxt/browser';
import { supabase } from './supabase';

/**
 * 0.4.25 (spec extension-0425-nouvel-utilisateur, P3-7) : la dernière démo envoyée, pour que le popup propose de
 * l'ouvrir au retour sur l'accueil (« Démo envoyée : … · Ouvrir dans TutoClick »). Gardée pour le compte qui l'a
 * envoyée seulement ; effacée à la capture suivante ou par la croix « Fermer ».
 */
export const LAST_SENT_KEY = 'fd.lastSent';
export interface LastSent {
  demoId: string;
  title: string;
  userId: string;
}

/** Après un envoi réussi (pages de vérification). Sans session lisible, rien n'est gardé. */
export async function noteSent(demoId: string, title: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return;
  const sent: LastSent = { demoId, title: title.trim().slice(0, 160), userId };
  await browser.storage.local.set({ [LAST_SENT_KEY]: sent });
}

/** La dernière démo envoyée par le compte connecté, sinon null. */
export async function lastSent(): Promise<LastSent | null> {
  const v = (await browser.storage.local.get(LAST_SENT_KEY))[LAST_SENT_KEY] as Partial<LastSent> | undefined;
  if (!v || typeof v.demoId !== 'string' || typeof v.userId !== 'string') return null;
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== v.userId) return null;
  return { demoId: v.demoId, title: typeof v.title === 'string' ? v.title : '', userId: v.userId };
}

export const clearSent = () => browser.storage.local.remove(LAST_SENT_KEY);
