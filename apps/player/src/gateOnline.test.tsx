import { describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { SysScreen } from './Gate';

/**
 * Rouge CI du 10/12 (player-robustesse, « événement online ») : l'écran « Connexion impossible » doit écouter le
 * retour du réseau dès son premier affichage. Un événement `online` émis juste après le rendu, avant que le
 * navigateur ait peint, doit relancer l'ouverture (sinon la démo reste bloquée sur l'écran d'erreur).
 */
describe('écran « Connexion impossible » : retour du réseau', () => {
  it('un événement online juste après le premier rendu relance l’ouverture', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const onRetry = vi.fn();
    render(h(SysScreen, { kind: 'network', locale: 'fr', onRetry }), root);
    // Aussitôt après le rendu, sans laisser passer de frame
    window.dispatchEvent(new Event('online'));
    expect(onRetry).toHaveBeenCalledTimes(1);
    render(null, root);
    root.remove();
  });
});
