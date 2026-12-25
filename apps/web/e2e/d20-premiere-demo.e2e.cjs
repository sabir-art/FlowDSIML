/**
 * D20 (docs/ux/specs/d20-premiere-demo-domaine.md 4187021a §5) : la première démo d'un espace naît en accès « Par
 * domaine e-mail » et se publie en un clic. Faux Supabase qui pose l'accès comme le trigger et publie comme la base.
 * Français seulement (D5). Domaines fictifs (.example).
 *  1. adresse en ml-exemple.example : accès par domaine à la création ; fenêtre « Publier pour les adresses
 *     @ml-exemple.example ? » sans case, focus sur « Publier pour @ml-exemple.example » ; liens publics désactivés
 *     sans effet ; publication en un clic, toast, journal { mode, domains } ;
 *  2. « Rendre publique » : fenêtre publique avec ses deux cases et « Revenir à l’accès @… » ; publier en public met
 *     l'accès sur le lien ;
 *  3. messagerie grand public : pas d'accès posé, fenêtre publique avec la ligne d'information ;
 *  4. deux domaines : titre, texte et bouton au pluriel ;
 *  5. deuxième démo : défaut actuel (aucun accès posé) ;
 *  6. 390 px (PUB-02) : depuis la vue étroite, « Publier » ouvre la fenêtre en domaine, en plein écran ;
 *     « @ml-exemple.example » d'un seul tenant dans le titre et le bouton.
 *  axe vert sur la fenêtre, dans ses deux cas.
 * Usage : serveurs lancés (e2e/README.md), puis [THEME=dark] node e2e/d20-premiere-demo.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed, HOST } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const FIRST = 'd2000000-0000-4000-8000-000000000001';
const SECOND = 'd2000000-0000-4000-8000-000000000002';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l} (${THEME})`);
  if (!c) process.exitCode = 1;
};
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const axe = async (page, include, tag) => {
  const r = await new AxeBuilder({ page }).include(include).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  ok(bad.length === 0, `axe ${tag} (${bad.map((v) => v.id).join(', ')})`);
};
/** Fenêtre posée : fin du fondu d'ouverture (MOTION-01) avant de mesurer. */
const settled = (dlg) =>
  dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)));

/**
 * Espace qui n'a jamais publié (la démo publiée du jeu de départ est retirée), liens publics désactivés,
 * adresse `email`. La première démo est créée par l'API (comme l'app), ses étapes ajoutées ensuite.
 */
