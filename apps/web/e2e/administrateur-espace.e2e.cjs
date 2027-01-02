/**
 * Passage administrateur d'espace (docs/ux/audit/passage-administrateur-2026-12-26). Données fictives.
 *  AD-01 : « Supprimer l'espace » propose d'exporter les leads, démos en corbeille comprises ; sans lead, rien ;
 *  AD-02 : une phrase qui compte aussi les membres ;
 *  AD-03 : « Retirer un membre » : le nombre de ses démos (0, 1, plusieurs), et la phrase générale s'il n'est pas lu ;
 *  AD-04 : Équipe à 390 px, rôle dans chaque ligne, invitations comprises ; à 1440 px, dans sa colonne seulement.
 *  AD-09 : transférer la propriété (qui la voit, saisie du nom, envoi, échec, résultat), à 1440 et 390 px.
 *  AD-06 : « Publiées · 3 sur 3 » quand l'offre fixe une limite ;
 *  AD-07 : Analytics à 390 px, fondu des onglets et « Exporter » sur la ligne de « Filtres » ;
 *  AD-08 : « Remise à zéro le 1er … », le mois suivant, à l'ouest de Greenwich aussi.
 * AD-05 : plan-01.e2e.cjs. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/administrateur-espace.e2e.cjs
 */
