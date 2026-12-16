import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Anglais britannique (décision du chef, aligné sur en.json et l'aide EN) : aucune forme américaine dans les
 * textes affichés de en.json ni dans les articles d'aide apps/web/src/aide/en. Interdits : -ize / -ization
 * (organise, personalise…), color, center, catalog, organization. Les clés et les variables {{…}} ne sont pas
 * des textes affichés : elles ne sont pas contrôlées.
 */
const FORBIDDEN =
  /\b(?:\w+(?:ize|izes|ized|izing|izer|izers|ization|izations)|\w*colors?\w*|\w*centers?|catalogs?|\w*organizations?)\b/giu;

/**
 * D22 (16/12) : l'anglais de l'app est mis de côté, figé hors de l'app (archive/locales/en.json). Il reste contrôlé
 * ici pour être propre si on le reprend un jour.
 */
const en = JSON.parse(readFileSync(resolve(__dirname, '../../../../archive/locales/en.json'), 'utf8')) as {
  errors: { listLocale: string };
};

/** Mots en -ize qui sont aussi britanniques (size, prize…), et non des formes américaines. */
const SAME_IN_BRITISH = new Set([
  'size',
  'sizes',
  'sized',
  'sizing',
  'resize',
  'resized',
  'resizing',
  'seize',
  'prize',
]);

/**
 * Exceptions explicites : nom propre ou texte non affiché. Clé de en.json (ou fichier d'aide) → mots tolérés.
 */
const EXCEPTIONS: Record<string, string[]> = {
  // Nom d'un produit tiers (Atlassian « Confluence Data Center »)
  'snippets.limit_confluence': ['Center'],
};

/** Formes américaines d'un texte, hors variables {{…}}, code `…` et adresses. */
function american(text: string, allowed: string[] = []): string[] {
  const visible = text.replace(/\{\{[^}]*\}\}|`[^`]*`|https?:\/\/\S+/g, ' ');
  return [...visible.matchAll(FORBIDDEN)]
    .map((m) => m[0])
    .filter((w) => !SAME_IN_BRITISH.has(w.toLowerCase()) && !allowed.includes(w));
}

const strings = (node: unknown, path = ''): Array<[string, string]> =>
  typeof node === 'string'
    ? [[path, node]]
    : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k))
      : [];

describe('anglais britannique', () => {
  it('en.json : aucune forme américaine dans les textes affichés', () => {
    const bad = strings(en)
      .map(([k, v]) => [k, american(v, EXCEPTIONS[k])] as const)
      .filter(([, w]) => w.length)
      .map(([k, w]) => `${k} : ${w.join(', ')}`);
    expect(bad).toEqual([]);
  });

  it('articles d’aide EN : aucune forme américaine', () => {
    const dir = resolve(__dirname, '../aide/en');
    const bad = readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .flatMap((f) => {
        const w = american(readFileSync(join(dir, f), 'utf8'), EXCEPTIONS[`aide/en/${f}`]);
        return w.length ? [`${f} : ${w.join(', ')}`] : [];
      });
    expect(bad).toEqual([]);
  });

  it('le contrôle repère bien les formes américaines', () => {
    expect(american('Training center, brand colors, a catalog, our organization')).toEqual([
      'center',
      'colors',
      'catalog',
      'organization',
    ]);
    expect(american('Personalize and organized; sanitization')).toEqual([
      'Personalize',
      'organized',
      'sanitization',
    ]);
    expect(american('Size, resize, centre, colour, catalogue, organisation, {{color}}')).toEqual([]);
  });
});

// Recette UX de l'export MP4 : listes « 2, 3 and 5 », sans virgule avant « and » (anglais britannique)
describe('listes en anglais britannique', () => {
  it('errors.listLocale vaut en-GB : pas de virgule avant « and »', () => {
    expect(en.errors.listLocale).toBe('en-GB');
    const list = new Intl.ListFormat(en.errors.listLocale, { type: 'conjunction' });
    expect(list.format(['2', '3', '5'])).toBe('2, 3 and 5');
    expect(list.format(['2', '3'])).toBe('2 and 3');
  });
});
