/**
 * P2-3 « Masquer l'étape » (spec lot-b-editeur-2026-12-27) : menu « ⋯ », raccourci, dernière étape visible, bilan de
 * Publier, aperçu et démo publiée. Six étapes fictives ; la 3e porte un formulaire, un chapitre à elle seule et la vignette.
 * Données fictives, faux Supabase. Usage : [SHOTS_DIR=…] node e2e/etape-masquee.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plat = (s) => (s || '').replace(/\s+/g, ' ').trim();
const errors = [];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  await install(p, state);
  const T = state.tables;
  const demo = T.demos.find((d) => d.id === DEMO);
  const ws = demo.workspace_id;
  const base = T.steps.find((s) => s.id === 's1');
  T.chapters.push(
    ...['Bases', 'Interne', 'Suite'].map((title, i) => ({
      id: `c${i + 1}`,
      demo_id: DEMO,
      workspace_id: ws,
      title,
      position: i,
    })),
  );
  T.forms.push({
    id: 'f1',
    demo_id: DEMO,
    workspace_id: ws,
    title: 'Contact interne',
    description: '',
    submit_label: 'Continuer',
    fields: [{ key: 'email', label: 'E-mail', type: 'email', required: true }],
    consent_text: '',
    skippable: true,
  });
  T.steps = T.steps.filter((s) => s.demo_id !== DEMO);
  const etape = (n, chapitre, plus = {}) =>
    T.steps.push({
      ...base,
      id: `s${n}`,
      position: n - 1,
      title: `Écran ${n}`,
      chapter_id: `c${chapitre}`,
      gate_form_id: null,
      options: {},
      ...plus,
    });
  etape(1, 1);
  etape(2, 1);
  etape(3, 2, { gate_form_id: 'f1' });
  etape(4, 3);
  etape(5, 3, {
    options: {
      rules: [
        {
          when: { cond: { source: 'answer', stepId: 's3', op: 'is', value: 'Oui' } },
          goto: { type: 'goto', stepId: 's1' },
        },
      ],
    },
  });
  etape(6, 3, { kind: 'text', title: 'Merci !', image_path: null });
  T.hotspots = T.hotspots.filter((h) => h.step_id === 's1');
  Object.assign(T.hotspots[0], { action: { type: 'goto', stepId: 's3' } });
  demo.cover_path = `${ws}/${DEMO}/cover-s3-m3abcdef.webp`;
  const s = (n) => T.steps.find((x) => x.id === `s${n}`);
  const masquees = () => T.steps.filter((x) => x.options?.hidden).map((x) => x.id);

  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.canvas-frame img');
  const carte = (n) => p.locator(`.step[data-step-index="${n - 1}"]`);
  const menu = async (n) => {
    await carte(n).click();
    await p.getByRole('button', { name: `Actions de l’étape ${n}`, exact: true }).click();
    return p.getByRole('menu');
  };

  // ===== Menu =====
  let m = await menu(3);
  const entree = m.getByRole('menuitem', { name: /Masquer l’étape/ });
  ok(/Ctrl Maj H/.test(plat(await entree.innerText())), 'menu : « Masquer l’étape » avec son raccourci');
  await entree.click();
  await jusqua(() => masquees().join() === 's3');
  const toast = p.locator('.toast').filter({ hasText: 'Étape 3 masquée.' });
  ok((await toast.count()) === 1, 'toast « Étape 3 masquée. »');
  ok(
    (await p.getByRole('button', { name: /^Étape 3, Écran 3, masquée/ }).count()) === 1,
    'nom de la vignette : « Étape 3, Écran 3, masquée »',
  );
  ok(
    plat(await carte(3).locator('.hidstep-badge').innerText()) === 'Masquée',
    'badge « Masquée » sur la vignette',
  );
  ok(
    (await carte(3)
      .locator('.th img')
      .evaluate((e) => getComputedStyle(e).opacity)) === '0.5',
    'image de la vignette à 50 %',
  );
  ok(plat(await carte(4).locator('.n').innerText()) === '4', 'l’étape suivante garde son numéro');
  const ligne = p.locator('.hidstep-line');
  ok(
    plat(await ligne.innerText()) === 'Étape masquée : le visiteur ne la voit pas. · Afficher l’étape',
    `canevas : ${plat(await ligne.innerText())}`,
  );
  for (const theme of ['light', 'dark']) {
    await p.evaluate((x) => document.documentElement.setAttribute('data-theme', x), theme);
    await p.pause(300);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/etape-masquee-${theme}.png` });
    const axe = await new AxeBuilder({ page: p }).include('#etapes').include('.hidstep-line').analyze();
    ok(
      !axe.violations.length,
      `axe, ${theme} (${axe.violations.map((v) => v.id).join(', ') || 'aucun écart'})`,
    );
  }
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await toast.getByRole('button', { name: 'Annuler' }).click();
  await jusqua(() => !masquees().length);
  ok((await ligne.count()) === 0, '« Annuler » du toast : l’étape est de nouveau visible');

  // ===== Raccourci, Ctrl Z, ligne du canevas =====
  await carte(3).focus();
  await p.keyboard.press('Control+Shift+H');
  await jusqua(() => masquees().join() === 's3');
  await p.keyboard.press('Control+z');
  await jusqua(() => !masquees().length);
  ok(!masquees().length, 'Ctrl Maj H masque, Ctrl Z annule, même juste après une autre modification');
  await carte(3).click();
  await p.keyboard.press('Control+Shift+H');
  await ligne.getByRole('button', { name: 'Afficher l’étape' }).click();
  await jusqua(() => !masquees().length);
  ok(!('hidden' in s(3).options), 'afficher retire le réglage');

  // ===== Dernière étape visible =====
  for (const n of [2, 3, 4, 5, 6]) {
    await carte(n).focus();
    await p.keyboard.press('Control+Shift+H');
  }
  await jusqua(() => masquees().length === 5);
  await carte(1).focus();
  await p.keyboard.press('Control+Shift+H');
  m = await menu(1);
  const refus = m.getByRole('menuitem', { name: /Masquer l’étape/ });
  const raison = await refus.evaluate((e) =>
    (e.getAttribute('aria-describedby') || '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent || '')
      .join(''),
  );
  ok(
    (await refus.getAttribute('aria-disabled')) === 'true' &&
      raison === 'Au moins une étape doit rester visible.',
    `dernière étape visible : refus expliqué (${raison})`,
  );
  await p.keyboard.press('Escape');
  ok(masquees().length === 5, 'le raccourci ne la masque pas non plus');
  for (const n of [2, 4, 5, 6]) {
    await carte(n).focus();
    await p.keyboard.press('Control+Shift+H');
  }
  await jusqua(() => masquees().join() === 's3');
  m = await menu(3);
  ok(
    (await m.getByRole('menuitem', { name: /Utiliser comme vignette/ }).count()) === 0,
    'une étape masquée n’est pas proposée comme vignette',
  );
  await p.keyboard.press('Escape');

  // ===== Aperçu =====
  await p.getByRole('button', { name: 'Lire depuis l’étape 3', exact: true }).click();
  const lecteur = p.frameLocator('iframe.preview-frame');
  const compte = lecteur.locator('.p-count');
  await compte.waitFor();
  ok(
    plat(await compte.innerText()) === '3 / 5',
    `aperçu depuis l’étape masquée : la suivante (${plat(await compte.innerText())})`,
  );
  await lecteur.locator('.p-chapters-btn').click();
  const sommaire = plat(await lecteur.locator('.p-root').innerText());
  ok(
    /Bases/.test(sommaire) && /Suite/.test(sommaire) && !/Interne/.test(sommaire),
    'aperçu : le chapitre masqué n’est plus au sommaire',
  );
  await p.keyboard.press('Escape');

  // ===== Publier =====
  await p.goto(`${APP}/#/demos/${DEMO}/edit?publier=1`);
  await p.reload();
  const g = p.locator('dialog.gdpr-dialog[open]');
  await g.waitFor();
  const bilan = plat(await g.innerText());
  for (const texte of [
    '1 étape masquée : le visiteur ne la verra pas · Voir',
    'Le bouton « Suivant » de l’étape 1 mène à une étape masquée : le visiteur ira à l’étape 4.',
    'Le formulaire de l’étape 3 ne s’affichera pas : l’étape est masquée. · Voir',
    'La condition de l’étape 5 dépend d’un choix de l’étape 3, masquée : le visiteur ira toujours vers « Sinon ».',
    'La vignette choisie vient de l’étape 3, masquée : la démo utilisera l’étape 1.',
  ])
    ok(bilan.includes(texte), `bilan : ${texte}`);
  ok(!/bouton « Suivant » de l’étape 2/.test(bilan), 'bilan : rien pour la simple suite des étapes');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/etape-masquee-publier.png` });
  for (const theme of ['light', 'dark']) {
    await p.evaluate((x) => document.documentElement.setAttribute('data-theme', x), theme);
    await p.pause(300);
    const axe = await new AxeBuilder({ page: p }).include('dialog[open]').analyze();
    ok(
      !axe.violations.length,
      `Publier, axe, ${theme} (${axe.violations.map((v) => v.id).join(', ') || 'aucun écart'})`,
    );
  }
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await g.getByLabel(/J’ai relu/).check();
  await g.getByRole('button', { name: /^(Publier|Republier)$/ }).click();
  await jusqua(() => T.demo_versions.length > 0);
  await p.waitForFunction(() => /published=1/.test(location.hash));
  const enLigne = JSON.parse(state.storage[`published/${DEMO}/latest.json`].data.toString());
  ok(
    enLigne.steps.map((x) => x.id).join() === 's1,s2,s4,s5,s6',
    `en ligne : ${enLigne.steps.map((x) => x.id)}`,
  );
  ok(
    !Object.keys(state.storage).some(
      (k) => k.startsWith(`published/${DEMO}/assets/s3`) || /published.*cover-s3/.test(k),
    ),
    'aucun fichier de l’étape masquée en ligne',
  );

  // ===== Lecteur public =====
  const pp = await ctx.newPage();
  pp.on('pageerror', (e) => errors.push(e.message));
  await install(pp, state);
  await pp.goto(`${PLAYER}/#/d/${DEMO}`);
  const n = pp.locator('.p-count');
  await n.waitFor();
  ok(plat(await n.innerText()) === '1 / 5', `lecteur : ${plat(await n.innerText())}`);
  await pp.locator('.p-tip .p-btn-primary, .p-spot .p-btn-primary').first().click();
  await pp.waitForFunction(() => /^3/.test(document.querySelector('.p-count')?.textContent.trim() || ''));
  ok(
    (await pp.locator('.p-root').innerText()).includes('Écran 4'),
    'lecteur : la bulle vers l’étape masquée mène à l’étape visible suivante',
  );

  // ===== Plus d'étape visible après : la bulle mène à la fin de la démo =====
  for (const k of [4, 5, 6]) s(k).options = { ...s(k).options, hidden: true };
  await p.goto(`${APP}/#/demos/${DEMO}/edit?publier=1`);
  await p.reload();
  await g.waitFor();
  ok(
    plat(await g.innerText()).includes(
      'Le bouton « Suivant » de l’étape 1 mène à une étape masquée : le visiteur ira à la fin de la démo.',
    ),
    'bilan : plus d’étape visible après, fin de la démo',
  );
  await g.getByLabel(/J’ai relu/).check();
  await g.getByRole('button', { name: /^(Publier|Republier)$/ }).click();
  await jusqua(() => T.demo_versions.length > 1);
  await p.waitForFunction(() => /published=1/.test(location.hash));
  await pp.reload();
  await n.waitFor();
  ok(plat(await n.innerText()) === '1 / 2', `lecteur : ${plat(await n.innerText())}`);
  const suite = pp.locator('.p-tip .p-btn-primary, .p-spot .p-btn-primary').first();
  ok(plat(await suite.innerText()) === 'Terminer', `lecteur : bouton « ${plat(await suite.innerText())} »`);
  await suite.click();
  ok(
    await pp
      .locator('.p-end')
      .first()
      .waitFor({ timeout: 5000 })
      .then(() => true)
      .catch(() => false),
    'lecteur : la bulle vers une étape masquée mène à la fin de la démo',
  );
  for (const k of [4, 5, 6]) delete s(k).options.hidden;

  // ===== Sandbox : pas proposé =====
  demo.kind = 'sandbox';
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.reload();
  await carte(2).waitFor();
  m = await menu(2);
  ok(
    (await m.getByRole('menuitem', { name: /Masquer l’étape/ }).count()) === 0,
    'Sandbox : « Masquer l’étape » n’est pas proposé',
  );
  await p.keyboard.press('Escape');
  m = await menu(3);
  ok(
    (await m.getByRole('menuitem', { name: /Afficher l’étape/ }).count()) === 1,
    'Sandbox : une étape déjà masquée peut être affichée',
  );

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
