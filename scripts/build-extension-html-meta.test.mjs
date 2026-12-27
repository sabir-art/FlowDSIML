import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writtenKeys } from './build-extension-html-meta.mjs';

test('clés de html_meta : écrites sur place ou ajoutées sous condition', () => {
  const code = `insert({ html_meta: { title: p.title, 'url': u, ...(p.scroll ? { scroll: p.scroll } : {}), ...(a ? { b: 1 } : { c: 2 }) } as unknown as Json });`;
  assert.deepEqual(writtenKeys(code), ['title', 'url', 'scroll', 'b', 'c']);
});

test('écriture que le garde ne sait pas lire : erreur, jamais un oubli', () => {
  assert.throws(() => writtenKeys('insert({ html_meta: meta(p) });'), /non reconnue/);
  assert.throws(() => writtenKeys('insert({ html_meta: { a: 1, ...reste } });'), /non reconnue/);
});
