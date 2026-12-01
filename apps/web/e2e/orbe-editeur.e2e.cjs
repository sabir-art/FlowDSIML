/**
 * Orbe v4, lot 1 : réglage de la démo dans l'éditeur (spec d'intégration §3). Voix off › Pour toute la
 * démo : « Lecteur audio » gagne « Orbe » ; avec Orbe, la ligne « Sur fond clair » (icône sun) propose
 * Médaillon, Aura (« par défaut ») et Nacre, chacun avec sa vignette de 18 px ; elle disparaît avec Bulle
 * ou Barre. Le réglage est enregistré dans demos.settings.voice et repris par l'aperçu (manifeste).
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/orbe-editeur.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { themedContext } = require('./_theme.cjs');
const { pick } = require('./_select.cjs');
const { vignettes, vignettesOk } = require('./_vignette.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  const demo = () => state.tables.demos.find((d) => d.id === DEMO);
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await openTool(page, 'voice');
  // INSPECTOR-01 v1.1 : section « Lecteur · Toute la démo », Style en segmenté à icônes (Bulle, Orbe, Barre)
  const forDemo = page.getByRole('group', { name: /^Lecteur/ });
  await forDemo.waitFor();
  const lecteur = forDemo.getByRole('radiogroup', { name: 'Style' });
  const fond = forDemo.getByRole('combobox', { name: 'Sur fond clair' });
  const style = (v) =>
    lecteur
      .getByRole('radio', { name: { bubble: 'Bulle', orb: 'Orbe', bar: 'Barre du lecteur' }[v] })
      .click();

  // Options du lecteur audio
  const opts = await lecteur
    .getByRole('radio')
    .evaluateAll((rs) => rs.map((r) => r.getAttribute('aria-label')));
  ok(opts.join('|') === 'Bulle|Orbe|Barre du lecteur', `Style du lecteur : ${opts.join(', ')}`);
  ok((await fond.count()) === 0, 'Bulle : pas de ligne « Sur fond clair »');

  // Orbe : la ligne « Sur fond clair » apparaît juste dessous, Aura par défaut
  await style('orb');
  await fond.waitFor();
  const rows = await forDemo.locator('.vo-row').evaluateAll((rs) =>
    rs.map((r) => ({
      k: r.querySelector('.vo-row__k')?.textContent.trim(),
      sun: !!r.querySelector('svg.lucide-sun'),
    })),
  );
  const i = rows.findIndex((r) => r.k === 'Style');
  ok(
    rows[i + 1]?.k === 'Sur fond clair' && rows[i + 1].sun,
    `« Sur fond clair » juste sous « Style », icône sun (${rows.map((r) => r.k).join(' / ')})`,
  );
  ok(
    /Aura/.test(await fond.innerText()) && (await fond.locator('.fd-sel__icon img').count()) === 1,
    `Aura choisie par défaut, avec sa vignette (${(await fond.innerText()).trim()})`,
  );
  const vt = await vignettes(fond.locator('.fd-sel__icon img'));
  ok(
    vignettesOk(vt),
    `vignette du déclencheur : bord transparent, halo jamais coupé (${JSON.stringify(vt)})`,
  );
  await fond.click();
  const list = page.locator('.fd-sel-pop [role="option"]');
  // Les vignettes de la liste se chargent à l'ouverture : on attend leur décodage avant de les lire
  await list.first().waitFor();
  await page
    .locator('.fd-sel-pop .fd-opt__icon img')
    .evaluateAll((imgs) =>
      Promise.all(imgs.map((i) => (i.complete && i.naturalWidth ? null : i.decode().catch(() => null)))),
    );
  const items = await list.evaluateAll((os) =>
    os.map((o) => {
      const img = o.querySelector('.fd-opt__icon img');
      return {
        label: o.querySelector('.fd-opt__label')?.textContent,
        desc: o.querySelector('.fd-opt__desc')?.textContent ?? '',
        img: img ? { w: img.offsetWidth, ok: img.complete && img.naturalWidth === 96 } : null,
      };
    }),
  );
  ok(
    items.map((x) => `${x.label}${x.desc ? ` (${x.desc})` : ''}`).join('|') ===
      'Médaillon|Aura (par défaut)|Nacre' && items.every((x) => x.img && x.img.w === 32 && x.img.ok),
    `Médaillon, Aura « par défaut », Nacre, vignettes (globe 18 px, image 32 px en @3x) (${JSON.stringify(items)})`,
  );
  const vl = await vignettes(page.locator('.fd-sel-pop .fd-opt__icon img'));
  ok(
    vignettesOk(vl) && vl.length === 3,
    `liste : bord transparent, halo jamais coupé (${JSON.stringify(vl)})`,
  );
  await page.waitForTimeout(400);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/orbe-editeur-liste.png` });
  await page.keyboard.press('Escape');
  await pick(fond, 'pearl');
  await page.waitForTimeout(600);
  ok(
    demo().settings?.voice?.player === 'orb' && demo().settings?.voice?.orbLook === 'pearl',
    `enregistré dans la démo (${JSON.stringify(demo().settings?.voice)})`,
  );

  // Bulle ou Barre : la ligne disparaît (le choix reste enregistré pour un retour à Orbe)
  await style('bar');
  ok((await fond.count()) === 0, 'Barre du lecteur : « Sur fond clair » disparaît');
  await style('orb');
  ok(/Nacre/.test(await fond.innerText()), 'retour à Orbe : Nacre retrouvée');
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
