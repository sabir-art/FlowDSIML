import { describe, expect, it } from 'vitest';
import { bakeStepMasks, fullPageFrame, maskedUrl } from './publishMasks';

const zone = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }];

describe('images masquées à la publication', () => {
  it('étape masquée : image et page entière sous leur nom à jour, le reste gardé', () => {
    const fullPage = { url: 'assets/s1-p-f.webp', width: 1280, height: 3000, top: 600, viewportHeight: 720 };
    expect(
      bakeStepMasks({
        image: { url: 'assets/s1-a.webp', width: 1280 },
        blurs: zone,
        options: { fullPage, tabs: 1 },
      }),
    ).toEqual({
      image: { url: 'assets/s1-a-m2.webp', width: 1280 },
      blurs: zone,
      options: { fullPage: { ...fullPage, url: 'assets/s1-a-m2p.webp' }, tabs: 1 },
    });
  });

  it('sans masque : inchangée', () => {
    const s = {
      image: { url: 'assets/s1-a.webp' },
      blurs: [],
      options: { fullPage: { url: 'assets/p.webp' } },
    };
    expect(bakeStepMasks(s)).toEqual(s);
  });

  it('Avant / Après : chaque capture suit ses propres masques', () => {
    const s = bakeStepMasks({
      image: { url: 'assets/s1-a.webp' },
      blurs: [],
      beforeAfter: { before: { url: 'assets/s1-b.webp' }, beforeBlurs: zone },
    });
    expect([s.image.url, s.beforeAfter.before.url]).toEqual(['assets/s1-a.webp', 'assets/s1-b-m2.webp']);
    expect(maskedUrl('assets/s1-a-r.webp')).toBe('assets/s1-a-r-m2.webp');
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
  });
});
