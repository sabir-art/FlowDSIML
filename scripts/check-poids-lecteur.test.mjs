import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAFONDS, ecarts, startFiles } from './check-poids-lecteur.mjs';

test('fichiers du démarrage : scripts, préchargements et styles, sans les polices ni les icônes', () => {
  const html =
    '<link rel="preload" href="/assets/p.woff2"><link rel="icon" href="/favicon.svg"><script type="module" crossorigin src="/assets/index-a.js"></script><link rel="modulepreload" href="/assets/b.js"><link rel="stylesheet" href="/assets/index-c.css">';
  assert.deepEqual(startFiles(html), ['index-a.js', 'b.js', 'index-c.css']);
});

test('au plafond : accepté ; au-dessus, ou fichier disparu : refusé et nommé', () => {
  assert.deepEqual(ecarts({ ...PLAFONDS }), []);
  assert.match(ecarts({ ...PLAFONDS, demarrageJs: PLAFONDS.demarrageJs + 0.1 }).join(), /^demarrageJs/);
  assert.match(ecarts({ ...PLAFONDS, pageHtml: null }).join(), /^pageHtml : introuvable/);
  assert.match(ecarts({ ...PLAFONDS, demarrageCss: 0 }).join(), /^demarrageCss : introuvable/);
});
