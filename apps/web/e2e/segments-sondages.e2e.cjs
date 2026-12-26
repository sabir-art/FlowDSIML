/**
 * Passage UX « Segments et Sondages » (26/12) :
 *  - SG-01 : « Sondages et tests » s'ouvre sur la démo qui en a (filtre du haut, sinon dernier choix, sinon le plus
 *    de réponses) ; menu avec leur nombre, en tête ; état vide qui nomme ces démos ;
 *  - SG-02 : à 390 px, les segments enregistrés d'abord, « Nouveau segment » ouvre le constructeur ;
 *  - SG-03 : à 390 px, « Retirer la condition n » en haut à droite de sa carte.
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const sp = (s) => (s || '').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const q = (id, type, prompt, responses) => ({ id, type, prompt, responses, nps: null, choices: null });
  /** Démo CRM (première de la liste) sans rien, Onboarding : 2 questions et un menu de choix. */
  const donnees = (segments) => {
    const s = seed();
    const [crm, onb] = s.tables.demos;
    s.surveys = { [onb.id]: [q('q1', 'text', 'Un mot ?', 31), q('q2', 'text', 'Une idée ?', 12)] };
    s.choices = {
      [onb.id]: [{ stepId: 'x', choices: [{ label: 'Oui', visitors: 9, completed: 4 }] }],
    };
    s.tables.segments = segments.map((name, i) => ({
      id: `seg-${i}`,
      workspace_id: crm.workspace_id,
      name,
      match: 'all',
      conditions: [{ field: 'device', op: 'is', value: 'mobile' }],
      created_at: new Date(Date.now() - i * 1000).toISOString(),
    }));
    return { s, crm, onb };
  };
  const ouvre = async (width, segments = []) => {
    const ctx = await themedContext(b, { viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const d = donnees(segments);
    await install(page, d.s);
    return { ctx, page, ...d };
  };
  const axe = async (page, sel, l) => {
    const r = await new AxeBuilder({ page })
      .include(sel)
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    ok(r.violations.length === 0, `axe ${l} (${r.violations.map((v) => v.id).join(', ')})`);
  };

  // ───────────────────────── SG-01 : la bonne démo ─────────────────────────
  for (const width of [1440, 390]) {
    const { ctx, page, s, onb } = await ouvre(width);
    await page.goto(`${APP}/#/analytics?tab=tests`);
    const panel = page.locator('#an-panel-tests');
    await panel.getByText('Voir les 31 réponses écrites').waitFor();
    const pick = panel.getByRole('combobox', { name: 'Sondages de la démo' });
    ok(
      sp(await pick.innerText()) === 'Onboarding · 3',
      `SG-01 ${width} px : ouvert sur Onboarding, avec son nombre`,
    );
    ok(
      s.surveyCalls.every((c) => c.p_demo === onb.id),
      `SG-01 ${width} px : aucune lecture d'une autre démo avant`,
    );
    await pick.click();
    const noms = (await page.getByRole('option').allInnerTexts()).map(sp);
    ok(
      noms.join('|') === 'Onboarding · 3|Démo CRM',
      `SG-01 ${width} px : démos avec sondages en tête (${noms.join('|')})`,
    );
    await page.getByRole('option', { name: 'Démo CRM' }).click();
    const vide = panel.getByText(/1 démo a des sondages ou des tests\s: Onboarding\./);
    await vide.waitFor();
    ok(true, `SG-01 ${width} px : l'état vide de Démo CRM nomme Onboarding`);
    await axe(page, '#an-panel-tests', `état vide ${width} px`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sg01-vide-${width}${sfx}.png` });

    // Le dernier choix est gardé à la visite suivante
    await page.reload();
    await vide.waitFor();
    ok(sp(await pick.innerText()) === 'Démo CRM', `SG-01 ${width} px : dernier choix retrouvé au retour`);
    await vide.getByRole('button', { name: 'Onboarding' }).click();
    await panel.getByText('Voir les 31 réponses écrites').waitFor();
    ok(sp(await pick.innerText()) === 'Onboarding · 3', `SG-01 ${width} px : le nom ouvre la démo`);

    // À 390 px, les filtres sont dans une feuille : même logique, vue une fois à 1440 px
    if (width === 390) {
      await ctx.close();
      continue;
    }
    // Le filtre du haut passe avant tout ; un nom de l'état vide le change
    const filtre = page.getByRole('button', { name: /^Démo\s*:/ });
    await filtre.click();
    await page.getByRole('menuitem', { name: /^Démo CRM/ }).click();
    await vide.waitFor();
    ok((await pick.count()) === 0, `SG-01 ${width} px : filtre du haut sur Démo CRM, pas de menu`);
    await vide.getByRole('button', { name: 'Onboarding' }).click();
    await panel.getByText('Voir les 31 réponses écrites').waitFor();
    ok(/Onboarding/.test(await filtre.innerText()), `SG-01 ${width} px : le nom change le filtre du haut`);
    await ctx.close();
  }

  // ───────────────────────── SG-02 et SG-03 : segments à 390 px ─────────────────────────
  {
    const { ctx, page } = await ouvre(390, ['Mobiles', 'Revenus']);
    await page.goto(`${APP}/#/analytics?tab=segments`);
    const panel = page.locator('#an-panel-segments');
    await panel.getByRole('button', { name: 'Mobiles', exact: true }).waitFor();
    const neuf = panel.getByRole('button', { name: 'Nouveau segment' });
    const nom = panel.getByLabel('Nom du segment');
    const y = async (l) => (await l.boundingBox()).y;
    ok(
      (await nom.count()) === 0 &&
        (await y(neuf)) > (await y(panel.getByRole('button', { name: 'Revenus', exact: true }))),
      'SG-02 : la liste d’abord, constructeur replié',
    );
    const carte = await panel.locator('.l19-saved').boundingBox();
    ok(
      Math.abs((await neuf.boundingBox()).width - carte.width) < 1,
      'SG-02 : « Nouveau segment » pleine largeur',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sg02-liste${sfx}.png` });
    await neuf.click();
    await nom.waitFor();
    await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
    ok(await nom.evaluate((e) => e === document.activeElement), 'SG-02 : ouvert, le focus va au nom');

    await panel.getByRole('button', { name: 'Ajouter une condition' }).click();
    const x = panel.getByRole('button', { name: 'Retirer la condition 2' });
    await x.waitFor();
    const place = await x.evaluate((el) => {
      const card = el.closest('fieldset').getBoundingClientRect();
      const tag = el.closest('fieldset').querySelector('.cn').getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { right: card.right - r.right, line: Math.abs(r.y + r.height / 2 - (tag.y + tag.height / 2)) };
    });
    ok(place.right <= 12 && place.line <= 2, `SG-03 : le bouton en haut à droite (${JSON.stringify(place)})`);
    await axe(page, '#an-panel-segments', 'constructeur 390 px');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sg03-condition${sfx}.png`, fullPage: true });
    await x.click();
    ok(
      (await panel.getByRole('group', { name: /^Condition/ }).count()) === 1,
      'SG-03 : la condition est retirée',
    );

    await panel.getByRole('button', { name: 'Annuler' }).click();
    await neuf.waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent.includes('Nouveau segment'));
    ok((await nom.count()) === 0, 'SG-02 : « Annuler » replie et rend le focus au bouton');

    await neuf.click();
    await nom.fill('Terminés');
    await panel.getByRole('button', { name: 'Enregistrer le segment' }).click();
    await panel.getByRole('button', { name: 'Terminés', exact: true }).waitFor();
    ok(
      (await nom.count()) === 0,
      'SG-02 : enregistré, le segment est dans la liste et le constructeur se replie',
    );
    await ctx.close();
  }
  {
    const { ctx, page } = await ouvre(390);
    await page.goto(`${APP}/#/analytics?tab=segments`);
    await page.locator('#an-panel-segments').getByLabel('Nom du segment').waitFor();
    ok(true, 'SG-02 : sans segment enregistré, le constructeur est ouvert');
    await ctx.close();
  }
  {
    const { ctx, page } = await ouvre(1440, ['Mobiles', 'Revenus']);
    await page.goto(`${APP}/#/analytics?tab=segments`);
    const panel = page.locator('#an-panel-segments');
    await panel.getByRole('button', { name: 'Mobiles', exact: true }).waitFor();
    const g = await panel.locator('.l19-builder').boundingBox();
    const d = await panel.locator('.l19-saved').boundingBox();
    ok(g.x < d.x && Math.abs(g.y - d.y) < 1, 'SG-02 : à 1440 px, constructeur à gauche et liste à droite');
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
