/**
 * AG3-6 « Corbeille de la démo » (spec lot-b-editeur-2026-12-27) : une étape supprimée à la main se retrouve dans
 * l'Historique et par « Étapes supprimées », revient à sa place, et l'éditeur dit si elle est encore en ligne.
 * Données fictives, faux Supabase. Usage : [SHOTS_DIR=…] node e2e/corbeille-etapes.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour, heureH } = require('./_dates.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const JOUR = 86400000;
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
  const base = T.steps.find((s) => s.id === 's1');
  T.steps = T.steps.filter((s) => s.demo_id !== DEMO);
  T.hotspots = T.hotspots.filter((h) => h.step_id === 's1');
  for (let n = 1; n <= 5; n++)
    T.steps.push({ ...base, id: `s${n}`, position: n - 1, title: `Écran ${n}`, created_at: `2026-12-0${n}` });
  T.demo_agent_log = [];
  const ordre = () =>
    T.steps
      .filter((s) => s.demo_id === DEMO)
      .sort((x, y) => x.position - y.position)
      .map((s) => s.id)
      .join(' ');
  const lignes = () => T.demo_agent_log;

  const ouvre = async (suite = '') => {
    await p.goto(`${APP}/#/demos/${DEMO}/edit${suite}`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
  };
  await ouvre();
  const carte = (n) => p.locator(`.step[data-step-index="${n - 1}"]`);
  const supprime = async (n) => {
    await carte(n).click();
    await p.keyboard.press('Delete');
  };
  const toast = (t) => p.locator('.toast').filter({ hasText: t });
  const lien = p.getByRole('button', { name: /^Étapes supprimées/ });
  const panneau = p.locator('.hi-panel');

  // ===== Démo jamais publiée : annuler ne laisse pas de ligne =====
  ok((await lien.count()) === 0, 'rien à rétablir : pas de lien « Étapes supprimées »');
  await supprime(2);
  await jusqua(() => ordre() === 's1 s3 s4 s5');
  const dit = plat(await toast('Étape 2 supprimée').locator('.toast-text').innerText());
  ok(dit === 'Étape 2 supprimée.', `jamais publiée : « ${dit} »`);
  await lien.waitFor();
  ok(
    plat(await lien.innerText()) === 'Étapes supprimées (1)',
    'lien « Étapes supprimées (1) » en bas de la liste',
  );
  await toast('Étape 2 supprimée').getByRole('button', { name: 'Annuler' }).click();
  await jusqua(() => ordre() === 's1 s2 s3 s4 s5');
  ok(
    ordre() === 's1 s2 s3 s4 s5' && !lignes().length,
    '« Annuler » : l’étape revient, aucune ligne dans l’Historique',
  );
  await lien.waitFor({ state: 'detached' });
  await supprime(3);
  await jusqua(() => ordre() === 's1 s2 s4 s5');
  await p.keyboard.press('Control+z');
  await jusqua(() => ordre() === 's1 s2 s3 s4 s5');
  ok(!lignes().length, 'Ctrl Z : aucune ligne non plus');

  // ===== Historique : filtre, ligne, rétablir =====
  await supprime(3);
  await jusqua(() => ordre() === 's1 s2 s4 s5');
  lignes().push({
    ...lignes()[0],
    id: 900,
    at: new Date(Date.now() - JOUR).toISOString(),
    tool: 'set_step',
    summary_key: 'agent.history.set_step',
    summary_params: { step: 1 },
    restore_ref: null,
  });
  // Adresse de la vignette retenue : la ligne s'affiche d'abord avec son icône, puis avec l'image
  let laisse;
  const porte = new Promise((f) => (laisse = f));
  await p.route('**/storage/v1/object/sign/captures/**', async (x) => {
    await porte;
    await x.fallback();
  });
  await lien.click();
  const vignette = panneau.locator('.hi-it').first().locator('.hi-iti--thumb');
  await vignette.attendreBrut();
  ok(
    (await vignette.locator('svg').count()) === 1 && (await vignette.locator('img').count()) === 0,
    'ligne : une icône tant que la vignette n’est pas là',
  );
  laisse();
  await panneau.locator('.hi-it').first().waitFor();
  const filtre = panneau.getByRole('radiogroup', { name: 'Afficher' });
  ok(
    (await filtre.getByRole('radio', { name: 'Suppressions' }).getAttribute('aria-checked')) === 'true' &&
      (await panneau.locator('.hi-it').count()) === 1,
    'le lien ouvre l’Historique filtré sur « Suppressions »',
  );
  const ligne = panneau.locator('.hi-it').first();
  const texte = plat(await ligne.innerText());
  const le = lignes().find((l) => l.id !== 900).at;
  const fin = new Date(new Date(le).getTime() + 30 * JOUR).toISOString();
  ok(
    texte ===
      `Étape supprimée · Écran 3 par vous, le ${jour(le, { annee: false })} à ${heureH(le)} Rétablissable jusqu’au ${jour(fin, { long: true, annee: true })} Rétablir`,
    `ligne : ${texte}`,
  );
  // Image chargée pour de vrai, pas seulement sa balise
  const chargee = () =>
    ligne.locator('img').evaluateAll((l) => l.length === 1 && l[0].complete && l[0].naturalWidth > 0);
  await jusqua(chargee);
  ok(await chargee(), 'ligne : vignette de l’étape');
  for (const theme of ['light', 'dark']) {
    await p.evaluate((x) => document.documentElement.setAttribute('data-theme', x), theme);
    await p.pause(300);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/corbeille-${theme}.png` });
    const axe = await new AxeBuilder({ page: p }).include('.hi-panel').include('.hi-trash').analyze();
    ok(
      !axe.violations.length,
      `axe, ${theme} (${axe.violations.map((v) => v.id).join(', ') || 'aucun écart'})`,
    );
  }
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await filtre.getByRole('radio', { name: 'Tout' }).click();
  await p.waitForFunction(() => document.querySelectorAll('.hi-panel .hi-rh, .hi-panel .hi-it').length >= 2);
  ok(
    /Étape modifiée|avec l’assistant/.test(await panneau.innerText()),
    'filtre « Tout » : les actions de l’assistant reviennent',
  );
  await filtre.getByRole('radio', { name: 'Suppressions' }).click();
  await p.waitForFunction(() => document.querySelectorAll('.hi-panel .hi-rh').length === 0);
  await ligne.getByRole('button', { name: 'Rétablir : Étape supprimée · Écran 3' }).click();
  await jusqua(() => ordre() === 's1 s2 s3 s4 s5');
  ok(ordre() === 's1 s2 s3 s4 s5', `rétablie à sa place (${ordre()})`);
  await toast('1 étape rétablie.').getByRole('button', { name: 'Aller à l’étape 3' }).click();
  ok(
    (await carte(3).getAttribute('aria-current')) === 'step',
    'toast « 1 étape rétablie. », « Aller à l’étape 3 »',
  );
  await panneau.getByText(/Rétablie par vous le/).waitFor();
  ok(
    (await ligne.getByRole('button').count()) === 0,
    'la ligne reste, « Rétablie par vous le … », sans bouton',
  );
  // Ctrl Z après un retour par l'Historique : rien à défaire, l'éditeur ne reste pas bloqué dessus
  await carte(1).click();
  await p.keyboard.press('Control+z');
  await p.pause(600);
  ok(ordre() === 's1 s2 s3 s4 s5' && !(await toast('n’a pas pu').count()), 'Ctrl Z ensuite : rien ne casse');

  // ===== Démo publiée =====
  const publie = async (n) => {
    await ouvre('?publier=1');
    const g = p.locator('dialog.gdpr-dialog[open]');
    await g.waitFor();
    if (demo.status === 'published') {
      await g.locator('.publish-diff').waitFor();
      await p.waitForFunction(
        () => !/Comparaison avec/.test(document.querySelector('.publish-diff')?.textContent || ''),
      );
    }
    const bilan = plat(await g.innerText());
    if (n === undefined) return { g, bilan };
    await g.getByLabel(/J’ai relu/).check();
    await g.getByRole('button', { name: /^(Publier|Republier)$/ }).click();
    await jusqua(() => T.demo_versions.length === n);
    await p.waitForFunction(() => /published=1/.test(location.hash));
    return { g, bilan };
  };
  const enLigne = () =>
    T.demo_versions
      .find((v) => v.id === demo.current_version_id)
      .manifest.steps.map((s) => s.id)
      .join(' ');
  await publie(1);
  await ouvre();
  await supprime(4);
  await jusqua(() => ordre() === 's1 s2 s3 s5');
  const dit2 = plat(await toast('Étape 4 supprimée').locator('.toast-text').innerText());
  ok(
    dit2 === 'Étape 4 supprimée. Encore en ligne jusqu’à la prochaine publication.',
    `publiée : « ${dit2} »`,
  );
  ok(enLigne() === 's1 s2 s3 s4 s5', 'le lecteur la montre encore');
  await lien.click();
  await ligne.waitFor();
  ok(
    /Rétablissable jusqu’au .+ · Encore en ligne jusqu’à la prochaine publication/.test(
      plat(await ligne.innerText()),
    ),
    'Historique : « Encore en ligne jusqu’à la prochaine publication »',
  );
  const { g, bilan } = await publie();
  ok(
    bilan.includes('1 étape supprimée : elle ne sera plus en ligne · Voir'),
    `Publier : ${/1 étape supprimée[^·]*/.exec(bilan)?.[0]}`,
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/corbeille-publier.png` });
  await g.getByRole('button', { name: 'Voir les étapes supprimées' }).click();
  await ligne.waitFor();
  ok(
    (await filtre.getByRole('radio', { name: 'Suppressions' }).getAttribute('aria-checked')) === 'true',
    '« Voir » ouvre l’Historique filtré',
  );
  // Rétablie avant la republication : Publier ne la compte plus
  await ligne.getByRole('button', { name: /^Rétablir/ }).click();
  await jusqua(() => ordre() === 's1 s2 s3 s4 s5');
  ok(
    !/supprimée/.test((await publie()).bilan),
    'rétablie avant la republication : Publier ne la compte plus',
  );

  // Republiée sans elle, puis rétablie : Publier la compte comme ajoutée
  await ouvre();
  await supprime(4);
  await jusqua(() => ordre() === 's1 s2 s3 s5');
  await publie(2);
  ok(enLigne() === 's1 s2 s3 s5', 'republiée : le lecteur ne la montre plus');
  await ouvre();
  await lien.click();
  await ligne.waitFor();
  ok(!/Encore en ligne/.test(await ligne.innerText()), 'republiée : plus de mention « Encore en ligne »');
  await ligne.getByRole('button', { name: /^Rétablir/ }).click();
  await jusqua(() => ordre() === 's1 s2 s3 s4 s5');
  const suite = await publie();
  await suite.g.locator('.publish-diff__toggle').click();
  ok(
    /1 étape ajoutée/.test(plat(await suite.g.innerText())),
    'rétablie après : Publier dit « 1 étape ajoutée »',
  );

  // ===== Délai passé =====
  await ouvre();
  await supprime(5);
  await jusqua(() => ordre() === 's1 s2 s3 s4');
  const derniere = lignes().at(-1);
  derniere.at = new Date(Date.now() - 31 * JOUR).toISOString();
  await ouvre();
  await p.getByRole('button', { name: 'Plus d’options' }).click();
  await p.getByRole('menuitem', { name: 'Historique', exact: true }).click();
  await filtre.getByRole('radio', { name: 'Suppressions' }).click();
  const purgee = panneau.locator('.hi-it.is-purged');
  await purgee.waitFor();
  ok(
    /Supprimée définitivement · encore en ligne jusqu’à la prochaine publication$/.test(
      plat(await purgee.innerText()),
    ) && (await purgee.getByRole('button').count()) === 0,
    `délai passé : ${plat(await purgee.innerText())}`,
  );
  ok((await lien.count()) === 0, 'délai passé : plus rien à rétablir, le lien disparaît');

  // ===== Lecteur de l'espace =====
  derniere.at = new Date().toISOString();
  T.members.find((m) => m.user_id === state.user.id && m.workspace_id === demo.workspace_id).role = 'viewer';
  await ouvre();
  await p.getByRole('button', { name: 'Plus d’options' }).click();
  await p.getByRole('menuitem', { name: 'Historique', exact: true }).click();
  await ligne.waitFor();
  ok(
    (await panneau.getByText('Étape supprimée · Écran 5').count()) === 1 &&
      (await panneau.getByRole('button', { name: /^Rétablir/ }).count()) === 0,
    'lecteur : voit la ligne, sans « Rétablir »',
  );

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
