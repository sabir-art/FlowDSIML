import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertSource, build, cards, parity, plain, SOURCES, words } from './build-help-kb.mjs';

test('aucune source sous docs/', () => {
  for (const dir of Object.values(SOURCES)) assert.doesNotThrow(() => assertSource(dir));
  assert.throws(() => assertSource('docs/ux/aide/help-tours.json'), /docs/);
  assert.throws(() => assertSource('docs\\specs\\x.md'), /docs/);
});

test('une fiche pour l’introduction, puis une par section', () => {
  const md =
    '---\ntitle: Partager\nsection: Partage\n---\n\nIntro **en gras**.\n\n## Lien\n\nCopiez le [lien](https://x.example).\n';
  const c = cards('partager', md);
  assert.deepEqual(
    c.map((x) => x.id),
    ['partager#0', 'partager#1'],
  );
  assert.equal(c[0].texte, 'Intro en gras.');
  assert.equal(c[1].titre, 'Partager · Lien');
  assert.equal(c[1].texte, 'Copiez le lien.');
});

test('texte et mots-clés', () => {
  assert.equal(plain('**Partager** › `Accès`'), 'Partager › Accès');
  assert.deepEqual(words('Accès accès Démo démo ok'), ['acces', 'demo']);
});

test('base réelle : parité FR/EN complète (liste d’exceptions vide)', () => {
  const kb = build();
  assert.ok(kb.fr.cards.length >= 23);
  assert.deepEqual(parity(kb), []);
});

test('parité rompue : signalée', () => {
  const kb = {
    fr: {
      cards: [
        { id: 'a#0', texte: 'x' },
        { id: 'b#0', texte: 'y' },
      ],
    },
    en: { cards: [{ id: 'a#0', texte: '' }] },
  };
  assert.deepEqual(parity(kb), ['en : b#0', 'en : a#0 vide']);
});
