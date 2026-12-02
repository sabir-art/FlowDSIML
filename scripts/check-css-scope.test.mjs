import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse, compare, measure, nextList, parseSelectors, splitSelectors } from './check-css-scope.mjs';

const web = (css) => ({ css, bundles: ['web'] });
const sels = (css) => parseSelectors(css).map((s) => s.selector);

test('sélecteurs lus dans les blocs @media, pas dans @keyframes ni les commentaires', () => {
  const css = `/* .faux { } */
.a,
.b:is(.c, .d) > .e { color: red; }
@media (max-width: 600px) { .f { color: red; } @supports (gap: 1px) { .g::before { content: "} .h {"; } } }
@keyframes k { from { opacity: 0; } to { opacity: 1; } }
@font-face { font-family: x; }
@import './x.css';
.i { }`;
  assert.deepEqual(sels(css), ['.a', '.b:is(.c, .d) > .e', '.f', '.g::before', '.i']);
  assert.equal(parseSelectors(css)[1].line, 2);
  assert.equal(parseSelectors(css)[2].line, 4);
  assert.deepEqual(splitSelectors('.a:not(.b, .c), [data-x="1,2"] .d'), [
    '.a:not(.b, .c)',
    '[data-x="1,2"] .d',
  ]);
});

test('règles imbriquées refusées plutôt que mal lues', () => {
  assert.throws(() => parseSelectors('.a { color: red; .b { color: blue; } }'), /imbriquées/);
});

test('cible, classe du socle seule, élément nu', () => {
  assert.equal(analyse('.cm-bar .cm-send').defines, 'cm-send');
  assert.equal(analyse('.cm.is-open:hover::after').defines, 'cm');
  assert.equal(analyse('.a > .b + .c:not(.d)').defines, 'c');
  assert.equal(analyse('.a button').defines, null);
  assert.equal(analyse('.fd-btn').fdAlone, true);
  assert.equal(analyse('.fd-modal .fd-btn--primary:hover').fdAlone, true);
  assert.equal(analyse('.cm-bar .fd-btn').fdAlone, false);
  assert.equal(analyse(':where(.cm-bar) .fd-btn').fdAlone, false);
  assert.equal(analyse('.fd-btn.cm-send').fdAlone, false);
  assert.equal(analyse('.fd-modal .cm-x').fdAlone, false);
  assert.equal(analyse('button').bare, true);
  assert.equal(analyse('h2 > a:hover').bare, true);
  assert.equal(analyse('.a button').bare, false);
  assert.equal(analyse('[data-tool] button').bare, false);
  assert.equal(analyse(':where(.a) h2').bare, false);
});

test('une classe définie dans deux fichiers de la même application est un écart', () => {
  const m = measure({
    'apps/web/src/a.css': web('.x { } .only-a { } .zone .fd-btn { }'),
    'apps/web/src/b.css': web('.y .x:hover { } .other .fd-btn { }'),
    'apps/player/src/p.css': { css: '.only-a { }', bundles: ['player'] },
  });
  assert.deepEqual(m.propriete, { x: 2 });
  assert.deepEqual(m.fichiers.x, ['apps/web/src/a.css', 'apps/web/src/b.css']);
  assert.deepEqual(m.socle, []);
});

test('fd-* seule et élément nu : refusés hors de packages/ui seulement', () => {
  const m = measure({
    'packages/ui/src/controls.css': web('.fd-btn { } button { }'),
    'apps/web/src/a.css': web('.fd-btn:hover { } h2 { } .zone h2 { }'),
  });
  assert.deepEqual(m.socle, ['apps/web/src/a.css | .fd-btn:hover']);
  assert.deepEqual(m.nus, ['apps/web/src/a.css | h2']);
  assert.deepEqual(m.propriete, {});
});

test('la liste accepte les écarts connus, refuse les nouveaux, réclame le retrait des résolus', () => {
  const big = `${'.z { }\n'.repeat(1501)}`;
  const before = measure({
    'apps/web/src/a.css': web('.x { } .fd-btn { }'),
    'apps/web/src/b.css': web('.x { }'),
    'apps/web/src/big.css': web(big),
  });
  const known = { ...nextList(before, {}, false), gel: { 'apps/web/src/big.css': 1501 } };
  delete known.taille['apps/web/src/big.css'];
  assert.deepEqual(compare(before, known), { nouveaux: [], resolus: [] });

  const worse = measure({
    'apps/web/src/a.css': web('.x { } .fd-btn { } .fd-input { } .w { }'),
    'apps/web/src/b.css': web('.x { } .w { }'),
    'apps/web/src/c.css': web('.x { }'),
    'apps/web/src/big.css': web(`${big}.z2 { }\n`),
    'apps/web/src/new-big.css': web(big.replaceAll('.z', '.q')),
  });
  const bad = compare(worse, known).nouveaux;
  assert.equal(bad.length, 5);
  assert.match(bad.join('\n'), /\.x est définie dans 3 fichiers \(2 admis\)/);
  assert.match(bad.join('\n'), /\.w est définie dans 2 fichiers \(1 admis\)/);
  assert.match(bad.join('\n'), /socle .*\.fd-input/);
  assert.match(bad.join('\n'), /gel : apps\/web\/src\/big\.css/);
  assert.match(bad.join('\n'), /taille : apps\/web\/src\/new-big\.css/);

  const better = measure({
    'apps/web/src/a.css': web('.x { }'),
    'apps/web/src/b.css': web('.y { }'),
    'apps/web/src/big.css': web('.z { }\n'),
  });
  const r = compare(better, known);
  assert.deepEqual(r.nouveaux, []);
  assert.equal(r.resolus.length, 3);
  // --update retire les écarts résolus et n'en ajoute aucun
  const shrunk = nextList(worse, known, true);
  assert.deepEqual(shrunk.propriete, { x: 2 });
  assert.deepEqual(shrunk.socle, ['apps/web/src/a.css | .fd-btn']);
  assert.deepEqual(shrunk.taille, {});
  assert.deepEqual(nextList(better, known, true), { gel: {}, taille: {}, propriete: {}, socle: [], nus: [] });
});

test('adaptation locale d\u2019une classe commune des maquettes : permise si le sélecteur commence par une classe de la zone', () => {
  const m = measure({
    'apps/web/src/styles/maquette.css': web('.mk .help { } .mk .field { }'),
    // cap-anim est définie ici : « .cap-anim .help » adapte help, ne la définit pas
    'apps/web/src/zone/capture.css': web(
      '.cap-anim { } .cap-anim .help { } .mk .cap-anim > .field + .field { }',
    ),
    // « .help » seule, ou précédée d\u2019une classe définie ailleurs : c\u2019est encore un écart
    'apps/web/src/zone/autre.css': web('.help { }'),
    'apps/web/src/zone/panneaux.css': web('.cap-anim .field { } .pan { }'),
  });
  assert.deepEqual(m.propriete, { help: 2, field: 2 });
  assert.deepEqual(m.fichiers.help, ['apps/web/src/styles/maquette.css', 'apps/web/src/zone/autre.css']);
  assert.deepEqual(m.fichiers.field, ['apps/web/src/styles/maquette.css', 'apps/web/src/zone/panneaux.css']);
});

test('une classe de zone stylée depuis une autre zone reste un écart, même préfixée', () => {
  const m = measure({
    'apps/web/src/zone/a.css': web('.za { } .za .zb-item { }'),
    'apps/web/src/zone/b.css': web('.zb-item { }'),
  });
  assert.deepEqual(m.propriete, { 'zb-item': 2 });
});
