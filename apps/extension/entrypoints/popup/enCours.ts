import { $, send, show } from './base';
import { render } from './accueil';

/** Capture en cours, vue du popup : Pause / Reprendre, Annuler la capture (avec confirmation), Terminer. */

/**
 * Revue du 31/12 (X1-05) : tant qu'une question est ouverte (« Annuler la capture ? », « Se déconnecter ? »),
 * « Pause » et « Terminer » sont masqués : une seule rangée d'actions répond.
 */
export function asking(id: 'cancel-ask' | 'logout-ask', open: boolean) {
  show(id, open);
  const any = !$('cancel-ask').hidden || !$('logout-ask').hidden;
  $('pause').hidden = any;
  $('stop').hidden = any;
  // Retour de l'UX : le pied disparaît en entier, trait compris (vide, il laissait une ligne sans rien dessous)
  $('foot-recording').hidden = any;
}

export function initRecording() {
  $('pause').addEventListener('click', async () => {
    await send({ type: 'fd:pause' });
    await render();
  });

  // Annuler la capture : confirmation dans le popup (pas de fenêtre du navigateur)
  $('cancel').addEventListener('click', () => {
    asking('cancel-ask', true);
    $('cancel-no').focus();
  });
  $('cancel-no').addEventListener('click', () => {
    asking('cancel-ask', false);
    $('cancel').focus();
  });
  $('cancel-yes').addEventListener('click', async () => {
    asking('cancel-ask', false);
    await send({ type: 'fd:cancel' });
    await render();
  });

  $('stop').addEventListener('click', async () => {
    await send({ type: 'fd:stop' });
    window.close();
  });
}
