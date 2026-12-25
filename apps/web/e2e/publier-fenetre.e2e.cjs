/**
 * PB-01 (docs/ux/propositions/publier-partager) : l'accès choisi dans la fenêtre Publier.
 *  1. mot de passe : champ sous la carte, 8 caractères au moins ; enregistré AVANT la mise en ligne ;
 *  2. mot de passe refusé par le serveur : rien n'est publié ;
 *  3. mot de passe déjà défini : gardé si le champ reste vide ;
 *  4. « Sur invitation » en cours : troisième carte, cochée, accès inchangé après la publication ;
 *  5. règles de l'espace : un accès interdit est grisé, avec la raison ; le premier permis est coché ;
 *  6. détection non floutée : bilan en attention, déplié d'office, avec « Revoir l'étape » ;
 *  7. 390 × 844 : « Publier » visible sans défiler. axe dans chaque état.
 * Faux Supabase, données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/publier-fenetre.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const PW = 'Phrase-fictive-42';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` (${extra})` : ''}`);
  if (!c) process.exitCode = 1;
};
const plain = (x) =>
  String(x ?? '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (prepare = () => undefined, width = 1440) => {
    const ctx = await themedContext(b, {
      viewport: { width, height: width < 600 ? 844 : 900 },
      locale: 'fr-FR',
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    s.tables.workspaces[0].public_links_enabled = true;
    s.tables.demo_access = [];
    const demo = s.tables.demos[0];
    // Ordre des écritures : le mot de passe et l'accès doivent précéder la publication
    s.ordre = [];
    page.on('request', (r) => {
      const m = /\/rpc\/(set_demo_password|set_demo_access|publish_demo)$/.exec(new URL(r.url()).pathname);
      if (m && r.method() === 'POST') s.ordre.push(m[1]);
    });
    prepare(s, demo);
    await install(page, s);
    await page.goto(`${APP}/#/demos/${demo.id}/edit`);
    const bouton = page.getByRole('button', { name: 'Publier', exact: true }).first();
    await bouton.waitFor();
    await bouton.click();
    const dlg = page.locator('dialog.gdpr-dialog[open]');
    await dlg.waitFor();
    await dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)));
    return {
      page,
      s,
      demo,
      dlg,
      go: dlg.getByRole('button', { name: 'Publier', exact: true }),
      carte: (name) => dlg.getByRole('radio', { name }),
      acces: () => s.tables.demo_access.find((a) => a.demo_id === demo.id),
      publiee: () => page.waitForFunction(() => /published=1/.test(location.hash), null, { timeout: 15000 }),
    };
  };
  const axe = async (page, tag) => {
    const v = (
      await new AxeBuilder({ page })
        .include('dialog.gdpr-dialog[open]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations;
    ok(v.length === 0, `axe : ${tag}`, v.map((x) => x.id).join(', '));
  };
  const shot = async (page, nom) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/publier-${nom}${sfx}.png` });
  };

  // ───────────────────────── 1. Mot de passe ─────────────────────────
  {
    const { page, s, dlg, go, carte, acces, publiee } = await ouvre();
    await carte('Avec un mot de passe').check();
    const champ = dlg.locator('#acc-pw');
    await dlg.getByRole('checkbox').check();
    ok(
      (await go.isDisabled()) &&
        (await go.getAttribute('data-tip')) === 'Le mot de passe doit contenir au moins 8 caractères.',
      'mot de passe vide : « Publier » inactif, avec la raison',
    );
    // Échap ferme la suggestion du champ, pas la fenêtre
    await champ.focus();
    const liste = dlg.getByRole('listbox');
    await liste.waitFor();
    await page.keyboard.press('Escape');
    await liste.waitFor({ state: 'hidden' });
    ok(await dlg.isVisible(), 'Échap ferme la suggestion de mot de passe, la fenêtre reste ouverte');
    await champ.fill('court');
    ok(await go.isDisabled(), 'mot de passe trop court : « Publier » inactif');
    await champ.fill(PW);
    await axe(page, 'mot de passe');
    await shot(page, 'mot-de-passe');
    ok(
      (await go.isEnabled()) && !acces(),
      'mot de passe saisi : « Publier » actif, rien d’enregistré encore',
    );
    await go.click();
    await publiee();
    ok(
      acces()?.mode === 'password' && s.ordre.join(' > ') === 'set_demo_password > publish_demo',
      'mot de passe enregistré avant la mise en ligne',
      s.ordre.join(' > '),
    );
    await page.context().close();
  }

  // ───────────────────────── 2. Mot de passe refusé ─────────────────────────
  {
    const { page, s, demo, dlg, go, carte } = await ouvre();
    await page.route('**/rpc/set_demo_password', (r) =>
      r.fulfill({
        status: 400,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: '{"code":"P0001","message":"PASSWORD_LENGTH"}',
      }),
    );
    await carte('Avec un mot de passe').check();
    await dlg.locator('#acc-pw').fill(PW);
    await dlg.getByRole('checkbox').check();
    await go.click();
    await page.locator('.publish-error').waitFor();
    ok(
      demo.status !== 'published' && !s.ordre.includes('publish_demo'),
      'mot de passe refusé : message, rien n’est publié',
      s.ordre.join(' > '),
    );
    await page.context().close();
  }

  // ───────────────────────── 3. Mot de passe déjà défini ─────────────────────────
  {
    const { page, s, dlg, go, carte, acces, publiee } = await ouvre((st, demo) =>
      st.tables.demo_access.push({
        demo_id: demo.id,
        workspace_id: 'ws-1',
        mode: 'password',
        password: PW,
        password_changed_at: '2026-12-01T09:00:00Z',
        domains: [],
        ask_email: false,
        expires_at: null,
      }),
    );
    ok(await carte('Avec un mot de passe').isChecked(), 'accès actuel coché à l’ouverture');
    await dlg.getByRole('checkbox').check();
    await go.click();
    await publiee();
    ok(
      acces().mode === 'password' && s.ordre.join(' > ') === 'publish_demo',
      'champ laissé vide : mot de passe actuel gardé',
      s.ordre.join(' > '),
    );
    await page.context().close();
  }

  // ───────────────────────── 4. Sur invitation ─────────────────────────
  {
    const { page, s, dlg, go, carte, acces, publiee } = await ouvre((st, demo) =>
      st.tables.demo_access.push({
        demo_id: demo.id,
        workspace_id: 'ws-1',
        mode: 'invite',
        password_changed_at: null,
        domains: [],
        ask_email: false,
        expires_at: null,
      }),
    );
    ok(
      (await dlg.getByRole('radio').count()) === 3 && (await carte('Sur invitation').isChecked()),
      '« Sur invitation » : troisième carte, cochée',
    );
    await dlg.getByRole('checkbox').check();
    await go.click();
    await publiee();
    ok(
      acces().mode === 'invite' && s.ordre.join(' > ') === 'publish_demo',
      '« Sur invitation » : accès inchangé',
      s.ordre.join(' > '),
    );
    await page.context().close();
  }

  // ───────────────────────── 5. Règles de l'espace ─────────────────────────
  {
    const { page, dlg, carte } = await ouvre((st) => {
      st.tables.share_rules = [
        {
          workspace_id: 'ws-1',
          modes: ['password', 'invite', 'domain'],
          max_link_days: null,
          publish_role: 'editor',
          exports_allowed: true,
        },
      ];
    });
    ok(
      (await carte('Toute personne avec le lien').isDisabled()) &&
        (await carte('Avec un mot de passe').isChecked()) &&
        plain(await dlg.innerText()).includes('Désactivé par les règles de l’espace.'),
      'lien interdit par les règles : carte grisée avec la raison, mot de passe coché',
    );
    await axe(page, 'accès interdit');
    await page.context().close();
  }

  // ───────────────────────── 6. Détection non floutée ─────────────────────────
  {
    const { page, dlg } = await ouvre((st, demo) => {
      const step = st.tables.steps.find((x) => x.demo_id === demo.id && x.position === 1);
      step.element_meta = { ...step.element_meta, pii: [{ type: 'email', blurred: false }] };
    });
    ok(
      /1 détection non floutée/.test(plain(await dlg.locator('.gdpr-sum__line').innerText())) &&
        (await dlg.getByRole('button', { name: 'Masquer le détail' }).getAttribute('aria-expanded')) ===
          'true',
      'détection non floutée : bilan en attention, déplié d’office',
    );
    await axe(page, 'bilan déplié');
    await shot(page, 'attention');
    await dlg.getByRole('button', { name: 'Revoir l’étape 2' }).click();
    await dlg.waitFor({ state: 'detached' });
    ok(
      (await page.locator('.canvas-head, .canvas-top, main').first().innerText()).includes('Étape 2'),
      '« Revoir l’étape 2 » ferme la fenêtre et ouvre l’étape',
    );
    await page.context().close();
  }

  // ───────────────────────── 7. 390 px ─────────────────────────
  {
    const { page, dlg, go } = await ouvre((st, demo) => {
      // Rien à compléter : chaque étape a sa bulle
      const avec = new Set(st.tables.hotspots.map((h) => h.step_id));
      st.tables.steps = st.tables.steps.filter((x) => x.demo_id !== demo.id || avec.has(x.id));
    }, 390);
    const g = await dlg.evaluate((d) => {
      const r = d.getBoundingClientRect();
      const body = d.querySelector('.fd-modal__body');
      return {
        bas: Math.round(r.bottom) === innerHeight,
        large: r.width === innerWidth,
        defile: body.scrollHeight > body.clientHeight + 1,
      };
    });
    const r = await go.boundingBox();
    ok(
      g.bas && g.large && !g.defile && r.y + r.height <= 844 && r.width > 300,
      '390 px : feuille du bas, tout visible sans défiler, « Publier » en pleine largeur',
      JSON.stringify({ ...g, r }),
    );
    await axe(page, '390 px');
    await shot(page, '390');
    await page.context().close();
  }

  ok(errors.length === 0, 'aucune erreur de page', errors.join(' | '));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
