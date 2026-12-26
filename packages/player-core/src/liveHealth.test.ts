// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { htmlText, liveErrorPage, liveFailed, liveVerdict, words } from './liveHealth';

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

  it('erreur du site ou autre page autour du menu commun (vrais sites du 25/12) : copie fixe', () => {
    const menu =
      'Accueil Rapports Clients Factures Réglages Aide Équipe Compte Tarifs Contact Conditions Mentions';
    const fixe = `${menu} Visiteurs uniques durée moyenne rebond sources pays navigateurs`;
    // Le menu fait plus de la moitié des mots : l'ancien seuil laissait passer l'erreur
    expect(liveFailed({ away: false, text: `${menu} Oops! Something went wrong` }, fixe)).toBe(true);
    expect(liveFailed({ away: false, text: fixe.replace('navigateurs', '') }, fixe)).toBe(false);
  });

  it('copie fixe trop pauvre pour juger : la page vivante reste', () => {
    expect(liveFailed({ away: false, text: '' }, 'Accueil')).toBe(false);
  });

  it('copie fixe pauvre, page d’erreur de l’application : copie fixe', () => {
    for (const text of [
      " 500 Oops! Something went wrong :') We apologize for the inconvenience.",
      '404 Page Not Found',
      'Unexpected Application Error!',
      'Une erreur s’est produite. Réessayer',
    ])
      expect(liveFailed({ away: false, text }, 'Ventes 2026')).toBe(true);
    // Une page qui parle d'erreurs, ou capturée sur son erreur, reste vivante
    expect(liveFailed({ away: false, text: 'Ventes 2026 500 commandes' }, 'Ventes 2026')).toBe(false);
    expect(liveErrorPage('404 Page introuvable', '404 Page introuvable')).toBe(false);
    const long = Array.from({ length: 80 }, (_, i) => `mot${i}`).join(' ');
    expect(liveErrorPage(`${long} something went wrong`, 'Ventes')).toBe(false);
  });
});

describe('liveVerdict (recette UX r076, P2)', () => {
  const fixed = 'Orbit Clés API Créer une clé Clé de production Clé de test Révoquer Dernière utilisation';
  it('la page vivante prend la place dès qu’elle montre l’écran', () => {
    expect(liveVerdict({ away: false, text: fixed, last: false }, fixed)).toBe('live');
  });
  it('page de connexion : on attend, puis la copie fixe à la dernière mesure', () => {
    expect(liveVerdict({ away: true, text: 'Welcome back', last: false }, fixed)).toBe('wait');
    expect(liveVerdict({ away: true, text: 'Welcome back', last: true }, fixed)).toBe('fixed');
  });
  it('copie fixe trop pauvre : la page vivante passe, sauf départ de son adresse sans action', () => {
    expect(liveVerdict({ away: false, text: '', last: false }, 'Accueil')).toBe('live');
    expect(liveVerdict({ away: true, text: '', last: false }, 'Accueil')).toBe('wait');
    expect(liveVerdict({ away: true, text: '', last: true }, 'Accueil')).toBe('fixed');
  });
});

describe('lecture de la copie fixe', () => {
  it('HTML compact : un mot par bloc, comme la page vivante (sinon elle restait figée à tort)', () => {
    const cellules = [
      'Jean',
      'Paul',
      'Lyon',
      'Nantes',
      'Actif',
      'Devis',
      'Facture',
      'Client',
      'Projet',
      'Agence',
    ];
    const fixe = `<table><tr>${cellules.map((c) => `<td>${c}</td>`).join('')}</tr></table>`;
    expect(words(htmlText(fixe)).size).toBe(10);
    expect(liveFailed({ away: false, text: cellules.join(' ') }, htmlText(fixe))).toBe(false);
  });

  it('écran vide : jamais montré, même si le texte est dans la page ou si la copie a peu de mots', () => {
    const texte =
      'Tableau de bord des ventes revenu mensuel abonnements actifs commandes clients marge objectif';
    expect(liveVerdict({ away: false, text: texte, blank: true }, texte)).toBe('wait');
    expect(liveVerdict({ away: false, text: texte, blank: true, last: true }, texte)).toBe('fixed');
    expect(liveVerdict({ away: false, text: '', blank: true, last: true }, 'Ventes')).toBe('fixed');
    expect(liveVerdict({ away: false, text: texte }, texte)).toBe('live');
  });
});