async function open(b, email, viewport = { width: 1440, height: 900 }, prepare) {
  const ctx = await themedContext(b, { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  s.user.email = email;
  s.tables.demos = s.tables.demos.filter((d) => d.status !== 'published');
  s.tables.workspaces[0].public_links_enabled = false;
  prepare?.(s);
  await install(page, s);
  await page.goto(`${APP}/#/demos`);
  await page.waitForLoadState('networkidle');
  return { ctx, page, s, errors };
}
/** Démo créée par l'API REST (le faux service y applique le trigger D20), avec deux étapes. */
async function createDemo(page, s, id, title) {
  await page.evaluate(
    async ({ host, id, title }) => {
      const r = await fetch(`${host}/rest/v1/demos`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', prefer: 'return=representation' },
        body: JSON.stringify({ id, workspace_id: 'ws-1', title, created_by: 'u-alice' }),
      });
      if (!r.ok) throw new Error(`création : ${r.status}`);
    },
    { host: HOST, id, title },
  );
  const base = s.tables.steps.filter((x) => x.demo_id === s.tables.demos[0].id).slice(0, 2);
  for (const [i, st] of base.entries())
    s.tables.steps.push({ ...st, id: `${id.slice(-4)}-s${i}`, demo_id: id, position: i });
}
async function openPublish(page, id) {
  await page.goto(`${APP}/#/demos/${id}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page
    .locator('.ed-bar')
    .getByRole('button', { name: /^Publier/ })
    .first()
    .click();
  const dlg = page.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  await settled(dlg);
  return dlg;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== 1, 2 et 5. Adresse en ml-exemple.example =====
  {
    const { ctx, page, s, errors: e } = await open(b, 'camille@ml-exemple.example');
    await createDemo(page, s, FIRST, 'Créer une fiche');
    const acc = s.tables.demo_access.find((a) => a.demo_id === FIRST);
    ok(
      acc?.mode === 'domain' && JSON.stringify(acc.domains) === '["ml-exemple.example"]',
      `première démo : accès par domaine ml-exemple.example à la création (${JSON.stringify(acc)})`,
    );
    let dlg = await openPublish(page, FIRST);
    const primary = dlg.getByRole('button', { name: 'Publier pour @ml-exemple.example', exact: true });
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Publier pour les adresses @ml-exemple.example ?' &&
        (await dlg.getByRole('checkbox').count()) === 0 &&
        (await primary.count()) === 1 &&
        (await primary.evaluate((x) => x === document.activeElement)),
      'fenêtre domaine : titre, aucune case, focus sur « Publier pour @ml-exemple.example »',
    );
    ok(
      plain(await dlg.innerText()).includes(
        'Seules les personnes qui confirment une adresse en @ml-exemple.example pourront voir la démo : elles reçoivent un lien par e-mail. L’aperçu de l’éditeur reste ouvert aux membres de l’espace.',
      ) &&
        !plain(await dlg.innerText()).includes('Les liens publics sont désactivés') &&
        (await dlg.getByRole('button', { name: 'Rendre publique' }).count()) === 1 &&
        (await dlg.getByRole('button', { name: 'Autres réglages d’accès' }).count()) === 1,
      'fenêtre domaine : explication, « Rendre publique », « Autres réglages d’accès », liens publics désactivés sans effet',
    );
    await axe(page, 'dialog.gdpr-dialog[open]', 'fenêtre domaine');

    // « Rendre publique », puis retour
    await dlg.getByRole('button', { name: 'Rendre publique' }).click();
    const back = dlg.getByRole('button', { name: 'Revenir à l’accès @ml-exemple.example' });
    await back.waitFor();
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Liens publics désactivés' &&
        (await back.evaluate((x) => x === document.activeElement)),
      '« Rendre publique », liens publics désactivés : la fenêtre publique actuelle, focus sur « Revenir à l’accès… »',
    );
    await back.click();
    await dlg.getByRole('button', { name: 'Publier pour @ml-exemple.example' }).waitFor();
    ok(
      s.tables.demo_access.find((a) => a.demo_id === FIRST).mode === 'domain' &&
        (await dlg
          .getByRole('button', { name: 'Rendre publique' })
          .evaluate((x) => x === document.activeElement)),
      '« Revenir à l’accès @ml-exemple.example » : retour à la fenêtre domaine, accès inchangé, focus sur « Rendre publique »',
    );

    // Publication en un clic
    await dlg.getByRole('button', { name: 'Publier pour @ml-exemple.example' }).click();
    // Recette D20 (P3) : un gluon de mots (U+2060) suit le trait d'union, « @domaine » ne se coupe pas
    const toast = page.locator('[role="status"]', {
      hasText: 'Démo publiée pour les adresses @ml-\u2060exemple.example.',
    });
    // Message bref : lu dès qu'il paraît, sans attendre que la page Partager ait fini de charger
    await toast.attendreBrut({ timeout: 30000 });
    const demo = s.tables.demos.find((d) => d.id === FIRST);
    ok(
      demo.status === 'published' && s.lastAck?.mode === 'domain' && !('reviewed' in (s.lastAck || {})),
      `publiée en un clic, toast, journal sans case (${JSON.stringify(s.lastAck)})`,
    );

    // Deuxième démo : défaut actuel
    await createDemo(page, s, SECOND, 'Saisir un rendez-vous');
    ok(
      !s.tables.demo_access.some((a) => a.demo_id === SECOND),
      'deuxième démo (espace qui a publié) : aucun accès posé',
    );

    // Republier la première en public : « Rendre publique », deux cases, accès sur le lien
    // Liens publics activés : relu au chargement de l'app
    s.tables.workspaces[0].public_links_enabled = true;
    await page.reload();
    dlg = await openPublish(page, FIRST);
    await dlg.getByRole('button', { name: 'Rendre publique' }).click();
    await dlg.getByRole('checkbox').first().waitFor();
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Publier en accès public ?' &&
        (await dlg.getByRole('checkbox').count()) === 2 &&
        (await dlg.getByRole('button', { name: 'Revenir à l’accès @ml-exemple.example' }).count()) === 1,
      '« Rendre publique » : fenêtre publique, deux cases, « Revenir à l’accès @ml-exemple.example »',
    );
    await axe(page, 'dialog.gdpr-dialog[open]', 'fenêtre publique depuis le domaine');
    for (const c of await dlg.getByRole('checkbox').all()) await c.check();
    await dlg
      .getByRole('button', { name: /^Publier/ })
      .last()
      .click();
    await page.waitForFunction(() => !document.querySelector('dialog.gdpr-dialog[open]'));
    await page.waitForTimeout(800);
    ok(
      s.tables.demo_access.find((a) => a.demo_id === FIRST)?.mode === 'link' && s.lastAck?.reviewed === true,
      'publier en public : accès « Toute personne avec le lien », cases journalisées',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 3. Messagerie grand public =====
  {
    const {
      ctx,
      page,
      s,
      errors: e,
    } = await open(b, 'camille@gmail.com', undefined, (st) => {
      st.tables.workspaces[0].public_links_enabled = true;
    });
    await createDemo(page, s, FIRST, 'Créer une fiche');
    ok(!s.tables.demo_access.some((a) => a.demo_id === FIRST), 'messagerie grand public : aucun accès posé');
    const dlg = await openPublish(page, FIRST);
    await dlg
      .getByText('Votre adresse est une messagerie grand public', { exact: false })
      .waitFor({ timeout: 5000 });
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Publier en accès public ?' &&
        (await dlg.getByRole('checkbox').count()) === 2 &&
        plain(await dlg.innerText()).includes(
          'Votre adresse est une messagerie grand public : la démo ne peut pas être réservée à un domaine. Ajoutez le domaine de votre structure dans Partager › Accès, ou publiez en accès public.',
        ),
      'messagerie grand public : fenêtre publique avec la ligne d’information',
    );
    await axe(page, 'dialog.gdpr-dialog[open]', 'fenêtre publique, messagerie grand public');
    errors.push(...e);
    await ctx.close();
  }

  // ===== 4. Deux domaines =====
  {
    const { ctx, page, s, errors: e } = await open(b, 'camille@ml-exemple.example');
    await createDemo(page, s, FIRST, 'Créer une fiche');
    s.tables.demo_access.find((a) => a.demo_id === FIRST).domains = [
      'ml-exemple.example',
      'ml-voisine.example',
    ];
    const dlg = await openPublish(page, FIRST);
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Publier pour vos domaines e-mail ?' &&
        plain(await dlg.innerText()).includes(
          'Seules les personnes qui confirment une adresse de vos domaines (ml-exemple.example et ml-voisine.example) pourront voir la démo',
        ) &&
        (await dlg.getByRole('button', { name: 'Publier pour vos domaines', exact: true }).count()) === 1,
      'deux domaines : titre, texte et bouton au pluriel',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 6. 390 px : vue étroite (PUB-02), « Publier » ouvre la fenêtre en domaine =====
  {
    const {
      ctx,
      page,
      s,
      errors: e,
    } = await open(b, 'camille@ml-exemple.example', { width: 390, height: 844 });
    await createDemo(page, s, FIRST, 'Créer une fiche');
    await page.goto(`${APP}/#/demos/${FIRST}/edit`);
    const acts = page.locator('.editor-narrow__acts');
    await acts.getByRole('button', { name: 'Publier', exact: true }).click();
    const dlg = page.locator('dialog.gdpr-dialog[open]');
    await dlg.waitFor();
    await settled(dlg);
    const geo = await dlg.evaluate((d) => {
      const r = d.getBoundingClientRect();
      const one = (sel) => {
        const el = d.querySelector(sel);
        return !!el && el.getClientRects().length === 1;
      };
      return {
        full: r.width === innerWidth && r.height === innerHeight,
        title: one('h2 .gdpr-dom'),
        cta: one('.gdpr-actions .gdpr-dom'),
        // Recette 8826e2a2 : le domaine n'est pas un élément à part du bouton (l'écart du bouton faisait un double espace)
        single: !d.querySelector('.gdpr-actions .gdpr-dom')?.parentElement?.classList.contains('fd-btn'),
      };
    });
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Publier pour les adresses @ml-exemple.example ?' &&
        geo.full &&
        geo.title &&
        geo.cta &&
        geo.single,
      `390 px : fenêtre domaine en plein écran, « @ml-exemple.example » d’un seul tenant (${JSON.stringify(geo)})`,
    );
    await axe(page, 'dialog.gdpr-dialog[open]', 'fenêtre domaine, 390 px');
    errors.push(...e);
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
