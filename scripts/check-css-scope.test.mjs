import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyse,
  compare,
  deadClasses,
  familyErrors,
  measure,
  nextList,
  parseSelectors,
  splitSelectors,
} from './check-css-scope.mjs';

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
  assert.deepEqual(compare(before, known), { nouveaux: [], resolus: [], avertissements: [] });

  const worse = measure({
    'apps/web/src/a.css': web('.x { } .fd-btn { } .fd-input { } .w { }'),
    'apps/web/src/b.css': web('.x { } .w { }'),
    'apps/web/src/c.css': web('.x { }'),
    'apps/web/src/big.css': web(`${big}.z2 { }\n`),
    'apps/web/src/new-big.css': web(big.replaceAll('.z', '.q')),
  });
  const bad = compare(worse, known).nouveaux;
  assert.equal(bad.length, 3);
  assert.match(bad.join('\n'), /\.x est définie dans 3 fichiers \(2 admis\)/);
  assert.match(bad.join('\n'), /\.w est définie dans 2 fichiers \(1 admis\)/);
  assert.match(bad.join('\n'), /socle .*\.fd-input/);
  // D18 : taille et fichier gelé qui grossit avertissent, sans refuser
  const avert = compare(worse, known).avertissements;
  assert.equal(avert.length, 2);
  assert.match(avert.join('\n'), /gel : apps\/web\/src\/big\.css/);
  assert.match(avert.join('\n'), /taille : apps\/web\/src\/new-big\.css/);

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

test('taille : au-delà de 600 lignes, un avertissement (D18), feuilles générées mises à part', () => {
  const long = '.z { }\n'.repeat(601);
  const m = measure({
    'apps/web/src/long.css': web(long),
    'apps/web/src/ok.css': web('.y { }\n'.repeat(600)),
    'apps/web/src/styles/maquette.css': web(long.replaceAll('.z', '.g')),
  });
  assert.deepEqual(m.taille, { 'apps/web/src/long.css': 601 });
  assert.deepEqual(compare(m, {}).nouveaux, []);
  assert.match(
    compare(m, {}).avertissements.join('\n'),
    /taille : apps\/web\/src\/long\.css fait 601 lignes \(600 au plus\)/,
  );
});

test('famille : une règle va dans la feuille de sa famille, le sommaire ne contient que des @import', () => {
  const cartes = { 'apps/web/src/z/z.css': { 'a.css': ['za', '*'], 'b.css': ['zb', 'za-fold'] } };
  const sum = web("@import './a.css';\n@import './b.css';\n");
  const ok = {
    'apps/web/src/z/z.css': sum,
    // cible za ; cible sans famille dans la feuille du reste ; classe commune adaptée ; règle sans classe
    'apps/web/src/z/a.css': web('.za-x { } .autre { } .za-x .btn { } .mk .autre svg { } :root { }'),
    // cible zb ; le plus long préfixe l'emporte (za-fold) ; cible sans famille, dans la feuille d'une de ses classes
    'apps/web/src/z/b.css': web(
      '.zb-y { } .za-fold__head { } .zb-y > svg { } .za-x .zb-y { } .autre .zb-y .btn { }',
    ),
  };
  assert.deepEqual(familyErrors(ok, cartes), []);

  const bad = familyErrors(
    {
      'apps/web/src/z/z.css': web(`${sum.css}.za-x { }\n`),
      'apps/web/src/z/a.css': web('.zb-y { }\n.za-fold { }\n.zb-y svg { }'),
      'apps/web/src/z/b.css': web('.za-x { }\n.autre { }'),
    },
    cartes,
  );
  assert.equal(bad.length, 6);
  assert.match(bad[0], /z\.css est un sommaire/);
  assert.match(bad[1], /a\.css:1 « \.zb-y » : la classe \.zb-y va dans apps\/web\/src\/z\/b\.css/);
  assert.match(bad[2], /a\.css:2 « \.za-fold » : la classe \.za-fold va dans apps\/web\/src\/z\/b\.css/);
  assert.match(bad[3], /a\.css:3 « \.zb-y svg » va dans apps\/web\/src\/z\/b\.css/);
  assert.match(bad[4], /b\.css:1 « \.za-x » : la classe \.za-x va dans apps\/web\/src\/z\/a\.css/);
  assert.match(bad[5], /b\.css:2 « \.autre » va dans apps\/web\/src\/z\/a\.css/);

  // feuille de la carte absente, ou non importée par le sommaire
  const missing = familyErrors(
    { 'apps/web/src/z/z.css': web("@import './a.css';\n"), 'apps/web/src/z/a.css': web('') },
    cartes,
  );
  assert.match(missing.join('\n'), /b\.css est dans la carte .* mais n'existe pas/);
  const unlinked = familyErrors({ ...ok, 'apps/web/src/z/z.css': web("@import './a.css';\n") }, cartes);
  assert.match(unlinked.join('\n'), /z\.css n'importe pas b\.css/);
});

test('mortes : une classe stylée que le code ne pose pas est refusée, sauf début calculé', () => {
  const files = {
    'apps/web/src/a.css': web(
      '.aa-b { } .tg--blue { } .sw--red { } .zz-dead { } .aa-b .zz-inner { } .zz-ancetre .aa-b { }',
    ),
    'apps/web/src/styles/maquette.css': web('.jamais-posee { }'),
    'packages/ui/src/base.css': web('.fd-inconnue { }'),
  };
  const code = 'const a = <i className="aa-b" />; const b = `tg--${couleur}`; const c = \'sw--\' + nom;';
  assert.deepEqual(deadClasses(files, code), ['zz-dead', 'zz-inner']);
  const now = { ...measure(files), mortes: deadClasses(files, code) };
  const known = { ...nextList(now, {}, false), mortes: ['zz-dead', 'zz-vieille'] };
  const r = compare(now, known);
  assert.match(r.nouveaux.join('\n'), /morte : \.zz-inner est stylée mais aucun code ne la pose/);
  assert.deepEqual(
    r.resolus.filter((x) => x.startsWith('morte')),
    ['morte : .zz-vieille'],
  );
  assert.deepEqual(nextList(now, known, true).mortes, ['zz-dead']);
});
