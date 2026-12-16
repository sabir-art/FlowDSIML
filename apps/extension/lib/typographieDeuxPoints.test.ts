import { describe, expect, it } from 'vitest';
import { fr } from './frStrings';

/**
 * microcopy.md (règle typographique unifiée du 02/12) : espace insécable U+00A0 avant « : » dans les textes
 * français de l'extension (frStrings.ts), jamais une espace ordinaire. Les textes de la vérification HTML et de la
 * revue vidéo ont encore des espaces ordinaires : signalé au chef (lot à part).
 */
const strings = (node: unknown, path = ''): Array<[string, string]> =>
  typeof node === 'string'
    ? [[path, node]]
    : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k))
      : [];

describe('textes français de l’extension : espace insécable avant « : »', () => {
  it('frStrings', () => {
    expect(
      strings(fr)
        .filter(([, v]) => / :/.test(v))
        .map(([k]) => k),
    ).toEqual([]);
  });
});
