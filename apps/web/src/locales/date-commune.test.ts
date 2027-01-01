import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Une date affichée avec son jour passe par `formatDate` (app) ou `formatDateWith` (packages/core), qui écrivent « 1er janv. ».
 * (« 01/01/2027 », tout en chiffres, n'est pas concerné.) Un appel direct à Intl écrirait « 1 janv. » le premier de chaque mois.
 */
const ROOT = resolve(__dirname, '../../../..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? files(join(dir, f.name))
      : /\.tsx?$/.test(f.name) && !/\.test\./.test(f.name)
        ? [join(dir, f.name)]
        : [],
  );

describe('dates : règle commune du « 1er »', () => {
  it('aucune date avec son jour formatée directement par Intl', () => {
    const bad = ['apps/web/src', 'apps/player/src', 'packages/core/src', 'packages/exports/src']
      .flatMap((d) => files(join(ROOT, d)))
      .filter((f) =>
        /(?:DateTimeFormat|toLocaleDateString|toLocaleString)\([^;]*?(?:\bday:\s*'|dateStyle:\s*'(?!short))/.test(
          // AccessPanel lit les parties d'une date dans un fuseau : rien n'est affiché
          readFileSync(f, 'utf8').replace(/DateTimeFormat\('en-US'/g, ''),
        ),
      )
      .map((f) => f.slice(ROOT.length + 1));
    expect(bad).toEqual([]);
  });

  it('date courte : `formatDate(iso)` décide de l’année ; heure : « 14:32 », jamais « 14 h 32 »', () => {
    const bad = ['apps/web/src', 'apps/player/src']
      .flatMap((d) => files(join(ROOT, d)))
      // Console : l'année toujours écrite, par la seule règle `RECORD` de format.ts
      .filter((f) => !f.endsWith('/lib/format.ts'))
      .filter((f) => /month: 'short'|\}\\u00a0h\\u00a0|\}\$\{(?:NBSP|nb)\}h\$/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length + 1));
    expect(bad).toEqual([]);
  });

  it('Console : l’année toujours écrite (relevés recopiés dans des rapports) ; règle commune ailleurs', () => {
    const dir = join(ROOT, 'apps/web/src/pages/console');
    const bad = files(dir)
      // « Nouveautés » est une page des membres, rangée avec la Console ; l'aperçu d'une annonce (date du jour) la reproduit
      .filter((f) => !f.endsWith('/NewsPage.tsx'))
      .filter((f) => /\bformat(?:Date|DateTime|Short)\((?!new Date\(\))/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(ROOT.length + 1));
    expect(bad).toEqual([]);
  });
});
