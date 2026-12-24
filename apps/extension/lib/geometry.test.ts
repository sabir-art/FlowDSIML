import { describe, expect, it } from 'vitest';
import {
  capturedViewport,
  defaultHotspotTitle,
  elementLabel,
  hotspotRect,
  toRelRect,
  typedShown,
} from './geometry';

const vp = { width: 1000, height: 500 };

describe('geometry', () => {
  it('convertit en coordonnées relatives et borne au cadre', () => {
    expect(toRelRect({ left: 100, top: 50, width: 200, height: 100 }, vp)).toEqual({
      x: 0.1,
      y: 0.1,
      w: 0.2,
      h: 0.2,
    });
    expect(toRelRect({ left: 900, top: 450, width: 400, height: 400 }, vp)).toEqual({
      x: 0.9,
      y: 0.9,
      w: 0.1,
      h: 0.1,
    });
    expect(toRelRect({ left: 2000, top: 0, width: 10, height: 10 }, vp)).toBeNull();
  });
  it('utilise la boîte de l’élément si raisonnable, sinon une zone autour du clic', () => {
    expect(hotspotRect({ x: 150, y: 100 }, { left: 100, top: 80, width: 120, height: 40 }, vp)).toEqual({
      x: 0.1,
      y: 0.16,
      w: 0.12,
      h: 0.08,
    });
    const big = hotspotRect({ x: 500, y: 250 }, { left: 0, top: 0, width: 1000, height: 500 }, vp);
    expect(big.w).toBeCloseTo(0.032);
  });
  it('produit un libellé et un titre', () => {
    expect(elementLabel({ text: '  Créer   un  projet ' })).toBe('Créer un projet');
    expect(elementLabel({ ariaLabel: 'Fermer', text: 'x' })).toBe('Fermer');
    expect(defaultHotspotTitle('Créer')).toBe('Cliquez sur « Créer »');
    expect(defaultHotspotTitle('', 'en')).toBe('Click here');
    // Lot 15 (P4) : sans nom, la phrase dit au moins ce qu'est l'élément
    expect(defaultHotspotTitle('')).toBe('Cliquez ici');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'button')).toBe('Cliquez sur ce bouton');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'link')).toBe('Cliquez sur ce lien');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'field')).toBe('Cliquez dans ce champ');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'icon')).toBe('Cliquez sur cette icône');
    expect(defaultHotspotTitle('Créer', 'fr', undefined, undefined, 'button')).toBe('Cliquez sur « Créer »');
  });
});

describe('fenêtre réellement capturée (recette du petit lot UX)', () => {
  it('une barre ouverte après le clic : la hauteur de l’image fait foi', () => {
    expect(capturedViewport({ width: 1280, height: 800 }, 1, { width: 1280, height: 657 })).toEqual({
      width: 1280,
      height: 657,
    });
    expect(capturedViewport({ width: 1280, height: 800 }, 2, { width: 2560, height: 1314 })).toEqual({
      width: 1280,
      height: 657,
    });
    // La zone du nom, mesurée à 427 px au clic, retombe à 0,65 de l'image, comme sur la capture suivante
    const vp = capturedViewport({ width: 1280, height: 800 }, 1, { width: 1280, height: 657 });
    expect(Math.round((427 / vp.height) * 1000) / 1000).toBe(0.65);
  });
  it('même taille, ou largeur différente (émulation) : la fenêtre du clic est gardée', () => {
    const vp = { width: 1280, height: 800 };
    expect(capturedViewport(vp, 1, { width: 1280, height: 800 })).toBe(vp);
    expect(capturedViewport(vp, 1, { width: 390, height: 844 })).toBe(vp);
  });
});

describe('r080 : étape de saisie', () => {
  it('texte tapé : la table de la recette UX du 16/12, jamais « Cliquez sur » sa valeur', () => {
    expect(defaultHotspotTitle('Rechercher', 'fr', 'song')).toBe('Saisissez « song » dans « Rechercher »');
    expect(defaultHotspotTitle('', 'fr', 'song', 'search')).toBe('Saisissez « song » dans la recherche');
    expect(defaultHotspotTitle('', 'fr', 'song')).toBe('Saisissez « song » dans ce champ');
    expect(defaultHotspotTitle('Mot de passe', 'fr', '', 'password')).toBe(
      'Saisissez votre mot de passe dans « Mot de passe »',
    );
    expect(defaultHotspotTitle('', 'fr', '', 'password')).toBe('Saisissez votre mot de passe');
    expect(defaultHotspotTitle('E-mail', 'fr', '', 'email')).toBe(
      'Saisissez votre adresse e-mail dans « E-mail »',
    );
    expect(defaultHotspotTitle('Tél.', 'fr', '', 'phone')).toBe(
      'Saisissez votre numéro de téléphone dans « Tél. »',
    );
    expect(defaultHotspotTitle('Nom', 'fr', '', 'name')).toBe('Saisissez votre nom dans « Nom »');
    expect(defaultHotspotTitle('Adresse', 'fr', '', 'address')).toBe(
      'Saisissez votre adresse dans « Adresse »',
    );
    expect(defaultHotspotTitle('Né le', 'fr', '', 'birthdate')).toBe(
      'Saisissez votre date de naissance dans « Né le »',
    );
    expect(defaultHotspotTitle('Code', 'fr', '', 'other')).toBe('Saisissez du texte dans « Code »');
    expect(defaultHotspotTitle('Rechercher')).toBe('Cliquez sur « Rechercher »');
  });

  it('valeur montrée : une ligne, 40 caractères, rien pour une donnée sensible ou personnelle', () => {
    expect(typedShown('  song \n', { sensitive: false, personal: false })).toBe('song');
    expect(typedShown('x'.repeat(50), { sensitive: false, personal: false })).toBe(`${'x'.repeat(39)}…`);
    expect(typedShown('secret', { sensitive: true, personal: false })).toBe('');
    expect(typedShown('camille@acme.example', { sensitive: false, personal: true })).toBe('');
  });
});
