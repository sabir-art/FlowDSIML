// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { htmlText, liveFailed, words } from './liveHealth';

const FIXED =
  '<html><body><h1>Orbit</h1><p>Clés API, serveurs MCP, journaux des appels, quotas de la semaine et équipe du projet.</p><script>var cache = "ignoré";</script></body></html>';

describe('r076 : la page vivante a-t-elle rendu l’écran capturé ?', () => {
  it('mots : 3 lettres au moins, minuscules, sans accents', () => {
    expect([...words('Clés API, à la MCP')]).toEqual(['cles', 'api', 'mcp']);
  });

  it('texte de la copie fixe, sans les scripts', () => {
    expect(htmlText(FIXED)).toContain('Orbit');
    expect(htmlText(FIXED)).not.toContain('ignoré');
  });

  it('redirection sans action du visiteur : les mots décident (de /app à /app/home, rien de perdu)', () => {
    expect(liveFailed({ away: true, text: htmlText(FIXED) }, htmlText(FIXED))).toBe(false);
    expect(liveFailed({ away: true, text: 'Welcome back' }, htmlText(FIXED))).toBe(true);
    expect(liveFailed({ away: true, text: '' }, 'Accueil')).toBe(true);
  });

  it('page blanche ou page de connexion à la même adresse : copie fixe', () => {
    expect(liveFailed({ away: false, text: '' }, htmlText(FIXED))).toBe(true);
    expect(liveFailed({ away: false, text: 'Welcome back Sign in with Google' }, htmlText(FIXED))).toBe(true);
  });

  it('écran rendu (même avec des mots en plus) : la page vivante reste', () => {
    const live = `${htmlText(FIXED)} Notifications Aide Compte`;
    expect(liveFailed({ away: false, text: live }, htmlText(FIXED))).toBe(false);
  });

  it('copie fixe trop pauvre pour juger : la page vivante reste', () => {
    expect(liveFailed({ away: false, text: '' }, 'Accueil')).toBe(false);
  });
});
