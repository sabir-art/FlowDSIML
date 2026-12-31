import { describe, expect, it } from 'vitest';
import fr from './fr.json';

/** « Orbe » est le nom interne du visuel de l'assistant et de la voix off : aucun texte affiché ne l'emploie (revue L5-02). */
const texts = (node: unknown, path = ''): Array<[string, string]> =>
  typeof node === 'string'
    ? [[path, node]]
    : Object.entries((node ?? {}) as Record<string, unknown>).flatMap(([k, v]) =>
        texts(v, path ? `${path}.${k}` : k),
      );

describe('vocabulaire : « orbe »', () => {
  it('absent de tous les textes de l’application', () => {
    expect(texts(fr).filter(([, v]) => /(?<!\p{L})orbes?(?!\p{L})/iu.test(v))).toEqual([]);
  });
});
