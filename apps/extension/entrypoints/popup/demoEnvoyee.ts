import { strings } from '@/lib/i18n';
import { clearSent, lastSent } from '@/lib/lastSent';
import { $, app, show } from './base';

/**
 * 0.4.25 (spec extension-0425-nouvel-utilisateur, P3-7) : au retour sur l'accueil après un envoi, un encart de
 * succès « Démo envoyée : … · Ouvrir dans TutoClick ». Il disparaît à la capture suivante (le service l'efface
 * au démarrage) ou avec sa croix « Fermer ».
 */

/** Affiche ou retire l'encart selon la dernière démo envoyée par le compte connecté. */
export async function syncSent() {
  const sent = await lastSent();
  show('sent', !!sent);
  if (!sent) return;
  $('sent-title').textContent = sent.title;
  $<HTMLAnchorElement>('sent-open').href = `${app}/#/demos/${sent.demoId}/edit`;
}

// ===== Mise en place : croix « Fermer » =====
export function initSent() {
  $('sent-close').setAttribute('aria-label', strings.sentClose);
  $('sent-close').title = strings.sentClose;
  $('sent-close').addEventListener('click', () => {
    show('sent', false);
    void clearSent();
  });
}
