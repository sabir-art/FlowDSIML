/**
 * PUB-02 (docs/ux/specs/pub-02-publier-vue-etroite.md 8665a118 §5) : un bouton « Publier » ouvre la fenêtre de
 * publication, ou il n'est pas affiché. Faux Supabase, français (D5).
 *  1. vue étroite, 390 et 768 px, brouillon : Publier en action principale, en premier ; la fenêtre s'ouvre (plein
 *     écran à 390 px) ; après la publication, la rangée se met à jour et le focus va sur « Voir la démo » ;
 *  2. publiée avec des modifications : « Publier les modifications » en secondaire ; publiée à jour : pas de Publier ;
 *  3. Lecteur : jamais de Publier (vue étroite, Partager) ;
 *  4. Partager › Publier ouvre la fenêtre à 1 440 px et à 390 px ; depuis une vue de la démo (Statistiques), c'est un
 *     lien vers ?publier=1 : la fenêtre s'ouvre et le paramètre quitte l'adresse ;
 *  5. Diffuser, brouillon : encart « Publiez la démo pour la diffuser. » avec Publier ; après la publication, les
 *     canaux deviennent actifs ;
 *  6. PLAN-01 à 390 px : limite atteinte, alerte en tête, « Voir mes démos publiées » (AD-05) ;
 *  7. chaque « Publier » visible (éditeur large, vue étroite, Partager, Diffuser, Statistiques) ouvre une fenêtre ;
 *  9. à 390 px, « Voir » d'une vérification montre l'étape dans l'aperçu ; au retour, la fenêtre garde ses choix ;
 *  8. axe sur la vue étroite et la fenêtre en plein écran.
 * Usage : serveurs lancés (e2e/README.md), puis [THEME=dark] node e2e/pub-02.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { jusqua } = require('./_calme.cjs');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const DRAFT = '0b5c1f0e-0000-4000-8000-000000000001';
const LIVE = '0b5c1f0e-0000-4000-8000-000000000002';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l} (${THEME})`);
  if (!c) process.exitCode = 1;
};
const axe = async (page, include, tag) => {
  const r = await new AxeBuilder({ page }).include(include).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  ok(bad.length === 0, `axe ${tag} (${bad.map((v) => v.id).join(', ')})`);
};
const GDPR = 'dialog.gdpr-dialog[open]';
const settled = (dlg) =>
  dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)));
/** Libellés des « Publier » : Publier, Publier les modifications… (pas « Publiez »). */
const PUBLISH = /^Publier( |$)/;

