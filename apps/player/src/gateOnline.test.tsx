import { describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { SysScreen } from './Gate';

/**
 * Rouge CI du 10/12 (player-robustesse, « événement online ») : l'écran « Connexion impossible » doit écouter le
 * retour du réseau dès son premier affichage. Un événement `online` émis juste après le rendu, avant que le
 * navigateur ait peint, doit relancer l'ouverture (sinon la démo reste bloquée sur l'écran d'erreur).
 */
describe('écran « Connexion impossible » : retour du réseau', () => {
  it('un événement online juste après le premier rendu relance l’ouverture', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const onRetry = vi.fn();
    render(h(SysScreen, { kind: 'network', locale: 'fr', onRetry }), root);
    // Aussitôt après le rendu, sans laisser passer de frame
    window.dispatchEvent(new Event('online'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    render(null, root);
    root.remove();
    // Preact planifie ses effets après la peinture (requestAnimationFrame, et un délai de secours de 100 ms qui
    // appelle cancelAnimationFrame) : on laisse ce délai passer avant la fin du test, sinon il tombe après le
    // démontage de l'environnement (« cancelAnimationFrame is not defined », CI de 69c30c7b)
    await new Promise((r) => setTimeout(r, 150));
  });
});
