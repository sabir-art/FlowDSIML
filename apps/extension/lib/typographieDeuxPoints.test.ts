import { describe, expect, it } from 'vitest';
import { fr } from './frStrings';
import { vs } from './verifyStrings';
import { vr } from './videoReviewStrings';
import { rs } from './reviewStrings';

/**
 * microcopy.md (règle typographique unifiée du 02/12) : espace insécable U+00A0 avant « : » dans tous les textes
 * français de l'extension (popup et barres, vérification HTML, revue vidéo, vérification des captures), jamais une
 * espace ordinaire.
 */
const strings = (node: unknown, path = ''): Array<[string, string]> =>
  typeof node === 'string'
    ? [[path, node]]
    : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k))
      : [];

describe('textes français de l’extension : espace insécable avant « : »', () => {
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
          .filter(([, v]) => / :/.test(v))
          .map(([k]) => k),
      ).toEqual([]);
    });
});
