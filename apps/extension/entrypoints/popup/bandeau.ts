import { browser } from 'wxt/browser';
import { strings } from '@/lib/i18n';
import { errorText, type ErrorMoment } from '@/lib/errorText';
import { canCapture as canCapturePage } from '@/lib/capturable';
import { $, send, show } from './base';
import { renderModes } from './modes';

/** Bandeau du popup : erreur, attention, information ou bonne nouvelle, et contrôle de la page à capturer. */

// ===== Bandeau d'erreur (EXT-02 §1.3) : titre, phrase, action ; « Démarrer » désactivé, jamais masqué =====
export type Problem = {
  title?: string;
  text: string;
  retry?: boolean;
  unblock?: boolean;
  blocking?: boolean;
  /** EXT-043-02 : adresse non confirmée, proposer de renvoyer l'e-mail */
  resend?: boolean;
  /**
   * Ton du bandeau quand ce n'est pas une erreur (le rouge est réservé aux vraies erreurs) : bonne nouvelle
   * (vert, coche), attention (ambre, triangle), information (neutre). Annoncé sans urgence (role=status).
   */
  tone?: 'good' | 'warn' | 'info';
};
export let blocked = false;
export function problem(p: Problem | null) {
  $('error-title').textContent = p?.title ?? '';
  $('error-text').textContent = p ? ` ${p.text} ` : '';
  show('error-retry', !!p?.retry);
  show('error-unblock', !!p?.unblock);
  show('error-resend', !!p?.resend);
  $('error').classList.toggle('err--ok', p?.tone === 'good');
  $('error').classList.toggle('err--warn', p?.tone === 'warn');
  $('error').classList.toggle('err--info', p?.tone === 'info');
  $('error').setAttribute('role', p?.tone ? 'status' : 'alert');
  $('error').hidden = !p;
  blocked = !!p?.blocking;
  // Page impossible à capturer : les 4 lignes restent, désactivées ; destination et aide masquées
  show('dest-row', !blocked);
  show('modes-help', !blocked);
  renderModes();
}
/** P0 : micro ou webcam bloqué par Chrome : « Débloquer » rouvre la page qui explique comment faire. */
const BLOCKED = new Set([strings.micBlocked, strings.camBlocked, strings.bothBlocked]);
/** Erreur technique (Chrome, serveur) : dite en français selon le moment de l'échec, jamais telle quelle (D5). */
export const error = (msg: string | null, moment: ErrorMoment = 'start') =>
  problem(msg ? { ...errorText(msg, moment), unblock: BLOCKED.has(msg) } : null);
/**
 * L'écran de connexion est affiché. Un affichage de l'accueil encore en cours (ses lectures au serveur sont lentes)
 * ne doit plus rien y poser : CI du 1er janvier 2027, « Ouvrez la page à capturer. » sur l'écran de connexion après
 * une déconnexion.
 */
export const signedOutNow = () => !$('login').hidden;
/** Page système, hors ligne : la capture ne peut pas démarrer d'ici. */
export async function checkPage(): Promise<boolean> {
  // Écran de connexion affiché : la page à capturer ne le regarde pas (voir `signedOutNow`)
  if (signedOutNow()) return false;
  if (!navigator.onLine) {
    problem({ title: strings.errOfflineTitle, text: strings.errOfflineText, retry: true, blocking: true });
    return false;
  }
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  // La personne s'est déconnectée pendant la lecture de l'onglet : rien à dire sur l'écran de connexion
  if (signedOutNow()) return false;
  // Pages internes, boutique de Chrome, PDF : on ne tente pas la capture (lib/capturable.ts)
  if (!tab?.id || !canCapturePage(tab.url)) {
    problem({ title: strings.errPageTitle, text: strings.errPageText, retry: true, blocking: true });
    return false;
  }
  if (blocked) problem(null);
  return true;
}

// ===== Mise en place : « Réessayer » et « Débloquer » =====
export function initBanner() {
  $('error-retry').addEventListener('click', () => {
    // Bandeau qui ne bloque pas (démarrage refusé par Chrome) : il s'efface, puis la page est revérifiée
    if (!blocked) problem(null);
    void checkPage();
  });
  $('error-unblock').addEventListener('click', () => void send({ type: 'fd:media-unblock' }));
}
