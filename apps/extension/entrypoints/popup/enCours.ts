import { $, send, show } from './base';
import { render } from './accueil';

/** Capture en cours, vue du popup : Pause / Reprendre, Annuler la capture (avec confirmation), Terminer. */

export function initRecording() {
  $('pause').addEventListener('click', async () => {
    await send({ type: 'fd:pause' });
    await render();
  });

  // Annuler la capture : confirmation dans le popup (pas de fenêtre du navigateur)
  $('cancel').addEventListener('click', () => {
    show('cancel-ask', true);
    $('cancel-no').focus();
  });
  $('cancel-no').addEventListener('click', () => {
    show('cancel-ask', false);
    $('cancel').focus();
  });
  $('cancel-yes').addEventListener('click', async () => {
    show('cancel-ask', false);
    await send({ type: 'fd:cancel' });
    await render();
  });

  $('stop').addEventListener('click', async () => {
    await send({ type: 'fd:stop' });
    window.close();
  });
}
