import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Garde de CI (composants.md §20.1) : plus de copie locale d'un motif commun. Échoue si un champ de mot
 * de passe est rendu hors du composant (`PasswordInput`, `enhancePassword`), ou si un anneau de focus
 * bleu (#6cb8e6, #2563eb) revient à la place du jeton de focus.
 */
const ROOT = join(__dirname, '../../..');
const DIRS = [
  'apps/web/src',
  'apps/player/src',
  'apps/extension/entrypoints',
  'apps/extension/lib',
  'packages',
];
const SKIP = /node_modules|\.output|dist|\/e2e\/|\.test\.tsx?$|\.d\.ts$/;
const OWN = /^packages\/ui\/src\/password(Input)?\.ts$/;

function files(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (SKIP.test(p)) continue;
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(tsx?|html|css)$/.test(n)) out.push(p);
  }
  return out;
}
const all = DIRS.flatMap((d) => files(join(ROOT, d))).map((p) => ({
  path: relative(ROOT, p),
  text: readFileSync(p, 'utf8'),
}));

const PASSWORD = [
  /type=["']password["']/,
  /type:\s*["']password["']/,
  /\.type\s*=\s*["']password["']/,
  /["']text["']\s*:\s*["']password["']/,
];

describe('garde : composants partagés (composants.md §20.1)', () => {
  it('aucun champ de mot de passe hors du composant commun', () => {
    const bad = all
      .filter((f) => !OWN.test(f.path) && PASSWORD.some((r) => r.test(f.text)))
      .filter(
        // Popup de l'extension : le champ du HTML est amélioré au chargement par le cœur commun
        (f) =>
          !(
            f.path === 'apps/extension/entrypoints/popup/index.html' &&
            /enhancePassword\(\$<HTMLInputElement>\('password'\)/.test(
              readFileSync(join(ROOT, 'apps/extension/entrypoints/popup/main.ts'), 'utf8'),
            )
          ),
      )
      .map((f) => f.path);
    expect(bad).toEqual([]);
  });
  it('aucun anneau de focus bleu à la place du jeton de focus', () => {
    expect(all.filter((f) => /#6cb8e6|#2563eb/i.test(f.text)).map((f) => f.path)).toEqual([]);
  });
});
