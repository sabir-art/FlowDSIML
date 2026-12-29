/**
 * Éditeur : une modification de « toutes les étapes » s'écrit étape par étape (extension de r075, 29/12).
 *  - l'indicateur reste sur « Enregistrement… » jusqu'à la dernière réponse, sans jamais repasser par « Enregistré » ;
 *  - quitter la page demande confirmation au navigateur pendant toute la série, et plus rien une fois tout enregistré.
 * Serveur ralenti : chaque écriture attend que le test la laisse passer. Données fictives, faux Supabase.
 * Usage : node e2e/enregistrement-serie.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const N = 4;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const state = seed();
  // Quatre étapes en image, avec la même zone copiée sur toutes
  const s1 = state.tables.steps.find((s) => s.id === 's1');
  const zone = { x: 0.6, y: 0.6, w: 0.2, h: 0.1, style: 'blur', group: 'g1' };
  const ids = Array.from({ length: N }, (_, i) => `serie-${i + 1}`);
  state.tables.steps = [
    ...state.tables.steps.filter((s) => s.demo_id !== DEMO),
    ...ids.map((id, i) => ({ ...s1, id, position: i, title: `Écran ${i + 1}`, blurs: [{ ...zone }] })),
  ];
  state.tables.hotspots = [];
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await install(p, state);
  const retenues = [];
  await p.route('**/rest/v1/steps**', async (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback();
    await new Promise((laisse) => retenues.push(laisse));
    return r.fallback();
  });
  const dialogs = [];
  p.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.dismiss().catch(() => undefined);
  });
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.locator('.canvas-frame img').waitFor();
  const panel = await openTool(p, 'blur');
  await panel.locator('.flo-row').first().locator('.flo-pick').click();
  const etat = p.locator('.ed-state');
  const demande = () =>
    p.evaluate(() => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  ok(!(await demande()), 'rien à écrire : quitter ne demande rien');

  // Tous les textes de l'indicateur, du premier au dernier
  await p.evaluate(() => {
    const el = document.querySelector('.ed-state');
    const lu = () => (/Enregistrement…/.test(el.textContent) ? 'en cours' : 'enregistré');
    window.vus = [];
    new MutationObserver(() => window.vus.at(-1) !== lu() && window.vus.push(lu())).observe(el, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await panel
    .getByRole('radio', { name: 'Pavés' })
    .or(panel.getByRole('radio', { name: 'Pixels' }))
    .click();
  for (let i = 0; i < N; i++) {
    ok(await jusqua(() => retenues.length === i + 1), `écriture ${i + 1} sur ${N} : en route`);
    const texte = await etat.innerText();
    ok(
      /Enregistrement…/.test(texte) && (await demande()),
      `écriture ${i + 1} sur ${N} : « Enregistrement… », quitter demande confirmation`,
    );
    if (i === 1) {
      // Pour de vrai : le navigateur demande, on reste, et la série continue
      await p.evaluate(() => location.reload()).catch(() => undefined);
      ok(
        await jusqua(() => dialogs.includes('beforeunload')),
        'recharger : le navigateur demande confirmation',
      );
      ok((await panel.count()) === 1, 'refusé : la page reste');
    }
    retenues[i]();
  }
  await p.calme();
  ok(
    await jusqua(async () => !/Enregistrement…/.test(await etat.innerText())),
    'dernière réponse : enregistré',
  );
  const vus = await p.evaluate(() => window.vus);
  ok(
    vus.join(' > ') === 'en cours > enregistré',
    `l’indicateur ne revient jamais à « Enregistré » pendant la série (${vus.join(' > ')})`,
  );
  ok(
    retenues.length === N &&
      ids.every((id) => state.tables.steps.find((s) => s.id === id).blurs[0].style === 'pixels'),
    'les quatre étapes sont enregistrées',
  );
  ok(!(await demande()), 'tout est enregistré : quitter ne demande plus rien');
  dialogs.length = 0;
  await p.reload();
  await etat.waitFor();
  ok(dialogs.length === 0, `tout est enregistré : la page se recharge sans question (${dialogs.join(', ')})`);

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
