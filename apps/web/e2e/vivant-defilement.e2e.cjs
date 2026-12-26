/**
 * L21, lecteur : la page vivante s'ouvre avec ses zones internes là où elles étaient à la capture, comme la copie fixe
 * qu'elle remplace. L'application du test dessine son agenda après coup, puis le redessine une fois.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Relance locale : WIDTH=390, THEME=dark.
 */
require('./_delai.cjs');
const { moteur, ouvre } = require('./vivant-demo.cjs');

const SITE = 'http://127.0.0.1:9';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

const heures = Array.from({ length: 24 }, (_, i) => `<div style="height:60px">${i} h</div>`).join('');
/** Copie fixe : agenda à 9 h, liste sans identifiant défilée, tableau défilé en largeur. */
const FIXE = `<!doctype html><html><body><h1>Accueil</h1><p>Écran capturé de la page</p><div id="racine">
  <div id="agenda" data-fd-scroll="540,0" style="height:200px;overflow:auto">${heures}</div>
  <section><ul class="liste" data-fd-scroll="300,0" style="height:120px;overflow:auto">${heures}</ul>
  <div data-fd-scroll="0,400" style="width:200px;overflow:auto"><div style="width:2000px">Tableau</div></div></section></div></body></html>`;
/** Même page, dessinée par ses scripts. */
const DESSIN = `
  var heures = ${JSON.stringify(heures)};
  function dessine() {
    document.getElementById('racine').innerHTML = '<div id="agenda" style="height:200px;overflow:auto">' + heures + '</div>' +
      '<section><ul class="liste" style="height:120px;overflow:auto">' + heures + '</ul>' +
      '<div class="tab" style="width:200px;overflow:auto"><div style="width:2000px">Tableau</div></div></section>';
  }
  setTimeout(dessine, 150); setTimeout(dessine, 500);`;

(async () => {
  const b = await moteur.launch();
  const page = {
    html: '<!doctype html><html lang="fr"><head><title>Accueil</title></head><body><h1>Accueil</h1><p>Écran capturé de la page</p><div id="racine"></div><script data-fd-script="s1"></script></body></html>',
  };
  const { p, ctx } = await ouvre(b, SITE, DESSIN, page, {}, FIXE);
  /** Cadre vivant une fois montré (seul cadre du lecteur). */
  const vivante = async () => {
    await p.waitForFunction(() => document.querySelectorAll('.p-html-frame iframe').length === 1, null, {
      timeout: 6000,
    });
    for (const f of p.frames()) if (await f.locator('#racine').count()) return f;
    return null;
  };
  const lit = (f) =>
    f.evaluate(() => [
      document.getElementById('agenda').scrollTop,
      document.querySelector('.liste').scrollTop,
      document.querySelector('.tab')?.scrollLeft,
    ]);
  /** À un pixel près : selon le navigateur et l'échelle, une position se lit 539,68 pour 540. */
  const pres = (lu, voulu) => Math.abs(lu - voulu) <= 1;
  const f = await vivante();
  ok(!!f, 'la page vivante a pris la place de la copie fixe');
  const debut = await lit(f);
  ok(pres(debut[0], 540), `agenda à 9 h dès que la page vivante se montre (${debut[0]})`);
  ok(pres(debut[1], 300), `liste sans identifiant, retrouvée par sa classe (${debut[1]})`);
  await p.waitForTimeout(900);
  const suite = await lit(f);
  ok(
    pres(suite[0], 540) && pres(suite[1], 300),
    `encore en place après un nouveau dessin (${suite.join(', ')})`,
  );
  ok(pres(suite[2], 400), `tableau défilé en largeur, retrouvé par sa place (${suite[2]})`);

  // Geste du visiteur : la position n'est plus jamais reposée
  await f.locator('#agenda').hover();
  await p.mouse.wheel(0, -200);
  await p.waitForTimeout(700);
  const apres = await lit(f);
  ok(apres[0] > 0 && apres[0] < 530, `le visiteur défile : sa position est gardée (${apres[0]})`);
  await ctx.close();
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
