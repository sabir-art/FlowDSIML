import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * D22 (16/12) : les textes anglais de l'app sont mis de côté, figés hors de l'app (archive/locales/en.json, voir son
 * README). Cette garde empêche leur retour : pas de en.json dans les locales de l'app, aucun fichier de l'app qui
 * en importe un. Pour reprendre l'anglais : archive/locales/README.md.
 */
const SRC = resolve(__dirname, '..');
const MSG = "D22 : l'anglais de l'app est mis de côté dans archive/locales";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|js|mjs|cjs)$/.test(f) ? [p] : [];
  });
}

describe('textes anglais de l’app mis de côté (D22)', () => {
  it('aucun en.json dans les locales de l’app', () => {
    expect(existsSync(join(SRC, 'locales/en.json')), MSG).toBe(false);
  });
  it('aucun fichier de l’app n’importe un en.json, hors ce contrôle de l’anglais archivé', () => {
    const ALLOWED = new Set(['locales/anglaisBritannique.test.ts', 'locales/archiveAnglais.test.ts']);
    const bad = files(SRC)
      .map((f) => relative(SRC, f))
      // import statique ou dynamique, require (un commentaire qui cite le fichier ne compte pas)
      .filter(
        (f) =>
          !ALLOWED.has(f) &&
          /(\bimport\b[^;\n]*|\brequire\s*\()\s*['"][^'"]*\ben\.json['"]/.test(
            readFileSync(join(SRC, f), 'utf8'),
          ),
      );
    expect(bad, MSG).toEqual([]);
  });
});
