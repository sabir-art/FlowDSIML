import { describe, expect, it } from 'vitest';
import { bakeStepCrop, croppedUrl, stepCut } from './publishCrop';

const step = (
  options: Record<string, unknown> | null,
  image = { url: 'assets/s1-a.webp', width: 1100, height: 750 },
) => ({
  id: 's1',
  image,
  options,
});

describe('recadrage réel à la publication (dette 1)', () => {
  it('nomme la copie découpée à part', () => {
    expect(croppedUrl('assets/s1-a.webp')).toBe('assets/s1-a-r.webp');
  });

  it('étape recadrée : copie découpée à la taille du cadre, sans recadrage ni page entière', () => {
    const s = step({
      crop: { x: 0.5, y: 0.2, w: 0.5, h: 0.4 },
      fullPage: { url: 'assets/p.webp' },
      images: [],
    });
    expect(bakeStepCrop(s)).toEqual({
      id: 's1',
      image: { url: 'assets/s1-a-r.webp', width: 550, height: 300 },
      options: { images: [] },
    });
  });

  it('cadre qui dépasse l’image : borné comme dans le lecteur (et comme la base)', () => {
    const s = step(
      { crop: { x: 0.75, y: 0, w: 0.5, h: 1 } },
      { url: 'assets/s2-a.webp', width: 1000, height: 500 },
    );
    expect(bakeStepCrop(s).image).toEqual({ url: 'assets/s2-a-r.webp', width: 250, height: 500 });
  });

  it('sans recadrage, recadrage plein ou invalide : étape inchangée', () => {
    for (const o of [
      null,
      {},
      { crop: { x: 0, y: 0, w: 1, h: 1 } },
      { crop: { x: 0, y: 0, w: 0.01, h: 1 } },
      { crop: 'x' },
    ]) {
      const s = step(o);
      expect(stepCut(s)).toBeNull();
      expect(bakeStepCrop(s)).toBe(s);
    }
  });

  it('étape sans image : rien à découper', () => {
    expect(stepCut({ image: null, options: { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } } })).toBeNull();
  });

  it('rejouer ne recadre pas deux fois', () => {
    const once = bakeStepCrop(step({ crop: { x: 0.5, y: 0, w: 0.5, h: 1 } }));
    expect(bakeStepCrop(once)).toBe(once);
  });
});
