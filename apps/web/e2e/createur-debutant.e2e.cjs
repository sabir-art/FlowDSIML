/**
 * Passage « créateur débutant » (docs/ux/audit/passage-createur-debutant-2026-12-26). Données fictives, 1440 px.
 *  CR-01 : après la pose d'un hotspot à la souris, ce que l'on tape est le titre de sa bulle, même si le serveur est lent.
 *  CR-02 : images importées : « Voir », la phrase d'en-tête, « J'ai vérifié cette image » avec qui et quand, effacée si l'image change.
 *  CR-03 : statistiques d'une démo récente : pas d'écart ni de pointillé, une ligne « Publication » ; sans vue, l'état vide.
 *  CR-04 : titre facultatif dans « Nouvelle démo », gardé par chaque source.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/createur-debutant.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const fs = require('node:fs');
const path = require('node:path');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

/** Espaces insécables ramenées à des espaces ordinaires. */
const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async () => {
    const s = seed();
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    return { p, s, demo: s.tables.demos[0] };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/debutant-${nom}${sfx}.png` });
  };

  // ───────────────────────── CR-01 ─────────────────────────
  for (const lent of [0, 900]) {
    const { p, s, demo } = await ouvre();
    await p.goto(`${APP}/#/demos/${demo.id}/edit`);
    const cadre = p.locator('.canvas-frame');
    await cadre.locator('img').first().waitFor();
    await p.route('**/rest/v1/hotspots*', async (r) => {
      if (r.request().method() === 'POST') await new Promise((f) => setTimeout(f, lent));
      await r.fallback();
    });
    const nom = lent ? 'serveur lent' : 'serveur rapide';
    await p.locator('[data-tool="hotspots"]').click();
    await p.getByRole('button', { name: 'Ajouter un hotspot' }).last().click();
    const avant = s.tables.hotspots.length;
    const outil = () =>
      p.locator('[data-tool][aria-pressed="true"], [data-tool][aria-selected="true"]').count();
    const outils = await outil();
    const c = await cadre.boundingBox();
    await p.mouse.click(c.x + c.width * 0.7, c.y + c.height * 0.7);
    const PHRASE = 'Cliquez sur Nouvel usager';
    await p.keyboard.type(PHRASE, { delay: 40 });
    const pose = () => s.tables.hotspots[avant];
    await jusqua(() => pose()?.title === PHRASE);
    ok(
      pose()?.title === PHRASE,
      `CR-01, ${nom} : la phrase tapée est le titre de la bulle (${pose()?.title})`,
    );
    ok((await outil()) === outils, `CR-01, ${nom} : aucun outil ouvert par la frappe`);
    await photo(p, `hotspot-${lent}`);
    await p.keyboard.press('Escape');
    ok(
      await p.evaluate((id) => document.activeElement?.dataset.hotspot === id, pose()?.id),
      `CR-01, ${nom} : « Échap » rend le focus au hotspot`,
    );
    await p.context().close();
  }

  // ───────────────────────── CR-02 ─────────────────────────
  {
    const { p, s, demo } = await ouvre();
    s.tables.profiles[0].full_name = 'Alice Martin';
    const image = {
      name: 'capture.png',
      mimeType: 'image/png',
      buffer: fs.readFileSync(path.join(__dirname, 'fixture.png')),
    };
    const etapes = s.tables.steps
      .filter((x) => x.demo_id === demo.id)
      .sort((x, y) => x.position - y.position)
      .filter((x) => x.kind === 'image');
    for (const e of etapes) e.element_meta = { imported: true, file_name: 'capture.png' };
    const total = etapes.length;
    etapes[0].title = 'Ouvrir la fiche du nouveau contact';
    const axe = async (quoi) => {
      const r = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      ok(
        r.violations.length === 0,
        `CR-02, ${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0].target}`)})`,
      );
    };
    await p.goto(`${APP}/#/demos/${demo.id}/edit`);
    await p.locator('.canvas-frame img').first().waitFor();
    // Colonne des étapes : un nom sur deux lignes ne passe pas sous « Lire depuis ici » et « … »
    const nom = await p.locator('.rail-li:has(.step[aria-current="step"])').evaluate((li) => {
      const texte = li.querySelector('.meta b').getBoundingClientRect();
      const icones = [...li.querySelectorAll('.rail-acts svg')].map((x) => x.getBoundingClientRect().top);
      return { lignes: Math.round(texte.height / 16), bas: texte.bottom, icones: Math.min(...icones) };
    });
    ok(
      nom.lignes === 2 && nom.bas <= nom.icones + 1,
      `étape choisie : le nom sur deux lignes reste au-dessus des actions (${JSON.stringify(nom)})`,
    );
    const publier = p.getByRole('dialog', { name: /Publier/ });
    const bilan = async () => {
      await p.getByRole('button', { name: 'Publier', exact: true }).click();
      await publier.locator('.gdpr-sum').waitFor();
      const voir = publier.getByRole('button', { name: 'Voir le détail' });
      if (await voir.count()) await voir.click();
      return plat(await publier.locator('.gdpr-summary').innerText());
    };
    const ferme = async () => {
      await p.keyboard.press('Escape');
      await publier.waitFor({ state: 'detached' });
    };
    ok(
      (await bilan()).includes(`${total} images importées non vérifiées · Voir`),
      `CR-02 : Publier compte ${total} images non vérifiées, avec « Voir »`,
    );
    await photo(p, 'publier-a-verifier');
    await axe('fenêtre Publier');
    await publier.locator('li', { hasText: 'non vérifiées' }).getByRole('button').click();
    const note = p.locator('.flo-imported');
    await note.waitFor();
    ok(
      plat(await note.innerText()) ===
        'Image importée : aucune détection automatique. Regardez toute l’image et masquez ce qui ne doit pas être publié.',
      'CR-02 : « Voir » ouvre « Masquer des zones » avec la phrase d’en-tête',
    );
    await jusqua(() => note.evaluate((e) => e === document.activeElement));
    ok(
      await note.evaluate((e) => e === document.activeElement),
      'CR-02 : la phrase reçoit le focus, elle est lue',
    );
    const meta = () => s.tables.steps.find((x) => x.id === etapes[0].id).element_meta;
    const coche = p.getByRole('checkbox', { name: 'J’ai vérifié cette image' });
    // Un flou ne coche pas
    const c = await p.locator('.canvas-frame').boundingBox();
    await p.mouse.move(c.x + 60, c.y + 60);
    await p.mouse.down();
    await p.mouse.move(c.x + 200, c.y + 140, { steps: 5 });
    await p.mouse.up();
    await p.locator('.flo-row').first().waitFor();
    ok(!(await coche.isChecked()), 'CR-02 : poser un flou ne coche pas la vérification');
    await coche.check();
    const par = p.locator('.flo-verify__by');
    await jusqua(() => meta()?.verifiedAt);
    ok(
      /^Vérifiée par Alice Martin le \d{1,2}(er)? \S+ à \d{2}:\d{2}$/.test(plat(await par.innerText())),
      `CR-02 : qui et quand (${plat(await par.innerText())})`,
    );
    ok(
      meta().verifiedBy === s.user.id && meta().imported === true,
      'CR-02 : enregistré sur l’étape, avec le reste',
    );
    await photo(p, 'verifiee');
    await axe('panneau « Masquer des zones »');
    ok((await bilan()).includes(`${total - 1} image`), `CR-02 : Publier en compte ${total - 1}`);
    await ferme();
    // Ctrl Z, puis Ctrl Maj Z
    await p.evaluate(() => document.activeElement?.blur());
    await p.keyboard.press('Control+z');
    await p.locator('.toast', { hasText: 'vérification de l’étape 1' }).waitFor();
    ok(!(await coche.isChecked()), 'CR-02 : Ctrl Z décoche, et le dit');
    await coche.check();
    await jusqua(() => meta()?.verifiedAt);
    // Image remplacée
    await p.getByRole('button', { name: 'Actions de l’étape 1' }).click();
    await p.getByRole('menuitem', { name: 'Remplacer la capture…' }).click();
    const medias = p.getByRole('dialog', { name: 'Choisir une image' });
    const choix = p.waitForEvent('filechooser');
    await medias.getByRole('button', { name: /^Importer/ }).click();
    await (await choix).setFiles({ ...image, name: 'autre-ecran.png' });
    await medias.getByRole('radio', { name: 'autre-ecran.png', exact: true }).waitFor();
    await medias.getByRole('button', { name: 'Utiliser cette image' }).click();
    await jusqua(() => !meta()?.verifiedAt);
    ok(!meta().verifiedAt && !meta().verifiedBy, 'CR-02 : image remplacée, la vérification est effacée');
    // Toutes vérifiées
    for (const [i] of etapes.entries()) {
      await bilan();
      await publier
        .locator('li', { hasText: /non vérifiée/ })
        .getByRole('button')
        .click();
      await coche.waitFor();
      await jusqua(async () => !(await coche.isChecked()));
      await coche.check();
      await jusqua(() => s.tables.steps.filter((x) => x.element_meta?.verifiedAt).length === i + 1);
    }
    const fin = await bilan();
    ok(
      fin.includes(`${total} images importées vérifiées à la main`) && !fin.includes('non vérifiée'),
      'CR-02 : toutes vérifiées, la ligne le dit',
    );
    await photo(p, 'publier-verifie');
    await p.context().close();
  }

  // ───────────────────────── CR-03 ─────────────────────────
  const JOUR = 86400_000;
  for (const age of [3, 45, 400]) {
    const { p, s, demo } = await ouvre();
    const version = (jours, number) => ({
      id: `0b5c1f0e-0000-4000-8000-00000000f0${number}0`,
      demo_id: demo.id,
      workspace_id: demo.workspace_id,
      number,
      manifest: {},
      published_at: new Date(Date.now() - jours * JOUR).toISOString(),
    });
    // La plus récente d'abord : c'est la première publication qui compte, pas la dernière
    s.tables.demo_versions.push(version(1, 2), version(age, 1));
    await p.goto(`${APP}/#/demos/${demo.id}/analytics`);
    await p.locator('.kpi-chart__svg').waitFor();
    const tuiles = (await p.locator('.kpi-tab').allTextContents()).map(plat);
    const date = await p.evaluate(
      (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
      s.tables.demo_versions.at(-1).published_at,
    );
    const ligne = p.locator('.kpi-chart__pub');
    const pointille = await p.locator('.kpi-chart__prev, .kpi-chart__leg .is-prev').count();
    if (age === 400) {
      ok(
        tuiles.slice(0, 3).every((x) => /vs 30 j/.test(x)) && pointille === 2 && !(await ligne.count()),
        `CR-03, publiée il y a ${age} jours : la comparaison est montrée`,
      );
    } else {
      ok(
        tuiles.length === 4 && tuiles.every((x) => x.endsWith(`Publiée le ${plat(date)}`) && !/vs/.test(x)),
        `CR-03, publiée il y a ${age} jours : la tuile donne la date (${tuiles[0]})`,
      );
      ok(pointille === 0, `CR-03, publiée il y a ${age} jours : ni pointillé ni « Période précédente »`);
      ok(
        (await ligne.count()) === (age < 30 ? 1 : 0),
        `CR-03, publiée il y a ${age} jours : ligne « Publication » ${age < 30 ? 'tracée' : 'hors de la période'}`,
      );
    }
    if (age === 3) {
      const [l, z] = [await ligne.boundingBox(), await p.locator('.kpi-chart__plot').boundingBox()];
      ok(
        Math.abs((l.x - z.x) / z.width - 26 / 29) < 0.01,
        'CR-03 : la ligne est au jour de la première publication',
      );
      const r = await new AxeBuilder({ page: p }).analyze();
      ok(!r.violations.length, `CR-03, statistiques : axe à 0 (${r.violations.map((v) => v.id)})`);
      await photo(p, 'stats-3-jours');
      // Sur 7 jours, la démo n'existait pas non plus toute la période d'avant
      await p.getByRole('group', { name: 'Période' }).getByRole('button').first().click();
      await p.locator('.kpi-chart__svg').waitFor();
      ok(
        (await p.locator('.kpi-tab', { hasText: 'Publiée le' }).count()) === 4,
        'CR-03 : même règle sur 7 jours',
      );
    }
    if (age === 45) {
      await p.getByRole('group', { name: 'Période' }).getByRole('button').first().click();
      await p.locator('.kpi-tab', { hasText: /vs 7/ }).first().waitFor();
      ok(true, 'CR-03 : publiée il y a 45 jours, la comparaison revient sur 7 jours');
    }
    await p.context().close();
  }
  // Analytics de l'espace : même règle quand une seule démo est choisie ; « Toutes les démos » garde l'écart
  {
    const { p, s, demo } = await ouvre();
    demo.status = 'published';
    s.tables.demo_versions.push({
      id: '0b5c1f0e-0000-4000-8000-00000000f030',
      demo_id: demo.id,
      workspace_id: demo.workspace_id,
      number: 1,
      manifest: {},
      published_at: new Date(Date.now() - 3 * JOUR).toISOString(),
    });
    await p.goto(`${APP}/#/analytics`);
    const compare = p.locator('.kpi-tab', { hasText: /vs 30/ });
    const date = p.locator('.kpi-tab', { hasText: 'Publiée le' });
    const pointille = p.locator('.kpi-chart__prev');
    await pointille.waitFor();
    ok(
      (await compare.count()) > 0 && !(await date.count()) && !(await p.locator('.kpi-chart__pub').count()),
      'CR-03, espace, toutes les démos : l’écart reste',
    );
    await p.getByRole('button', { name: 'Démo : Toutes les démos' }).click();
    await p.getByRole('menuitem', { name: new RegExp(demo.title) }).click();
    await p.locator('.kpi-chart__pub').waitFor();
    ok(
      (await date.count()) === (await p.locator('.kpi-tab').count()) &&
        !(await compare.count()) &&
        !(await pointille.count()),
      'CR-03, espace, une démo récente : date, ligne « Publication », ni écart ni pointillé',
    );
    await photo(p, 'stats-espace');
    await p.context().close();
  }
  {
    const { p, demo } = await ouvre();
    const zero = { views: 0, visitors: 0, completions: 0, ctaClicks: 0, leads: 0, steps: [], daily: [] };
    await p.route('**/rest/v1/rpc/demo_analytics', (r) => r.fulfill({ json: zero }));
    await p.goto(`${APP}/#/demos/${demo.id}/analytics`);
    await p.getByRole('heading', { name: /Rien à analyser/ }).waitFor();
    ok(
      !(await p.locator('.kpi-tab, .kpi-chart').count()),
      'CR-03, sans vue : l’état vide, ni zéros ni courbe plate',
    );
    ok(
      await p.getByRole('group', { name: 'Période' }).isVisible(),
      'CR-03, sans vue : la période reste réglable',
    );
    const r = await new AxeBuilder({ page: p }).analyze();
    ok(!r.violations.length, `CR-03, sans vue : axe à 0 (${r.violations.map((v) => v.id)})`);
    await photo(p, 'stats-vide');
    await p.context().close();
  }

  // ───────────────────────── CR-04 ─────────────────────────
  {
    const { p, s } = await ouvre();
    const TITRE = 'Créer un usager';
    const dlg = p.locator('dialog[open]');
    const champ = dlg.getByLabel('Titre de la démo (facultatif)');
    const etape2 = async (type = 'captures') => {
      await p.goto(`${APP}/#/`);
      await p.locator('.fd-page-header').getByRole('button', { name: 'Nouvelle démo' }).click();
      await dlg.locator(`input[value="${type}"]`).check({ force: true });
      await dlg.getByRole('button', { name: 'Continuer', exact: true }).click();
      await dlg.locator('.nd-sources').waitFor();
    };
    const creee = async (n) => {
      await p.waitForURL(/\/demos\/[^/]+\/edit/);
      ok(s.tables.demos.length === n + 1, 'CR-04 : une démo créée');
      const id = /demos\/([^/]+)\/edit/.exec(p.url())[1];
      return s.tables.demos.find((d) => d.id === id).title;
    };
    await etape2();
    const [haut, dossier] = [await champ.boundingBox(), await dlg.getByLabel('Dossier').boundingBox()];
    ok(haut.y + haut.height < dossier.y, 'CR-04 : le titre est au-dessus de « Dossier »');
    ok(
      await dlg.locator('.nd-sources').evaluate((e) => e.contains(document.activeElement)),
      'CR-04 : le focus d’arrivée reste sur la première source',
    );
    const r = await new AxeBuilder({ page: p }).include('dialog[open]').analyze();
    ok(!r.violations.length, `CR-04 : axe à 0 (${r.violations.map((v) => v.id)})`);
    await champ.fill(`  ${TITRE} `);
    await champ.scrollIntoViewIfNeeded();
    await photo(p, 'nouvelle-demo');
    let n = s.tables.demos.length;
    await dlg.locator('.nd-empty').click();
    let titre = await creee(n);
    ok(titre === TITRE, `CR-04 : démo vide, le titre est gardé (${titre})`);

    await etape2();
    ok((await champ.inputValue()) === '', 'CR-04 : champ vide à l’ouverture suivante');
    n = s.tables.demos.length;
    await dlg.locator('.nd-empty').click();
    titre = await creee(n);
    ok(titre === 'Nouvelle démo', `CR-04 : champ vide, titre par défaut (${titre})`);

    await etape2();
    await dlg.locator('#newdemodialog-file').setInputFiles({
      name: 'ecran.png',
      mimeType: 'image/png',
      buffer: fs.readFileSync(path.join(__dirname, 'fixture.png')),
    });
    await champ.fill(TITRE);
    n = s.tables.demos.length;
    await dlg.getByRole('button', { name: 'Créer la démo' }).click();
    titre = await creee(n);
    ok(titre === TITRE, `CR-04 : images importées, le titre est gardé (${titre})`);

    await etape2();
    await champ.fill(TITRE);
    n = s.tables.demos.length;
    await dlg.getByRole('button', { name: /Partir d’un modèle/ }).click();
    await dlg.getByRole('radiogroup', { name: 'Modèles' }).getByRole('radio').first().click();
    await p.keyboard.press('Enter');
    titre = await creee(n);
    ok(titre === TITRE, `CR-04 : modèle, le titre est gardé (${titre})`);

    s.ai.enabled = true;
    s.aiReply = () => ({
      title: 'Titre proposé',
      chapters: [{ title: '', steps: [{ title: 'Ouvrir Usagers', text: 'Ouvrez le menu Usagers.' }] }],
      quiz: [],
    });
    await etape2();
    await champ.fill(TITRE);
    await dlg.locator('.ai-entry:not([aria-disabled])').click();
    await dlg.getByLabel('Décrivez la procédure, une étape par ligne').fill('Ouvrir le menu Usagers');
    await dlg.getByRole('button', { name: 'Proposer les étapes' }).click();
    n = s.tables.demos.length;
    await dlg.getByRole('button', { name: 'Créer la démo' }).click();
    titre = await creee(n);
    ok(titre === TITRE, `CR-04 : IA, le titre est gardé (${titre})`);

    await etape2('html');
    ok(!(await champ.count()), 'CR-04 : Page interactive, pas de champ que l’extension ne reprendrait pas');
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
