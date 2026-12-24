import { describe, expect, it } from 'vitest';
import { fr } from './frStrings';
import { vs } from './verifyStrings';
import { vr } from './videoReviewStrings';
import { rs } from './reviewStrings';
import { defaultHotspotTitle } from './geometry';

/**
 * microcopy.md : guillemets « … » avec espaces insécables (U+00A0) à l'intérieur, dans tous les textes français
 * de l'extension. Avec une espace ordinaire, le guillemet fermant passait seul à la ligne dans une carte étroite
 * (recette UX du lot 15, 24/12).
 */
const strings = (node: unknown, path = ''): Array<[string, string]> =>
  typeof node === 'string'
    ? [[path, node]]
    : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k))
      : [];
/** Espace ordinaire après « ou avant ». */
const LOOSE = /« | »/;

describe('textes français de l’extension : espaces insécables dans les guillemets', () => {
  const dicts: Array<[string, unknown]> = [
    ['frStrings', fr],
    ['verifyStrings', vs],
    ['videoReviewStrings', vr],
    ['reviewStrings', rs],
  ];
  for (const [name, dict] of dicts)
    it(name, () => {
      expect(
        strings(dict)
          .filter(([, v]) => LOOSE.test(v))
          .map(([k]) => k),
      ).toEqual([]);
    });
  it('phrases des bulles (« Cliquez sur « … » », « Saisissez « … » dans « … » »)', () => {
    const phrases = [
      defaultHotspotTitle('Ajouter'),
      defaultHotspotTitle('Recherche', 'fr', 'affiche'),
      defaultHotspotTitle('', 'fr', 'affiche'),
      defaultHotspotTitle('Mot de passe', 'fr', '', 'password'),
    ];
    expect(phrases.filter((p) => LOOSE.test(p))).toEqual([]);
    expect(phrases[0]).toBe('Cliquez sur «\u00a0Ajouter\u00a0»');
  });
});
