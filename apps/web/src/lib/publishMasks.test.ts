import { describe, expect, it } from 'vitest';
import {
  bakeStepMasks,
  fullPageFrame,
  maskedPageUrl,
  pageMasks,
  maskedUrl,
  olderMasked,
  bakeStepPlain,
  plainLogo,
  plainUrl,
} from './publishMasks';

const animation = { type: 'scroll' };
const zone = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }];

describe('images masquées à la publication', () => {
  it('étape masquée : image et page entière sous leur nom à jour, le reste gardé', () => {
    const fullPage = { url: 'assets/s1-p-f.webp', width: 1280, height: 3000, top: 600, viewportHeight: 720 };
    expect(
      bakeStepMasks({
        image: { url: 'assets/s1-a.webp', width: 1280 },
        blurs: zone,
        options: { fullPage, animation },
      }),
    ).toEqual({
      image: { url: 'assets/s1-a-m3.webp', width: 1280 },
      blurs: zone,
      options: { fullPage: { ...fullPage, url: 'assets/s1-a-m3p.webp' }, animation },
    });
  });

  it('sans masque : inchangée', () => {
    const s = {
      image: { url: 'assets/s1-a.webp' },
      blurs: [],
      options: { animation, fullPage: { url: 'assets/p.webp' } },
    };
    expect(bakeStepMasks(s)).toEqual(s);
  });

  it('étape sans défilement : la page entière ne part pas, masquée ou non', () => {
    for (const blurs of [[], zone]) {
      const s = {
        image: { url: 'assets/s1-a.webp' },
        blurs,
        options: { tabs: 1, fullPage: { url: 'assets/p.webp' } },
      };
      expect(bakeStepMasks(s).options).toEqual({ tabs: 1 });
    }
  });

  it('Avant / Après : chaque capture suit ses propres masques', () => {
    const s = bakeStepMasks({
      image: { url: 'assets/s1-a.webp' },
      blurs: [],
      beforeAfter: { before: { url: 'assets/s1-b.webp' }, beforeBlurs: zone },
    });
    expect([s.image.url, s.beforeAfter.before.url]).toEqual(['assets/s1-a.webp', 'assets/s1-b-m3.webp']);
    expect(maskedUrl('assets/s1-a-r.webp')).toBe('assets/s1-a-r-m3.webp');
  });

  it('page entière : la partie montrée par l’étape', () => {
    expect(fullPageFrame({ height: 3000, top: 600, viewportHeight: 750 })).toEqual({
      x: 0,
      y: 0.2,
      w: 1,
      h: 0.25,
    });
    expect(fullPageFrame({ height: 3000, top: 600 })).toBeNull();
    expect(fullPageFrame(null)).toBeNull();
    // Étape recadrée : les masques sont relatifs au cadre gardé
    expect(
      fullPageFrame({ height: 3000, top: 600, viewportHeight: 750 }, { x: 0.5, y: 0.2, w: 0.5, h: 0.4 }),
    ).toEqual({ x: 0.5, y: 0.25, w: 0.5, h: 0.1 });
  });

  it('page entière : masques de l’étape à leur place, puis ceux de la page', () => {
    const own = { x: 0.5, y: 0.5, w: 0.5, h: 0.4, style: 'solid' };
    const added = { x: 0, y: 0.9, w: 1, h: 0.05 };
    const fp = { height: 3000, top: 600, viewportHeight: 750, masks: [added] };
    expect(pageMasks([own], fp)).toEqual([{ x: 0.5, y: 0.325, w: 0.5, h: 0.1, style: 'solid' }, added]);
    expect(pageMasks([], fp)).toEqual([added]);
    expect(pageMasks([], { ...fp, masks: undefined })).toEqual([]);
    // Place de l'écran capturé inconnue : la page ne peut pas être masquée comme il faut
    expect(pageMasks([own], { height: 3000 })).toBeNull();
  });

  it('page entière avec ses propres zones : son nom les suit, leur place n’est pas publiée', () => {
    const fullPage = { url: 'assets/s1-p-f.webp', height: 3000, masks: zone as never };
    for (const blurs of [[], zone]) {
      const s = { image: { url: 'assets/s1-a.webp' }, blurs, options: { animation, fullPage } };
      expect(maskedPageUrl(s)).toBe('assets/s1-p-f-m3p.webp');
      expect(bakeStepMasks(s).options).toEqual({
        animation,
        fullPage: { url: 'assets/s1-p-f-m3p.webp', height: 3000 },
      });
    }
  });

  it('nom de la version précédente du rendu', () => {
    expect(olderMasked('d/assets/s1-a-r-m3.webp')).toBe('d/assets/s1-a-r-m2.webp');
    expect(olderMasked('d/assets/s1-a-m3p.webp')).toBe('d/assets/s1-a-m2p.webp');
    expect(olderMasked('d/assets/s1-a.webp')).toBeNull();
  });

  it('logo de l’espace : nom de sa copie réduite', () => {
    const base = 'https://x.example/storage/v1/object/public';
    expect(plainLogo('d1', `${base}/branding/ws/logo-1.jpg`)).toEqual({
      name: 'd1/assets/logo-logo-1-c1.webp',
      url: `${base}/published/d1/assets/logo-logo-1-c1.webp`,
    });
    for (const u of [
      `${base}/branding/ws/logo.svg`,
      'https://cdn.example/logo.png',
      `${base}/published/d1/a.png`,
    ])
      expect(plainLogo('d1', u)).toBeNull();
  });

  it('images réduites à leurs pixels : le nom à jour, pour celles qui ont été refaites seulement', () => {
    const s = bakeStepPlain(
      {
        image: { url: 'assets/s1-a.webp', width: 10 },
        beforeAfter: { before: { url: 'assets/s1-b.webp' }, beforeBlurs: [] },
      },
      new Set(['assets/s1-a.webp']),
    );
    expect(s.image).toEqual({ url: 'assets/s1-a-c1.webp', width: 10 });
    expect(s.beforeAfter.before.url).toBe('assets/s1-b.webp');
    expect(bakeStepPlain({ image: null }, new Set(['assets/s1-a.webp']))).toEqual({ image: null });
    expect(plainUrl('assets/s1-b.webp')).toBe('assets/s1-b-c1.webp');
  });
});
