import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PAIRS, WHOLE, compare, initializer, regexOf, sameCode, wordsOf } from './check-parite-regles.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('lit une initialisation, même sur plusieurs lignes et avec un point-virgule dans le motif', () => {
  const src = "const A = /a[;,]b/gi;\nexport const B =\n  /x|\n  y/;\nconst C: string[] = ['a', 'b'];\n";
  assert.equal(initializer(src, 'A'), '/a[;,]b/gi');
  assert.equal(regexOf(initializer(src, 'A')), 'a[;,]b/gi');
  assert.equal(regexOf(initializer(src, 'B')), 'x|y/');
  assert.deepEqual(wordsOf(initializer(src, 'C')), ['a', 'b']);
  assert.equal(initializer(src, 'D'), null);
});

test('une liste se compare quelle que soit sa forme', () => {
  assert.deepEqual(wordsOf("'script,noscript'"), wordsOf("new Set(['noscript', 'script'])"));
});

test('les copies du dépôt sont identiques à leurs originaux', () => {
  for (const p of PAIRS) assert.deepEqual(compare(read(p.original), read(p.copy), p.rules), [], p.label);
});

test('un fichier recopié en entier est identique ; un hôte ajouté à la copie est vu', () => {
  for (const w of WHOLE) assert.ok(sameCode(read(w.original), read(w.copy)), w.label);
  const [w] = WHOLE;
  const more = read(w.copy).replace("'player.vimeo.com'", "'player.vimeo.com', 'tiers.example'");
  assert.notEqual(more, read(w.copy));
  assert.equal(sameCode(read(w.original), more), false);
});

test('un motif modifié dans la copie est vu', () => {
  const [pii] = PAIRS;
  const copy = read(pii.copy).replace('const PHONE = /(?:\\+33', 'const PHONE = /(?:\\+32');
  assert.notEqual(copy, read(pii.copy));
  const errors = compare(read(pii.original), copy, pii.rules);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^PHONE : motifs différents/);
});

test('une balise retirée de la copie, ou une constante supprimée, est vue', () => {
  const html = PAIRS[1];
  const less = read(html.copy).replace("'iframe', ", '');
  assert.notEqual(less, read(html.copy));
  assert.match(compare(read(html.original), less, html.rules)[0], /^FRAMES : listes différentes/);
  const gone = read(html.copy).replace('const BAD_URL', 'const BAD_URL_2');
  assert.match(compare(read(html.original), gone, html.rules)[0], /^BAD_URL : introuvable dans la copie/);
});
