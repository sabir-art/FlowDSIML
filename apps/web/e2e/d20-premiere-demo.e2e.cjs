/**
 * D20 (docs/ux/specs/d20-premiere-demo-domaine.md 4187021a §5) : la première démo d'un espace naît en accès « Par
 * domaine e-mail » et se publie en un clic. Faux Supabase qui pose l'accès comme le trigger et publie comme la base.
 * Français seulement (D5). Domaines fictifs (.example).
 *  1. adresse en ml-exemple.example : accès par domaine à la création ; fenêtre Publier (PB-01) : « Par domaine
 *     e-mail » cochée, domaine nommé, aucune case, focus sur « Publier » ; liens publics désactivés : les autres accès
 *     sont grisés avec la raison ; publication en un clic, toast, journal { mode, domains } ;
 *  2. « Toute personne avec le lien » : la confirmation apparaît ; publier met l'accès sur le lien ;
 *  3. messagerie grand public : pas d'accès posé, « Toute personne avec le lien » et la ligne d'information ;
 *  4. deux domaines nommés ;
 *  5. deuxième démo : défaut actuel (aucun accès posé) ;
 *  6. 390 px (PUB-02) : depuis la vue étroite, « Publier » ouvre la feuille du bas, en domaine.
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
    const primary = dlg.getByRole('button', { name: 'Publier', exact: true });
    const parDomaine = dlg.getByRole('radio', { name: 'Par domaine e‑mail' });
    const parLien = dlg.getByRole('radio', { name: 'Toute personne avec le lien' });
    ok(
      plain(await dlg.locator('h2').innerText()) === 'Publier « Créer une fiche »' &&
        (await parDomaine.isChecked()) &&
        (await dlg.getByRole('radio').count()) === 3 &&
        (await dlg.getByRole('checkbox').count()) === 0 &&
        (await primary.isEnabled()) &&
        (await primary.evaluate((x) => x === document.activeElement)),
      'accès par domaine : troisième carte, cochée ; aucune case, focus sur « Publier »',
    );
    ok(
      plain(await dlg.innerText()).includes(
        'Seules les adresses @ml-exemple.example peuvent l’ouvrir, après confirmation par e‑mail.',
      ) && (await dlg.getByRole('button', { name: 'Autres réglages d’accès' }).count()) === 1,
      'accès par domaine : le domaine est nommé, « Autres réglages d’accès » présent',
    );
    ok(
      (await parLien.isDisabled()) &&
        (await dlg.getByRole('radio', { name: 'Avec un mot de passe' }).isDisabled()) &&
        (plain(await dlg.innerText()).match(/Liens publics désactivés/g) ?? []).length === 2,
      'liens publics désactivés : lien et mot de passe grisés, avec la raison',
    );
    await axe(page, 'dialog.gdpr-dialog[open]', 'accès par domaine');

    // Publication en un clic
    await primary.click();
    // Lot E (25/12) : la boîte de réussite de Partager dit qui peut ouvrir la démo. Un gluon de mots (U+2060) suit le
    // trait d'union, « @domaine » ne se coupe pas (recette D20)
    const fait = page.locator('.shb-ok');
    await fait.waitFor({ timeout: 30000 });
    ok(
      (await fait.innerText()).replace(/\s+/g, ' ').trim() ===
        'Démo publiée ! Seules les adresses @ml-\u2060exemple.example peuvent l’ouvrir.' &&
        (await page.locator('.toast').count()) === 0,
      `réussite : le domaine est nommé, une seule fois (${await fait.innerText()})`,
    );
    ok(
      (await page.locator('.shl-access small').innerText()) === 'Toute adresse @ml-\u2060exemple.example',
      'carte d’accès : le domaine est nommé',
    );
    const demo = s.tables.demos.find((d) => d.id === FIRST);
    ok(
      demo.status === 'published' && s.lastAck?.mode === 'domain' && !('reviewed' in (s.lastAck || {})),
      `publiée en un clic, journal sans case (${JSON.stringify(s.lastAck)})`,
    );

    // Deuxième démo : défaut actuel
    await createDemo(page, s, SECOND, 'Saisir un rendez-vous');
    ok(
      !s.tables.demo_access.some((a) => a.demo_id === SECOND),
      'deuxième démo (espace qui a publié) : aucun accès posé',
    );

    // Republier la première avec un lien ouvert : la confirmation est demandée, l'accès passe sur le lien
    // Liens publics activés : relu au chargement de l'app
    s.tables.workspaces[0].public_links_enabled = true;
    await page.reload();
    dlg = await openPublish(page, FIRST);
    await dlg.getByRole('radio', { name: 'Toute personne avec le lien' }).check();
    ok(
      (await dlg.getByRole('checkbox').count()) === 1 &&
        (await dlg.getByRole('button', { name: 'Publier', exact: true }).isDisabled()) &&
        s.tables.demo_access.find((a) => a.demo_id === FIRST).mode === 'domain',
      '« Toute personne avec le lien » : une case à cocher ; accès inchangé tant que rien n’est publié',
    );
    await axe(page, 'dialog.gdpr-dialog[open]', 'lien ouvert depuis le domaine');
    await dlg.getByRole('checkbox').check();
    await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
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
    } = await open(b, 'prenom.fictif@gmail.com', undefined, (st) => {
      st.tables.workspaces[0].public_links_enabled = true;
    });
    await createDemo(page, s, FIRST, 'Créer une fiche');
    ok(!s.tables.demo_access.some((a) => a.demo_id === FIRST), 'messagerie grand public : aucun accès posé');
    const dlg = await openPublish(page, FIRST);
    await dlg
      .getByText('Votre adresse est une messagerie grand public', { exact: false })
      .waitFor({ timeout: 5000 });
    ok(
      (await dlg.getByRole('radio', { name: 'Toute personne avec le lien' }).isChecked()) &&
        (await dlg.getByRole('checkbox').count()) === 1 &&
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
      plain(await dlg.innerText()).includes(
        'Seules les adresses @ml-exemple.example et @ml-voisine.example peuvent l’ouvrir, après confirmation par e‑mail.',
      ),
      'deux domaines : tous les deux nommés',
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
      const go = [...d.querySelectorAll('.fd-modal__foot button')].at(-1).getBoundingClientRect();
      return {
        sheet: r.width === innerWidth && Math.round(r.bottom) === innerHeight && r.top > 0,
        go: go.top >= 0 && go.bottom <= innerHeight && go.height >= 44,
      };
    });
    ok(geo.sheet && geo.go, `390 px : feuille du bas, « Publier » visible (${JSON.stringify(geo)})`);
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