const fs = require('node:fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plain = (x) =>
  String(x ?? '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (route, prepare, width = 1440, options = {}) => {
    const ctx = await themedContext(b, {
      viewport: { width, height: 900 },
      locale: 'fr-FR',
      acceptDownloads: true,
      ...options,
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    const bob = { workspace_id: 'ws-1', user_id: 'u-bob', role: 'editor', created_at: '' };
    s.tables.members = s.tables.members.filter((m) => m.user_id !== 'u-bob').concat(bob);
    s.memberDirectory = {
      ...s.memberDirectory,
      'u-bob': { email: 'bob@acme.example', full_name: 'Bob Martin' },
    };
    prepare?.(s);
    await install(page, s);
    await page.goto(`${APP}/#${route}`);
    return { ctx, page, s };
  };
  const shot = async (page, nom) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/admin-${nom}${sfx}.png` });
  };
  const pose = (dlg) =>
    dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)));

  // ───────────────────────── AD-01 et AD-02 : supprimer l'espace ─────────────────────────
  const suppression = async (leads, width) => {
    const o = await ouvre(
      '/settings/workspace',
      (s) => {
        s.tables.demos.push({
          ...s.tables.demos[0],
          id: '0b5c1f0e-0000-4000-8000-0000000000dd',
          title: 'Démo en corbeille',
          deleted_at: new Date().toISOString(),
        });
        s.tables.leads = leads;
      },
      width,
    );
    await o.page.calme();
    await o.page.getByRole('button', { name: /Supprimer l’espace/ }).click();
    const dlg = o.page.locator('dialog[open]');
    await dlg.waitFor();
    await pose(dlg);
    return { ...o, dlg };
  };
  const lead = (n, demo_id, fields) => ({
    id: `l${n}`,
    workspace_id: 'ws-1',
    demo_id,
    email: `prospect${n}@globex.example`,
    fields,
    consent: true,
    created_at: `2026-0${n}-01T10:00:00Z`,
  });
  {
    const demo = seed().tables.demos[0].id;
    const { ctx, page, dlg } = await suppression([
      lead(1, demo, { company: 'Globex; SA', poste: 'Chef de projet' }),
      lead(2, '0b5c1f0e-0000-4000-8000-0000000000dd', { company: 'Initech' }),
    ]);
    const texte = plain(await dlg.locator('.dialog-body').innerText());
    ok(
      /^Cette action est définitive et supprime 2 démos, leurs statistiques et 2 leads\. Les 2 membres perdent l’accès\./.test(
        texte,
      ) && /Gardez une copie : Exporter les leads \(CSV\)$/.test(texte),
      `une phrase, puis « Exporter les leads » (${texte})`,
    );
    const bouton = dlg.getByRole('button', { name: 'Exporter les leads (CSV)' });
    const [fichier] = await Promise.all([page.waitForEvent('download'), bouton.click()]);
    const csv = fs.readFileSync(await fichier.path(), 'utf8');
    ok(
      fichier.suggestedFilename() === 'leads.csv' &&
        csv.includes('prospect1@globex.example') &&
        csv.includes('prospect2@globex.example') &&
        csv.includes('Chef de projet') &&
        /company/.test(csv.split('\r\n')[0]),
      `CSV : tous les leads, corbeille comprise, avec leurs champs (${csv.split('\r\n')[0]})`,
    );
    ok(
      (await dlg.count()) === 1 &&
        plain(await dlg.getByRole('status').first().innerText()) === 'Leads exportés.',
      'la fenêtre reste ouverte et le dit',
    );
    ok(
      await dlg.getByRole('button', { name: 'Supprimer définitivement' }).isDisabled(),
      'la suppression attend toujours le nom de l’espace',
    );
    await shot(page, 'suppression');
    const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);
    await ctx.close();
  }
  {
    const { ctx, dlg } = await suppression([]);
    const texte = plain(await dlg.locator('.dialog-body').innerText());
    ok(
      texte ===
        'Cette action est définitive et supprime 2 démos et leurs statistiques. Les 2 membres perdent l’accès.',
      `sans lead : pas d’export (${texte})`,
    );
    await ctx.close();
  }

  {
    // Clic avant l'arrivée des nombres : la fenêtre les attend, elle ne s'ouvre jamais sans l'export des leads
    const demo = seed().tables.demos[0].id;
    const { ctx, page, s } = await ouvre(
      '/settings/workspace',
      (x) => (x.tables.leads = [lead(1, demo, {})]),
    );
    await page.calme();
    let laisse;
    const porte = new Promise((r) => (laisse = r));
    let lues = 0;
    await page.route(/\/rpc\/workspace_delete_summary/, async (route) => {
      lues++;
      await porte;
      await route.fallback();
    });
    await page.reload();
    const bouton = page.getByRole('button', { name: /Supprimer l’espace/ });
    await bouton.click();
    ok(
      await jusqua(async () => (await bouton.getAttribute('aria-busy')) === 'true'),
      'nombres en route : bouton occupé',
    );
    ok((await page.locator('dialog[open]').count()) === 0, 'nombres en route : pas encore de fenêtre');
    // Un lead arrivé depuis l'ouverture de la page compte aussi
    s.tables.leads.push(lead(2, demo, {}));
    laisse();
    const dlg = page.locator('dialog[open]');
    await dlg.waitFor();
    const texte = plain(await dlg.locator('.dialog-body').innerText());
    ok(
      lues >= 2 && /et 2 leads\./.test(texte) && /Exporter les leads \(CSV\)$/.test(texte),
      `nombres relus au clic, export proposé (${texte})`,
    );
    await dlg.getByRole('button', { name: 'Annuler' }).click();
    await dlg.waitFor({ state: 'detached' });
    ok(await bouton.evaluate((el) => el === document.activeElement), 'Annuler : le focus revient au bouton');

    // Nombres illisibles : phrase générale, et l'export reste proposé
    await page.route(/\/rpc\/workspace_delete_summary/, (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"panne"}' }),
    );
    await bouton.click();
    await dlg.waitFor();
    const general = plain(await dlg.locator('.dialog-body').innerText());
    ok(
      /^Cette action est définitive\. Supprimer l’espace efface ses démos, leurs statistiques et leurs leads\. Les membres perdent l’accès\./.test(
        general,
      ) && /Exporter les leads \(CSV\)$/.test(general),
      `nombres illisibles : phrase générale et export (${general})`,
    );
    await ctx.close();
  }

  // ───────────────────────── AD-03 : retirer un membre ─────────────────────────
  for (const [n, attendu] of [
    [0, 'Bob perdra l’accès à l’espace.'],
    [1, 'Bob perdra l’accès à l’espace. Sa démo reste dans l’espace, sans changement.'],
    [3, 'Bob perdra l’accès à l’espace. Ses 3 démos restent dans l’espace, sans changement.'],
    [
      'échec',
      'Bob perdra l’accès à l’espace. Les démos créées par Bob restent dans l’espace, sans changement.',
    ],
  ]) {
    const { ctx, page } = await ouvre('/settings/members', (s) => {
      for (let i = 0; i < Number(n) || 0; i++)
        s.tables.demos.push({
          ...s.tables.demos[0],
          id: `0b5c1f0e-0000-4000-8000-0000000000e${i}`,
          created_by: 'u-bob',
        });
    });
    if (n === 'échec')
      await page.route(/\/rest\/v1\/demos\?.*created_by=eq\.u-bob/, (r) =>
        r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 500, body: '' }),
      );
    await page.getByRole('button', { name: 'Actions pour Bob Martin' }).click();
    await page.getByRole('menuitem', { name: 'Retirer de l’espace' }).click();
    const corps = page.locator('dialog[open] .dialog-body');
    await corps.waitFor();
    ok(
      plain(await corps.innerText()) === attendu,
      `retirer un membre, ${n} démo(s) : ${plain(await corps.innerText())}`,
    );
    await ctx.close();
  }

  // ───────────────────────── AD-04 : le rôle à 390 px ─────────────────────────
  for (const width of [390, 1440]) {
    const { ctx, page } = await ouvre(
      '/settings/members',
      (s) => {
        s.tables.invitations.push({
          id: 'inv-1',
          workspace_id: 'ws-1',
          email: 'nina.une-adresse-assez-longue@globex.example',
          role: 'viewer',
          token: '00000000-0000-4000-8000-000000000011',
          invited_by: 'u-alice',
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 10 * 86400_000).toISOString(),
          accepted_at: null,
          sent_at: new Date().toISOString(),
        });
      },
      width,
    );
    const bob = page.locator('tr', { hasText: 'Bob Martin' });
    const inv = page.locator('tr[data-invite="inv-1"]');
    await inv.waitFor();
    const [tb, ti] = [plain(await bob.innerText()), plain(await inv.innerText())];
    if (width === 390) {
      ok(/Bob Martin Éditeur/.test(tb), `390 px, membre : le rôle sous le nom (${tb})`);
      ok(/Lecteur · expire le \d/.test(ti), `390 px, invitation : rôle et expiration (${ti})`);
      ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        '390 px : pas de défilement horizontal',
      );
      await shot(page, 'equipe-390');
      const axe = await new AxeBuilder({ page }).include('.st-team').analyze();
      ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);
    } else
      ok(
        (tb.match(/Éditeur/g) || []).length === 1 &&
          (ti.match(/Lecteur/g) || []).length === 1 &&
          /Expire le \d/.test(ti),
        `1440 px : le rôle dans sa colonne seulement (${tb} | ${ti})`,
      );
    await ctx.close();
  }

  // ───────────────────────── AD-09 : transférer la propriété ─────────────────────────
  // Alice propriétaire, Bruno éditeur, Chloé administratrice ; `moi` : rôle de la personne connectée
  const equipe = (moi) => (s) => {
    const m = (user_id, role) => ({ workspace_id: 'ws-1', user_id, role, created_at: '' });
    s.tables.members.find((x) => x.user_id === s.user.id).role = moi;
    s.tables.members = s.tables.members
      .filter((x) => x.user_id === s.user.id)
      .concat(m('u-bruno', 'editor'), m('u-chloe', 'admin'));
    if (moi !== 'owner') s.tables.members.push(m('u-patron', 'owner'));
    s.memberDirectory = {
      'u-bruno': { email: 'bruno@acme.example', full_name: 'Bruno Petit' },
      'u-chloe': { email: 'chloe@acme.example', full_name: 'Chloé Roux' },
      'u-patron': { email: 'paul@acme.example', full_name: 'Paul Morel' },
    };
    s.tables.invitations.push({
      id: 'inv-9',
      workspace_id: 'ws-1',
      email: 'nina@globex.example',
      role: 'admin',
      token: '00000000-0000-4000-8000-000000000012',
      invited_by: s.user.id,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 10 * 86400_000).toISOString(),
      accepted_at: null,
      sent_at: new Date().toISOString(),
    });
  };
  const menuDe = async (page, nom) => {
    await page
      .locator('tr', { hasText: nom })
      .getByRole('button', { name: /^Actions pour/ })
      .click();
    await page.getByRole('menu').waitFor();
    return page.getByRole('menuitem', { name: 'Transférer la propriété' });
  };
  for (const width of [1440, 390]) {
    const { ctx, page, s } = await ouvre('/settings/members', equipe('owner'), width);
    const espace = s.tables.workspaces.find((w) => w.id === 'ws-1').name;
    await page.locator('tr[data-invite="inv-9"]').waitFor();
    ok(
      (await page.locator('tr', { hasText: 'Vous' }).getByRole('button').count()) === 0,
      `${width} px : rien à transférer sur sa propre ligne`,
    );
    let entree = await menuDe(page, 'nina@globex.example');
    ok((await entree.count()) === 0, `${width} px : pas d'entrée pour une invitation`);
    await page.keyboard.press('Escape');

    entree = await menuDe(page, 'Bruno Petit');
    ok(
      (await entree.getAttribute('aria-disabled')) === 'true' &&
        (await page.getByRole('menu').innerText()).includes('Nommez d’abord ce membre administrateur'),
      `${width} px, Bruno, éditeur : entrée inactive, avec la marche à suivre`,
    );
    await page.waitForTimeout(200); // fondu du menu précédent (120 ms), pour la capture
    await shot(page, `transfert-menu-${width}`);
    await entree.click({ force: true });
    ok((await page.locator('dialog[open]').count()) === 0, `${width} px : inactive, elle n'ouvre rien`);
    await page.keyboard.press('Escape');

    entree = await menuDe(page, 'Chloé Roux');
    ok((await entree.getAttribute('aria-disabled')) !== 'true', `${width} px, Chloé : entrée active`);
    const ordre = (await page.getByRole('menu').innerText()).split('\n').map(plain).filter(Boolean);
    ok(
      // Lot F : les actions en tête, l'action qui retire en dernier, le rôle entre les deux
      ordre[0] === 'Transférer la propriété' && ordre.at(-1) === 'Retirer de l’espace',
      `${width} px : en tête du menu, « Retirer de l'espace » en dernier (${ordre.join(' | ')})`,
    );
    await entree.click();
    const dlg = page.locator('dialog[open]');
    await dlg.waitFor();
    await pose(dlg);
    ok(
      plain(await dlg.getByRole('heading').innerText()) === 'Transférer la propriété à Chloé Roux ?' &&
        plain(await dlg.locator('.dialog-body').innerText()) ===
          `Chloé Roux devient propriétaire de l’espace « ${espace} ». Vous devenez administrateur : vous gardez l’accès, mais vous ne pourrez plus supprimer l’espace ni le transférer. L’offre de l’espace suit le nouveau propriétaire.`,
      `${width} px : titre et trois phrases`,
    );
    const champ = dlg.getByRole('textbox');
    const envoi = dlg.locator('button[type="submit"]');
    ok(
      (await envoi.isDisabled()) && (await envoi.evaluate((e) => e.classList.contains('fd-btn--primary'))),
      `${width} px : bouton prune, inactif avant la saisie`,
    );
    await champ.fill(`${espace}x`);
    ok(await envoi.isDisabled(), `${width} px : autre nom, toujours inactif`);
    await champ.fill(`  ${espace} `);
    ok(await envoi.isEnabled(), `${width} px : nom exact, espaces autour ignorés`);
    await shot(page, `transfert-fenetre-${width}`);
    const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);

    // Échec : dit dans la fenêtre, rien ne change
    const URL_RPC = '**/rest/v1/rpc/transfer_ownership';
    await page.route(URL_RPC, (r) => r.fulfill({ status: 503, json: { message: 'unavailable' } }));
    await envoi.click();
    await dlg.getByText('Le transfert n’a pas abouti. Réessayez.').waitFor();
    ok(
      (await champ.inputValue()).includes(espace) &&
        s.tables.members.find((m) => m.user_id === s.user.id).role === 'owner',
      `${width} px : échec dit dans la fenêtre, rôles inchangés`,
    );
    await shot(page, `transfert-echec-${width}`);
    await page.unroute(URL_RPC);

    // Envoi retenu : « Transfert… », et Échap ne ferme pas
    let laisse;
    const retenu = new Promise((r) => (laisse = r));
    await page.route(URL_RPC, async (r) => {
      await retenu;
      await r.fallback();
    });
    await envoi.click();
    await dlg.getByRole('button', { name: 'Transfert…' }).waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    ok(
      (await dlg.count()) === 1 && (await dlg.getByRole('button', { name: 'Annuler' }).isDisabled()),
      `${width} px : pendant l'envoi, la fenêtre reste ouverte`,
    );
    laisse();
    await page.getByText('Chloé Roux est maintenant propriétaire de l’espace.').waitFor();
    await dlg.waitFor({ state: 'detached' });
    const [chloe, moi] = [
      plain(await page.locator('tr', { hasText: 'Chloé Roux' }).innerText()),
      plain(await page.locator('tr', { hasText: 'Vous' }).innerText()),
    ];
    ok(
      /Propriétaire/.test(chloe) && /Admin/.test(moi) && !/Propriétaire/.test(moi),
      `${width} px : tableau à jour sans recharger (${chloe} | ${moi})`,
    );
    ok(
      await page
        .waitForFunction(() => !!document.activeElement?.closest('tr[data-me]'), null, { timeout: 3000 })
        .then(() => true)
        .catch(() => false),
      `${width} px : le focus va au menu de sa propre ligne`,
    );
    if (width === 1440)
      ok(
        /Admin/.test(await page.locator('.sidebar, aside').first().innerText()),
        'bas de la barre latérale : Admin',
      );
    await shot(page, `transfert-apres-${width}`);
    await page.goto(`${APP}/#/settings/workspace`);
    await page.locator('#ws-form').waitFor();
    ok(
      (await page.getByRole('button', { name: /Supprimer l’espace/ }).count()) === 0,
      `${width} px : plus de zone de danger`,
    );
    await ctx.close();
  }
  {
    const { ctx, page } = await ouvre('/settings/members', equipe('admin'));
    const entree = await menuDe(page, 'Bruno Petit');
    ok(
      (await page.getByRole('menuitem', { name: 'Retirer de l’espace' }).count()) === 1 &&
        (await entree.count()) === 0,
      'administrateur : l’entrée est absente',
    );
    await ctx.close();
  }

  // ───────────────────────── AD-06 : prévenir avant la limite ─────────────────────────
  // 3 démos publiées ; `ailleurs` : l'une d'elles est un Sandbox, absent de cette liste
  const publiees = (limite, ailleurs) => (s) => {
    const modele = s.tables.demos[0];
    s.tables.demos = [1, 2, 3].map((n) => ({
      ...modele,
      id: `demo-p${n}`,
      title: `Démo publiée ${n}`,
      status: 'published',
      deleted_at: null,
      kind: ailleurs && n === 3 ? 'sandbox' : modele.kind,
    }));
    const w = s.tables.workspaces.find((x) => x.id === 'ws-1');
    const plan = s.tables.plans.find((x) => x.code === w.plan_code) || s.tables.plans[0];
    plan.limits = { ...plan.limits, published_demos: limite };
  };
  for (const [nom, limite, ailleurs, attendu] of [
    ['offre limitée', 3, false, 'Publiées · 3 sur 3'],
    ['offre sans limite', null, false, 'Publiées · 3'],
    ['un Sandbox publié ailleurs', 3, true, 'Publiées · 2'],
  ]) {
    const { ctx, page } = await ouvre('/', publiees(limite, ailleurs));
    // Le squelette a la même barre, boutons désactivés : c'est celle de la page chargée qui est lue
    const pastille = page.locator('.list-toolbar .fd-segmented button:enabled', { hasText: 'Publiées' });
    await pastille.waitFor();
    const lu = await page
      .waitForFunction(
        (x) =>
          [...document.querySelectorAll('.list-toolbar .fd-segmented button')].some(
            (e) => e.textContent.replace(/\s+/g, ' ').trim() === x,
          ),
        attendu,
        { timeout: 5000 },
      )
      .then(() => true)
      .catch(() => false);
    await page.waitForLoadState('networkidle');
    const texte = plain(await pastille.innerText());
    ok(lu && texte === attendu, `${nom} : « ${texte} »`);
    if (limite && !ailleurs) await shot(page, 'publiees-limite');
    await ctx.close();
  }

  // ───────────────────────── AD-07 : Analytics à 390 px ─────────────────────────
  {
    const { ctx, page } = await ouvre('/analytics?tab=leads', undefined, 390);
    const exporter = page.locator('.an-toolbar__end .btn');
    await exporter.waitFor();
    ok(
      await page
        .waitForFunction(() => {
          const e = document.querySelector('.an-tabs2');
          return e.scrollLeft > 1 && /transparent|rgba\(0, 0, 0, 0\)/.test(getComputedStyle(e).maskImage);
        })
        .then(() => true)
        .catch(() => false),
      'onglet Leads actif : la barre a défilé, avec son fondu de bord',
    );
    const boites = await page.evaluate(() =>
      ['.list-toolbar__more', '.an-toolbar__end .fd-sel', '.an-toolbar__end .btn', '.an-toolbar'].map((x) => {
        const r = document.querySelector(x).getBoundingClientRect();
        return { l: r.left, r: r.right, m: r.top + r.height / 2 };
      }),
    );
    const [filtres, periode, exp, barre] = boites;
    ok(
      Math.abs(filtres.m - exp.m) < 1 && Math.abs(periode.m - exp.m) < 1 && Math.abs(exp.r - barre.r) < 1,
      `« Filtres », période et « Exporter » sur une ligne, « Exporter » au bord droit`,
    );
    ok(filtres.r + 8 <= periode.l + 0.5 && periode.r + 8 <= exp.l + 0.5, 'écarts de 8 px au moins');
    await shot(page, 'analytics-390');
    await page.setViewportSize({ width: 320, height: 800 });
    ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      '320 px : pas de défilement horizontal',
    );
    await shot(page, 'analytics-320');
    await ctx.close();
  }

  // ───────────────────────── AD-08 : remise à zéro ─────────────────────────
  {
    const auj = new Date();
    const prochain = new Date(auj.getFullYear(), auj.getMonth() + 1, 1);
    const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(prochain);
    const jour = `${prochain.getFullYear()}-${String(prochain.getMonth() + 1).padStart(2, '0')}-01`;
    const { ctx, page } = await ouvre('/settings/usage', (s) => (s.ai = { renewsOn: jour }), 1440, {
      timezoneId: 'America/New_York',
    });
    await page
      .getByText(/Remise à zéro le 1er/)
      .first()
      .waitFor();
    const lu = plain(
      await page
        .getByText(/Remise à zéro le 1er/)
        .first()
        .innerText(),
    );
    ok(lu.includes(`Remise à zéro le 1er ${mois}`), `fuseau de New York : ${lu}`);
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
