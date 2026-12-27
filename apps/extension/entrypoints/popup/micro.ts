import { browser } from 'wxt/browser';
import { strings } from '@/lib/i18n';
import { $, show } from './base';
import { mic } from './reglagesCapture';

/**
 * 0.4.25 (spec extension-0425-nouvel-utilisateur, P1-1) : le micro est allumé par défaut en vidéo. Le popup dit,
 * au-dessus de « Démarrer l'enregistrement », ce que Chrome va faire :
 *  - Chrome n'a jamais répondu : il va demander l'accès au micro ;
 *  - Chrome bloque le micro pour l'extension : la vidéo sera sans voix, avec « Autoriser le micro » (réglages du
 *    micro de Chrome pour TutoClick). Le réglage « Micro » reste tel que la personne l'a choisi.
 * Micro coupé par la personne, ou accès déjà donné : aucune ligne.
 */

// ===== État de l'accès au micro pour l'extension =====
type MicAccess = 'prompt' | 'granted' | 'denied';
let access: MicAccess = 'granted';
/** Chrome bloque le micro : la vidéo part sans voix, sans page d'autorisation. */
export const micBlocked = () => access === 'denied';

// ===== Ligne au-dessus du bouton de la vue Vidéo =====
let videoView = false;
export function paintMicLine(video = videoView) {
  videoView = video;
  const state = video && mic.checked ? access : 'granted';
  show('mv-mic', state !== 'granted');
  show('mv-mic-ask', state === 'prompt');
  show('mv-mic-no', state === 'denied');
  $('mv-mic-t').textContent = state === 'denied' ? strings.micLineBlocked : strings.micLineAsk;
  show('mv-mic-allow', state === 'denied');
}

// ===== Mise en place : lecture de l'état, suivi de ses changements, lien vers les réglages de Chrome =====
export function initMic() {
  $('mv-mic-allow').textContent = strings.micLineAllow;
  $('mv-mic-allow').addEventListener(
    'click',
    () =>
      void browser.tabs.create({
        url: `chrome://settings/content/siteDetails?site=${encodeURIComponent(location.origin)}`,
      }),
  );
  void navigator.permissions
    .query({ name: 'microphone' as PermissionName })
    .then((p) => {
      const read = () => {
        access = p.state;
        paintMicLine();
      };
      p.addEventListener('change', read);
      read();
    })
    .catch(() => undefined);
}
