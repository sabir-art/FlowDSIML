#!/usr/bin/env node
/**
 * Garde de parité des règles copiées (audit 2.4). Les fonctions Edge (Deno) n'importent pas les paquets du
 * monorepo : des règles de sécurité y sont recopiées à la main. Ce script échoue si une copie s'écarte de
 * son original :
 *   - détecteur de données personnelles : packages/core/src/pii.ts → supabase/functions/ai/lib.ts ;
 *   - vidéos et cartes gardées : packages/core/src/embedFrame.ts → supabase/functions/html-ingest/embedFrame.ts (en entier) ;
 *   - nettoyage des SVG : packages/core/src/svgSanitize.ts → supabase/functions/media/svgSanitize.ts (en entier) ;
 *   - règles de nettoyage du HTML : packages/core/src/htmlSanitize.ts → supabase/functions/html-ingest/security.ts.
 * Il compare les motifs et les listes, constante par constante, pas le code autour. Les écarts voulus sont
 * écrits plus bas (la copie de l'IA masque toutes les dates et tous les « Prénom NOM », sans les exceptions
 * du cœur : elle protège ce qui part chez un fournisseur, elle peut masquer plus, jamais moins).
 * Usage : node scripts/check-parite-regles.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Texte de l'initialisation de « const NOM = … ; » (jusqu'au point-virgule de fin de ligne). */
export function initializer(src, name) {
  const m = new RegExp(String.raw`^(?:export\s+)?const\s+${name}\b[^=\n]*=`, 'm').exec(src);
  if (!m) return null;
  const from = m.index + m[0].length;
  const end = src.slice(from).search(/;[ \t]*(\r?\n|$)/);
  return end < 0 ? null : src.slice(from, from + end).trim();
}

/** Motif d'une expression régulière littérale : « source/drapeaux », sans tenir compte des retours à la ligne. */
export function regexOf(init) {
  const m = /^\/([\s\S]+)\/([a-z]*)$/.exec(init.replace(/\s*\n\s*/g, ''));
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Mots d'une liste, quelle que soit sa forme ('a,b', ['a', 'b'], new Set(['a', 'b'])), triés. */
export function wordsOf(init) {
  const words = [...init.matchAll(/'([^']*)'/g)].flatMap((m) => m[1].split(',')).map((w) => w.trim());
  return [...new Set(words.filter(Boolean))].sort();
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Compare une paire de fichiers. `rules` : [{ name, as?, kind: 'regex' | 'words', drop? }], où `as` est le nom
 * de la constante dans la copie (le même par défaut) et `drop` écarte des mots de l'original avant de comparer.
 */
export function compare(original, copy, rules) {
  const errors = [];
  for (const r of rules) {
    const a = initializer(original, r.name);
    const b = initializer(copy, r.as ?? r.name);
    if (a === null) errors.push(`${r.name} : introuvable dans l'original`);
    if (b === null) errors.push(`${r.as ?? r.name} : introuvable dans la copie`);
    if (a === null || b === null) continue;
    if (r.kind === 'regex') {
      const x = regexOf(a);
      const y = regexOf(b);
      if (!x || !y) errors.push(`${r.name} : motif illisible`);
      else if (x !== y)
        errors.push(`${r.name} : motifs différents\n    original : ${x}\n    copie    : ${y}`);
    } else {
      const x = wordsOf(a).filter((w) => !(r.drop ?? []).includes(w));
      const y = wordsOf(b);
      if (!same(x, y))
        errors.push(
          `${r.name} : listes différentes\n    original : ${x.join(', ')}\n    copie    : ${y.join(', ')}`,
        );
    }
  }
  return errors;
}

/** Fichiers recopiés en entier : identiques à partir de leur première déclaration (l'en-tête diffère). */
export const WHOLE = [
  {
    label: 'Vidéos et cartes gardées',
    original: 'packages/core/src/embedFrame.ts',
    copy: 'supabase/functions/html-ingest/embedFrame.ts',
  },
  {
    label: 'Nettoyage des SVG',
    original: 'packages/core/src/svgSanitize.ts',
    copy: 'supabase/functions/media/svgSanitize.ts',
  },
];
export const sameCode = (original, copy) => {
  const code = (s) => s.slice(s.indexOf('\nexport '));
  return original.includes('\nexport ') && code(original) === code(copy);
};

export const PAIRS = [
  {
    label: 'Données personnelles',
    original: 'packages/core/src/pii.ts',
    copy: 'supabase/functions/ai/lib.ts',
    rules: ['NIR', 'PHONE', 'EMAIL', 'IBAN', 'STREET', 'POSTCODE_CITY', 'DATE', 'FIRST_LAST'].map((name) => ({
      name,
      kind: 'regex',
    })),
  },
  {
    label: 'Nettoyage du HTML',
    original: 'packages/core/src/htmlSanitize.ts',
    copy: 'supabase/functions/html-ingest/security.ts',
    rules: [
      { name: 'SCRIPT_URL', kind: 'regex' },
      { name: 'BAD_URL', kind: 'regex' },
      { name: 'CSS_HITS', kind: 'regex' },
      { name: 'SCRIPTS', kind: 'words' },
      { name: 'FRAMES', kind: 'words' },
      // « meta[http-equiv] » est un sélecteur : la copie le traite à part (balise meta avec l'attribut)
      { name: 'OTHER', kind: 'words', drop: ['meta[http-equiv]'] },
      { name: 'URL_ATTRS', kind: 'words' },
      { name: 'HTML_SECURITY_KEYS', as: 'SECURITY_KEYS', kind: 'words' },
    ],
  },
  {
    label: 'Défilement des zones internes',
    original: 'packages/core/src/htmlSanitize.ts',
    copy: 'supabase/functions/html-ingest/lib.ts',
    rules: [{ name: 'SCROLL_POS', kind: 'regex' }],
  },
];

function main() {
  let failed = 0;
  for (const p of PAIRS) {
    const errors = compare(
      readFileSync(ROOT + p.original, 'utf8'),
      readFileSync(ROOT + p.copy, 'utf8'),
      p.rules,
    );
    for (const e of errors) console.error(`${p.label} (${p.original} → ${p.copy})\n  ${e}`);
    failed += errors.length;
  }
  for (const w of WHOLE)
    if (!sameCode(readFileSync(ROOT + w.original, 'utf8'), readFileSync(ROOT + w.copy, 'utf8'))) {
      console.error(`${w.label} : ${w.copy} diffère de ${w.original}`);
      failed++;
    }
  if (failed) {
    console.error(`\n${failed} écart(s) entre une règle et sa copie. Corriger les deux fichiers ensemble.`);
    process.exit(1);
  }
  const n = PAIRS.reduce((s, p) => s + p.rules.length, 0);
  console.log(
    `Règles copiées : ${n} constantes identiques à leur original (${PAIRS.length} paires de fichiers), ${WHOLE.length} fichier recopié en entier.`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
