/**
 * Lot « Nouvel utilisateur » (docs/ux/audit/nouvel-utilisateur-app-2026-12-27) : inscription (N-01, N-04), nom de l'espace
 * et sortie de l'assistant (N-05, N-06), titre d'une nouvelle démo (N-07), images importées à vérifier avant de publier par
 * domaine (N-02). L'adresse repliée dans Partager (N-03) : adresse-demo et partager-lien. Données fictives.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/nouvel-utilisateur.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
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
  const ouvre = async (state, route) => {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    await p.goto(`${APP}/#${route}`);
    return p;
  };
  const axe = async (p, quoi) => {
    const r = await new AxeBuilder({ page: p }).analyze();
    ok(
      !r.violations.length,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0].target}`)})`,
    );
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/nouvel-${nom}${sfx}.png` });
  };

  // ===== N-04, N-01 : inscription =====
  {
    const p = await ouvre(Object.assign(seed(), { signedOut: true }), '/signup');
    const titre = p.getByRole('heading', { level: 1 });
    ok((await titre.innerText()) === 'Créez votre compte', 'inscription : titre « Créez votre compte »');
    await p.locator('form button[type=submit]').click();
    const err = p.locator('#password-error');
    await err.waitFor();
    ok(
      plat(await err.innerText()) === 'Saisissez un mot de passe.',
      `mot de passe vide : « ${plat(await err.innerText())} »`,
    );
    ok(
      (await p.locator('#password-rules .is-failed').count()) === 0,
      'mot de passe vide : aucune règle en rouge',
    );
    ok(
      (await p.locator('#password').getAttribute('aria-invalid')) === 'true',
      'le champ est signalé invalide',
    );
    await photo(p, 'inscription-vide');
    await p.fill('#password', 'court');
    ok((await err.count()) === 0, 'à la saisie : la phrase disparaît');
    await p.fill('#name', 'Camille Martin');
    await p.fill('#email', 'camille@acme.example');
    await p.getByRole('checkbox').check();
    await p.locator('form button[type=submit]').click();
    await p.locator('#password-rules .is-failed').first().waitFor();
    ok(true, 'mot de passe trop court : les règles manquantes passent en rouge, comme avant');
    await p.fill('#password', 'Tournesol-Bleu-47!');
    await p.locator('form button[type=submit]').click();
    await p.locator('.auth-sent').waitFor();
    ok(
      (await titre.innerText()) === 'Vérifiez votre boîte mail',
      'envoyée : le titre devient « Vérifiez votre boîte mail »',
    );
    await jusqua(() => p.evaluate(() => document.activeElement?.tagName === 'H1')).catch(() => {});
    ok(await titre.evaluate((e) => e === document.activeElement), 'le focus va sur ce titre');
    ok((await p.getByText('Vérifiez votre boîte mail').count()) === 1, 'le titre n’est dit qu’une fois');
    await photo(p, 'inscription-envoyee');
    await axe(p, 'inscription envoyée');
    await p.getByRole('button', { name: 'Modifier l’adresse' }).click();
    await p.locator('#email').waitFor();
    ok(
      (await titre.innerText()) === 'Créez votre compte',
      '« Modifier l’adresse » : le formulaire et son titre reviennent',
    );
    await p.context().close();
  }

  // ===== N-06, N-05 : assistant =====
  const neuf = (email) => {
    const s = seed();
    s.user = { ...s.user, email };
    s.tables.workspaces = [];
    s.tables.members = [];
    return s;
  };
  for (const [email, nom] of [
    ['camille@acme-formation.example', 'Acme Formation'],
    ['prenom.fictif@gmail.com', ''],
  ]) {
    const p = await ouvre(neuf(email), '/onboarding');
    await p.getByRole('button', { name: 'Continuer' }).click();
    const champ = p.getByLabel('Nom de l’espace');
    await champ.waitFor();
    ok((await champ.inputValue()) === nom, `${email} : nom proposé « ${await champ.inputValue()} »`);
    if (nom) {
      await champ.fill('Camille Conseil');
      await p.getByRole('button', { name: 'Continuer' }).click();
      await p.getByRole('heading', { name: 'À quoi servira TutoClick ?' }).waitFor();
      await p.getByRole('button', { name: 'Continuer' }).click();
      await p.getByRole('button', { name: 'Continuer sans importer' }).click();
      const sortie = p.getByRole('button', { name: 'Ouvrir mon espace' });
      await sortie.waitFor();
      const [r, s] = [
        await p.getByRole('button', { name: 'Étape précédente' }).boundingBox(),
        await sortie.boundingBox(),
      ];
      ok(
        /\bfd-btn\b/.test(await sortie.getAttribute('class')) &&
          s.x > r.x &&
          Math.abs(s.y + s.height / 2 - r.y - r.height / 2) < 2,
        'dernière étape : « Ouvrir mon espace » en bouton, à droite de « Étape précédente »',
      );
      await photo(p, 'assistant-fin');
    }
    await p.context().close();
  }
  {
    const state = neuf('camille@acme.example');
    const p = await ouvre(state, '/onboarding');
    await p.getByRole('button', { name: 'Passer' }).click();
    await jusqua(() => state.tables.workspaces.length === 1);
    ok(
      !/^Acme/.test(state.tables.workspaces[0].name),
      `« Passer » dès l’étape 1 : nom jamais vu, pas imposé (${state.tables.workspaces[0].name})`,
    );
    await p.context().close();
  }

  // ===== N-07 : titre d'une nouvelle démo =====
  {
    const p = await ouvre(seed(), '/?new=1');
    const dlg = p.locator('dialog[open]');
    await dlg.waitFor();
    if (!(await dlg.getByLabel('Titre de la démo (facultatif)').count()))
      await dlg.getByRole('button', { name: /^Continuer|^Suivant/ }).click();
    const champ = dlg.getByLabel('Titre de la démo (facultatif)', { exact: true });
    await champ.waitFor();
    ok(
      (await champ.getAttribute('placeholder')) === 'Créer un contact' &&
        (await champ.evaluate(
          (e) => document.getElementById(e.getAttribute('aria-describedby'))?.textContent,
        )) === 'Le titre que verront vos visiteurs. Vous pourrez le changer.',
      'nouvelle démo : aide et exemple du titre',
    );
    await photo(p, 'titre-demo');
    await p.context().close();
  }

  // ===== N-02 : images importées, accès par domaine =====
  {
    const state = seed();
    const T = state.tables;
    const demo = T.demos.find((d) => d.id === DEMO);
    T.demo_access.push({
      demo_id: DEMO,
      workspace_id: demo.workspace_id,
      mode: 'domain',
      domains: ['acme.example'],
      password_changed_at: null,
      ask_email: false,
      expires_at: null,
    });
    const images = T.steps.filter((s) => s.demo_id === DEMO && s.kind === 'image');
    const p = await ouvre(state, `/demos/${DEMO}/edit`);
    await p.waitForSelector('.canvas-frame img');
    const dlg = p.locator('dialog.gdpr-dialog[open]');
    const publier = async () => {
      await p
        .locator('.ed-bar')
        .getByRole('button', { name: /^Publier/ })
        .click();
      await dlg.waitFor();
    };
    const caseImg = dlg.getByRole('checkbox', {
      name: 'J’ai vérifié les images importées : aucune donnée personnelle n’y reste visible.',
    });
    const go = dlg.getByRole('button', { name: /^Publier/ }).last();
    const inactif = async () =>
      (await go.isDisabled()) || (await go.getAttribute('aria-disabled')) === 'true';
    await publier();
    ok(
      (await caseImg.count()) === 0 && !(await inactif()),
      'aucune image importée : pas de case, un clic suffit (D20)',
    );
    await p.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached' }).catch(() => {});

    for (const s of images) s.element_meta = { imported: true };
    if (images[1]) images[1].options = { ...images[1].options, hidden: true };
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    await publier();
    await caseImg.waitFor();
    ok(await inactif(), 'image importée jamais vérifiée : la case revient, « Publier » bloqué');
    await photo(p, 'publier-images');
    await axe(p, 'fenêtre Publier avec la case');
    await caseImg.check();
    ok(!(await inactif()), 'case cochée : « Publier » actif');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(900);
    ok(!images.some((s) => s.element_meta.verifiedAt), 'fermée sans publier : rien n’est marqué');
    await publier();
    ok(!(await caseImg.isChecked()), 'rouverte : à cocher de nouveau');
    await caseImg.check();
    // Mise en ligne : dernière demande de la publication
    const enLigne = p.waitForResponse((r) => r.url().includes('/rpc/finalize_publication') && r.ok());
    await go.click();
    await enLigne;
    const etape = (x) => T.steps.find((s) => s.id === x.id).element_meta;
    await jusqua(() => demo.status === 'published' && !!etape(images[0]).verifiedAt).catch(() => {});
    ok(
      demo.status === 'published' && !!etape(images[0]).verifiedAt,
      'publiée : l’image est marquée vérifiée',
    );
    if (images[1]) ok(!etape(images[1]).verifiedAt, 'étape masquée : pas publiée, pas marquée');
    // La publication finit par l'ouverture de la fenêtre Partager : recharger avant la rouvrirait par-dessus l'éditeur
    const partager = p.locator('dialog.shd-dialog[open]');
    await partager.waitFor();
    ok(true, 'publiée : la fenêtre Partager s’ouvre');
    await p.keyboard.press('Escape');
    await partager.waitFor({ state: 'detached' });
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    await publier();
    ok((await caseImg.count()) === 0, 'republier : la case ne revient pas tant qu’aucune image ne change');
    await p.keyboard.press('Escape');
    T.steps.find((s) => s.id === images[0].id).element_meta = { imported: true };
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    await publier();
    ok((await caseImg.count()) === 1, 'nouvelle image importée : la case revient');
    // Les autres accès gardent leur case habituelle, et elle seule
    await dlg.getByRole('radio', { name: /^Toute personne/ }).check();
    ok(
      (await caseImg.count()) === 0 &&
        (await dlg.getByRole('checkbox', { name: /^J’ai relu/ }).count()) === 1,
      'autre accès : la case habituelle seule',
    );
    await p.context().close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
