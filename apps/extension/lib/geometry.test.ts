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
    expect(defaultHotspotTitle('Créer')).toBe('Cliquez sur «\u00a0Créer\u00a0»');
    expect(defaultHotspotTitle('', 'en')).toBe('Click here');
    // Lot 15 (P4) : sans nom, la phrase dit au moins ce qu'est l'élément
    expect(defaultHotspotTitle('')).toBe('Cliquez ici');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'button')).toBe('Cliquez sur ce bouton');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'link')).toBe('Cliquez sur ce lien');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'field')).toBe('Cliquez dans ce champ');
    expect(defaultHotspotTitle('', 'fr', undefined, undefined, 'icon')).toBe('Cliquez sur cette icône');
    expect(defaultHotspotTitle('Créer', 'fr', undefined, undefined, 'button')).toBe(
      'Cliquez sur «\u00a0Créer\u00a0»',
    );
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
    expect(Math.round((427 / vp!.height) * 1000) / 1000).toBe(0.65);
  });
  it('0.4.32 : échelle lue sur l’image, zoom réduit compris', () => {
    // Zoom à 80 % (densité 0,8), puis fenêtre réduite de 140 px d'écran
    expect(capturedViewport({ width: 1600, height: 891 }, 0.8, { width: 1280, height: 573 })).toEqual({
      width: 1600,
      height: 716,
    });
    // Densité annoncée par la page différente de celle de l'image
    expect(capturedViewport({ width: 1280, height: 720 }, 2, { width: 1280, height: 577 })).toEqual({
      width: 1280,
      height: 577,
    });
    expect(capturedViewport({ width: 1282, height: 715 }, 1.25, { width: 1603, height: 894 })).toEqual({
      width: 1282,
      height: 715,
    });
  });
  it('mêmes proportions : la fenêtre du clic est gardée ; taille inexpliquée : pas d’image', () => {
    const vp = { width: 1280, height: 800 };
    expect(capturedViewport(vp, 1, { width: 1280, height: 800 })).toBe(vp);
    // Téléphone simulé, page sans largeur mobile : même contenu, à une autre échelle
    const tel = { width: 980, height: 2121 };
    expect(capturedViewport(tel, 2, { width: 780, height: 1688 })).toBe(tel);
    // 0.4.32 : avant, la fenêtre du clic était gardée
    expect(capturedViewport(vp, 1, { width: 390, height: 844 })).toBeNull();
  });
});

describe('r080 : étape de saisie', () => {
  it('texte tapé : la table de la recette UX du 16/12, jamais « Cliquez sur » sa valeur', () => {
    expect(defaultHotspotTitle('Rechercher', 'fr', 'song')).toBe(
      'Saisissez «\u00a0song\u00a0» dans «\u00a0Rechercher\u00a0»',
    );
    expect(defaultHotspotTitle('', 'fr', 'song', 'search')).toBe(
      'Saisissez «\u00a0song\u00a0» dans la recherche',
    );
    expect(defaultHotspotTitle('', 'fr', 'song')).toBe('Saisissez «\u00a0song\u00a0» dans ce champ');
    expect(defaultHotspotTitle('Mot de passe', 'fr', '', 'password')).toBe(
      'Saisissez votre mot de passe dans «\u00a0Mot de passe\u00a0»',
    );
    expect(defaultHotspotTitle('', 'fr', '', 'password')).toBe('Saisissez votre mot de passe');
    expect(defaultHotspotTitle('E-mail', 'fr', '', 'email')).toBe(
      'Saisissez votre adresse e-mail dans «\u00a0E-mail\u00a0»',
    );
    expect(defaultHotspotTitle('Tél.', 'fr', '', 'phone')).toBe(
      'Saisissez votre numéro de téléphone dans «\u00a0Tél.\u00a0»',
    );
    expect(defaultHotspotTitle('Nom', 'fr', '', 'name')).toBe('Saisissez votre nom dans «\u00a0Nom\u00a0»');
    expect(defaultHotspotTitle('Adresse', 'fr', '', 'address')).toBe(
      'Saisissez votre adresse dans «\u00a0Adresse\u00a0»',
    );
    expect(defaultHotspotTitle('Né le', 'fr', '', 'birthdate')).toBe(
      'Saisissez votre date de naissance dans «\u00a0Né le\u00a0»',
    );
    expect(defaultHotspotTitle('Code', 'fr', '', 'other')).toBe('Saisissez du texte dans «\u00a0Code\u00a0»');
    expect(defaultHotspotTitle('Rechercher')).toBe('Cliquez sur «\u00a0Rechercher\u00a0»');
  });

  it('valeur montrée : une ligne, 40 caractères, rien pour une donnée sensible ou personnelle', () => {
    expect(typedShown('  song \n', { sensitive: false, personal: false })).toBe('song');
    expect(typedShown('x'.repeat(50), { sensitive: false, personal: false })).toBe(`${'x'.repeat(39)}…`);
    expect(typedShown('secret', { sensitive: true, personal: false })).toBe('');
    expect(typedShown('camille@acme.example', { sensitive: false, personal: true })).toBe('');
  });
});