async function open(b, route, width, prepare) {
  const ctx = await themedContext(b, { viewport: { width, height: width < 600 ? 844 : 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  s.tables.workspaces[0].public_links_enabled = true;
  prepare?.(s);
  await install(page, s);
  await page.goto(`${APP}/#${route}`);
  return { ctx, page, s, errors };
}
/** Démo publiée : version en ligne datée ; `modified` : la démo a changé depuis. */
const live = (s, modified) => {
  const d = s.tables.demos.find((x) => x.id === LIVE);
  const at = Date.now() - 3600_000;
  s.tables.demo_versions.push({
    id: 'v-2',
    demo_id: LIVE,
    workspace_id: 'ws-1',
    number: 1,
    manifest: {},
    published_at: new Date(at).toISOString(),
  });
  d.updated_at = new Date(modified ? at + 60_000 : at - 60_000).toISOString();
  for (const st of s.tables.steps.filter((x) => x.demo_id === DRAFT))
    s.tables.steps.push({ ...st, id: `${st.id}-l`, demo_id: LIVE });
};
const names = (loc) =>
  loc.evaluate((el) =>
    [...el.querySelectorAll('button, a')]
      .filter((x) => x.getClientRects().length)
      .map((x) => ({ text: x.textContent.trim(), primary: x.classList.contains('fd-btn--primary') })),
  );

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== 1. Vue étroite, brouillon : Publier en premier, fenêtre, publication =====
  for (const width of [390, 768]) {
    const tag = `${width} px`;
    const { ctx, page, s, errors: e } = await open(b, `/demos/${DRAFT}/edit`, width);
    const acts = page.locator('.editor-narrow__acts');
    await acts.getByRole('button', { name: 'Publier', exact: true }).waitFor();
    const row = await names(acts);
    ok(
      row[0]?.text === 'Publier' &&
        row[0].primary &&
        row.filter((x) => x.primary).length === 1 &&
        row.map((x) => x.text).join('|') === 'Publier|Voir la démo' &&
        // LOT3-01 (maquette edition-390) : Partager est dans la barre du haut
        (await page.locator('.editor-narrow__bar').getByRole('button', { name: 'Partager' }).count()) === 1,
      `${tag} · brouillon : Publier en action principale, en premier ; Partager dans la barre (${JSON.stringify(row)})`,
    );
    if (width === 768) {
      // Recette 8826e2a2 : les actions sur une seule ligne (Partager est dans la barre depuis LOT3-01)
      const tops = await acts
        .locator('button')
        .evaluateAll((xs) =>
          xs.filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().top)),
        );
      ok(
        tops.length === 2 && new Set(tops).size === 1,
        `768 px · les deux actions sur une ligne (${tops.join(', ')})`,
      );
    }
    if (width === 390) {
      const h = await acts
        .locator('button')
        .evaluateAll((xs) =>
          xs
            .filter((x) => x.getClientRects().length)
            .map((x) => Math.round(x.getBoundingClientRect().height)),
        );
      ok(
        h.every((x) => x >= 44),
        `390 px · actions empilées, cibles de 44 px au moins (${h.join(', ')})`,
      );
      await axe(page, 'main', 'vue étroite, brouillon');
    }
    await acts.getByRole('button', { name: 'Publier', exact: true }).click();
    const dlg = page.locator(GDPR);
    await dlg.waitFor();
    await settled(dlg);
    if (width === 390) {
      const full = await dlg.evaluate((d) => {
        const r = d.getBoundingClientRect();
        // PB-01 : feuille du bas, à la hauteur du contenu
        return r.width === innerWidth && Math.round(r.bottom) === innerHeight;
      });
      // Ordre à l'écran, de haut en bas : l'action principale au-dessus, chaque bouton sur sa ligne
      const foot = await dlg
        .locator('.fd-modal__foot .fd-btn')
        .evaluateAll((xs) =>
          xs
            .map((x) => [x.textContent.trim(), Math.round(x.getBoundingClientRect().top)])
            .sort((a, b) => a[1] - b[1]),
        );
      ok(
        full && foot[0]?.[0] === 'Publier' && foot.every(([, top], i) => !i || top > foot[i - 1][1]),
        `390 px · feuille du bas, action principale au-dessus (${JSON.stringify(foot)})`,
      );
      await axe(page, GDPR, 'feuille du bas');
    }
    for (const c of await dlg.getByRole('checkbox').all()) await c.check();
    await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
    await page.locator('[role="status"]', { hasText: 'Démo publiée !' }).waitFor({ timeout: 15000 });
    // SH-01 : Partager s'ouvre sur la réussite, le focus sur « Copier le lien »
    const copie = await jusqua(() =>
      page.evaluate(() => document.activeElement?.textContent?.trim() === 'Copier le lien'),
    );
    await page.locator('dialog.shd-dialog').getByRole('button', { name: 'Fermer' }).last().click();
    await page.locator('dialog.shd-dialog').waitFor({ state: 'detached' });
    const after = await names(acts);
    ok(
      s.tables.demos.find((d) => d.id === DRAFT).status === 'published' &&
        !after.some((x) => PUBLISH.test(x.text)) &&
        after[0]?.text === 'Voir la démo' &&
        after[0].primary &&
        copie,
      `${tag} · après la publication : Partager ouvert, focus sur « Copier le lien », puis plus de Publier (${JSON.stringify(after)})`,
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 2. Publiée avec des modifications, publiée à jour =====
  for (const modified of [true, false]) {
    const { ctx, page, errors: e } = await open(b, `/demos/${LIVE}/edit`, 390, (s) => live(s, modified));
    const acts = page.locator('.editor-narrow__acts');
    await acts.getByRole('button', { name: 'Voir la démo' }).waitFor();
    await page.waitForTimeout(800);
    const row = await names(acts);
    ok(
      modified
        ? row.map((x) => x.text).join('|') === 'Voir la démo|Publier les modifications' &&
            row[0].primary &&
            !row[1].primary
        : row.map((x) => x.text).join('|') === 'Voir la démo' && row[0].primary,
      modified
        ? `publiée avec des modifications : « Publier les modifications » en secondaire (${JSON.stringify(row)})`
        : `publiée à jour : pas de Publier (${JSON.stringify(row)})`,
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 3. Lecteur : jamais de Publier =====
  {
    const {
      ctx,
      page,
      errors: e,
    } = await open(b, `/demos/${DRAFT}/edit`, 390, (s) => {
      s.tables.members[0].role = 'viewer';
    });
    const acts = page.locator('.editor-narrow__acts');
    await acts.getByRole('button', { name: 'Voir la démo' }).waitFor();
    const row = await names(acts);
    await page.locator('.editor-narrow__bar').getByRole('button', { name: 'Partager' }).click();
    const share = page.locator('dialog[open]').first();
    await share.waitFor();
    await page.waitForTimeout(500);
    const inShare = await names(share);
    ok(
      !row.some((x) => PUBLISH.test(x.text)) && !inShare.some((x) => PUBLISH.test(x.text)),
      `Lecteur : ni dans la vue étroite ni dans Partager (${JSON.stringify(row.map((x) => x.text))})`,
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 4. Partager › Publier : éditeur large, vue étroite, puis lien depuis Statistiques =====
  for (const width of [1440, 390]) {
    const { ctx, page, errors: e } = await open(b, `/demos/${DRAFT}/edit?share=lien`, width);
    const share = page.locator('dialog[open]').first();
    await share.getByRole('button', { name: 'Publier', exact: true }).click();
    await page.locator(GDPR).waitFor({ timeout: 8000 });
    ok(true, `${width} px · Partager › Publier ouvre la fenêtre de publication`);
    errors.push(...e);
    await ctx.close();
  }
  {
    const { ctx, page, errors: e } = await open(b, `/demos/${DRAFT}/analytics`, 1440);
    await page.getByRole('button', { name: 'Partager' }).first().click();
    const share = page.locator('dialog[open]').first();
    const link = share.getByRole('link', { name: 'Publier', exact: true });
    await link.waitFor();
    ok(
      (await link.getAttribute('href'))?.endsWith(`/demos/${DRAFT}/edit?publier=1`),
      'Statistiques › Partager : « Publier » est un lien vers ?publier=1',
    );
    await link.click();
    await page.locator(GDPR).waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    ok(
      !page.url().includes('publier=1'),
      `?publier=1 : la fenêtre s’ouvre, le paramètre quitte l’adresse (${page.url()})`,
    );
    errors.push(...e);
    await ctx.close();
  }

  // Leads et Visiteurs : « Publier » de l'en-tête, lien vers ?publier=1
  for (const [view, tag] of [
    ['leads', 'Leads'],
    ['visitors', 'Visiteurs'],
  ]) {
    const { ctx, page, errors: e } = await open(b, `/demos/${DRAFT}/${view}`, 1440);
    const link = page.getByRole('link', { name: 'Publier', exact: true }).first();
    await link.waitFor();
    const href = await link.getAttribute('href');
    await link.click();
    await page.locator(GDPR).waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    ok(
      !!href?.endsWith(`/demos/${DRAFT}/edit?publier=1`) && !page.url().includes('publier=1'),
      `${tag} : « Publier » mène à ?publier=1, la fenêtre s’ouvre, le paramètre quitte l’adresse`,
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 5. Diffuser, brouillon =====
  {
    const { ctx, page, s, errors: e } = await open(b, `/demos/${DRAFT}/edit?distribute=1`, 1440);
    const dif = page.locator('dialog.dif-dialog[open]');
    const note = dif.locator('.dif-draft');
    await note.waitFor();
    const scorm = dif.getByRole('tab', { name: 'SCORM' });
    ok(
      (await note.innerText()).includes('Publiez la démo pour la diffuser.') &&
        (await note.getByRole('button', { name: 'Publier', exact: true }).count()) === 1 &&
        (await scorm.getAttribute('aria-disabled')) === 'true' &&
        (await scorm.getAttribute('aria-describedby')) ===
          (await note.locator('span[id]').first().getAttribute('id')),
      'Diffuser, brouillon : encart « Publiez la démo pour la diffuser. » avec Publier, canaux inactifs avec la raison',
    );
    // Fermer la fenêtre de publication (Annuler) laisse Diffuser ouvert
    await note.getByRole('button', { name: 'Publier', exact: true }).click();
    const dlg = page.locator(GDPR);
    await dlg.waitFor();
    await dlg.getByRole('button', { name: 'Annuler' }).click();
    await page.waitForTimeout(400);
    ok(
      (await page.locator(GDPR).count()) === 0 && (await dif.count()) === 1,
      'Diffuser : « Annuler » ferme la fenêtre de publication, Diffuser reste ouvert',
    );
    await note.getByRole('button', { name: 'Publier', exact: true }).click();
    await dlg.waitFor();
    for (const c of await dlg.getByRole('checkbox').all()) await c.check();
    await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('dialog.dif-dialog .dif-draft'), null, {
      timeout: 15000,
    });
    ok(
      s.tables.demos.find((d) => d.id === DRAFT).status === 'published' &&
        (await scorm.getAttribute('aria-disabled')) === null,
      'Diffuser : après la publication, encart retiré et canaux actifs',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 6. PLAN-01 à 390 px : limite atteinte =====
  {
    const {
      ctx,
      page,
      errors: e,
    } = await open(b, `/demos/${DRAFT}/edit`, 390, (s) => {
      s.tables.workspaces[0].plan_code = 'free';
      for (let n = 3; n <= 5; n++)
        s.tables.demos.push({
          ...s.tables.demos[0],
          id: `0b5c1f0e-0000-4000-8000-00000000000${n}`,
          title: `Démo publiée ${n}`,
          status: 'published',
        });
    });
    await page.locator('.editor-narrow__acts').getByRole('button', { name: 'Publier', exact: true }).click();
    const dlg = page.locator(GDPR);
    const alert = dlg.locator('.fd-alert--warning');
    await alert.waitFor({ timeout: 5000 });
    // AD-05 (26/12) : « Voir mes démos publiées » à la place d'un « Publier » inactif
    ok(
      (await dlg.getByRole('button', { name: 'Voir mes démos publiées' }).count()) === 1 &&
        (await dlg.getByRole('button', { name: 'Publier', exact: true }).count()) === 0 &&
        (await dlg.getByRole('radio').count()) === 0,
      '390 px · limite atteinte : alerte en tête, « Voir mes démos publiées », ni « Publier » ni choix d’accès',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 7. Chaque « Publier » visible ouvre une fenêtre =====
  const surfaces = [
    { tag: 'éditeur large', route: `/demos/${DRAFT}/edit`, width: 1440 },
    { tag: 'vue étroite', route: `/demos/${DRAFT}/edit`, width: 390 },
    { tag: 'Partager (large)', route: `/demos/${DRAFT}/edit?share=lien`, width: 1440 },
    { tag: 'Partager (étroit)', route: `/demos/${DRAFT}/edit?share=lien`, width: 390 },
    { tag: 'Diffuser', route: `/demos/${DRAFT}/edit?distribute=1`, width: 1440 },
    { tag: 'Statistiques', route: `/demos/${DRAFT}/analytics`, width: 1440 },
    { tag: 'Leads', route: `/demos/${DRAFT}/leads`, width: 1440 },
    { tag: 'Visiteurs', route: `/demos/${DRAFT}/visitors`, width: 1440 },
  ];
  for (const sf of surfaces) {
    let i = 0;
    for (;;) {
      const { ctx, page, errors: e } = await open(b, sf.route, sf.width);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1200);
      // Une fenêtre modale ouverte rend le reste de la page inerte : on ne cherche que dans la fenêtre
      const scope = (await page.locator('dialog[open]').count()) ? page.locator('dialog[open]').last() : page;
      const all = scope.locator('button:visible, a:visible').filter({ hasText: PUBLISH });
      const n = await all.count();
      if (i >= n) {
        ok(n > 0 || i > 0, `${sf.tag} : ${i} « Publier » visible(s), tous essayés`);
        await ctx.close();
        break;
      }
      const label = (await all.nth(i).innerText()).trim();
      await all.nth(i).click();
      const opened = await page
        .locator(GDPR)
        .waitFor({ timeout: 8000 })
        .then(
          () => true,
          () => false,
        );
      ok(opened, `${sf.tag} · « ${label} » ouvre la fenêtre de publication`);
      errors.push(...e);
      await ctx.close();
      i++;
    }
  }

  // ===== 9. « Voir » sur téléphone : l'étape dans l'aperçu, puis retour à la fenêtre =====
  {
    const {
      ctx,
      page,
      s,
      errors: e,
    } = await open(b, `/demos/${DRAFT}/edit`, 390, (st) => {
      const images = st.tables.steps.filter((x) => x.demo_id === DRAFT && x.kind === 'image');
      // Première étape masquée : le rang dans l'aperçu n'est pas celui de l'éditeur
      images[0].options = { ...images[0].options, hidden: true };
      images[1].element_meta = { imported: true };
      st.tables.hotspots = st.tables.hotspots.filter((h) => h.step_id !== images[1].id);
    });
    await page.locator('.editor-narrow__acts').getByRole('button', { name: PUBLISH }).click();
    const dlg = page.locator(GDPR);
    await dlg.waitFor();
    await settled(dlg);
    await dlg.getByRole('radio', { name: /^Avec un mot de passe/ }).check();
    await dlg.getByRole('checkbox').first().check();
    const etat = () =>
      dlg.evaluate((el) =>
        [...el.querySelectorAll('input')].map((i) => `${i.type}:${i.checked}:${i.value}`).join('|'),
      );
    const avant = await etat();
    await dlg.getByRole('button', { name: 'Voir l’étape 2', exact: false }).first().click();
    const apercu = page.locator('dialog[open]').filter({ has: page.locator('iframe') });
    await apercu.waitFor();
    const lecteur = page.frameLocator('dialog[open] iframe');
    await lecteur.locator('.p-count').waitFor();
    const titre = s.tables.steps.filter((x) => x.demo_id === DRAFT && x.kind === 'image')[1].title;
    const vu = await lecteur.locator('body').innerText();
    ok(
      /^1 \//.test(await lecteur.locator('.p-count').innerText()) && vu.includes(titre),
      `390 px · « Voir » : l’étape concernée dans l’aperçu (« ${titre} »)`,
    );
    await page.keyboard.press('Escape');
    await apercu.waitFor({ state: 'detached' }).catch(() => {});
    ok(
      (await dlg.isVisible()) && (await etat()) === avant && /password:true|radio:true/.test(avant),
      '390 px · retour de l’aperçu : fenêtre Publier rouverte, accès et case gardés',
    );
    errors.push(...e);
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
