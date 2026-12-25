/**
 * ONB-01 (COMP-01 §17, variante B) : la prise en main hors du flux. Bouton « Prise en main 3/7 » (lu « Prise en main 3/7, 3 étapes sur 7 », r116) avec son
 * anneau dans le PageHeader (aria-expanded), panneau à droite qui partage l'espace (étape suivante en
 * carte, « À faire ensuite », « Terminées » replié), choix gardé, rôles, tiroir modal sous 1 024 px.
 * Et « Apprendre TutoClick » dans l'aide (progression, visite terminée).
 * Données fictives. Usage : SHOTS_DIR=… [THEME=dark] node e2e/prise-en-main.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const BASE = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const sp = (s) => (s || '').replace(/[  ]/g, ' ');

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  state.onboarding = {
    brand: true,
    extension: true,
    capture: true,
    pii: false,
    publish: false,
    invite: false,
    distribute: false,
  };
  state.tables.learn_progress.push({
    user_id: 'u-alice',
    module: 'modifier',
    done_at: '2026-11-18T10:00:00Z',
  });
  await install(page, state);

  // ===== ONB-01 : bouton d'entrée, panneau fermé par défaut =====
  await page.goto(`${BASE}/#/`);
  const toggle = page.getByRole('button', { name: /^Prise en main \d+\/\d+, \d+ étapes? sur\s\d+$/ });
  await toggle.waitFor();
  // Le total dépend de l'environnement : 7 étapes quand l'extension a sa fiche (site en ligne), 6 quand
  // elle est en « Bientôt » (elle sort alors du total). Les étapes faites suivent : 3 sur 7, ou 2 sur 6.
  const [, N, T] = sp(await toggle.innerText()).match(/(\d)\s*\/\s*(\d)/);
  const published = T === '7';
  const NT = `${N}/${T}`;
  const card = page.getByRole('complementary', { name: 'Prise en main' });
  ok(
    (await toggle.getAttribute('aria-expanded')) === 'false' && (await card.count()) === 0,
    `bouton « Prise en main ${NT} » dans le PageHeader, panneau fermé par défaut`,
  );
  ok(
    sp(await toggle.innerText())
      .replace(/\s+/g, ' ')
      .startsWith(`Prise en main ${NT}`) &&
      NT === (published ? '3/7' : '2/6') &&
      (await toggle.locator('svg.onb-ring').count()) === 1 &&
      (await toggle.evaluate((el) => !!el.closest('.fd-page-header__actions'))),
    `libellé « Prise en main ${NT} » avec l’anneau de progression (extension ${published ? 'publiée' : 'en « Bientôt », hors total'})`,
  );
  ok((await page.locator('.onb-card').count()) === 0, 'plus de carte dans le flux de la page');
  const gridBefore = await page.locator('.demos-wrap').boundingBox();
  await toggle.click();
  await card.waitFor();
  ok(
    (await toggle.getAttribute('aria-expanded')) === 'true' &&
      (await toggle.getAttribute('aria-controls')) === 'onb-panel',
    'ouvert : aria-expanded et aria-controls',
  );
  const box = await card.boundingBox();
  const wrap = await page.locator('.demos-wrap').boundingBox();
  ok(
    Math.round(box.width) === 360 && Math.round(box.y) === 56 && Math.round(box.x + box.width) === 1440,
    `panneau de 360 px à droite, sous le PageHeader (${Math.round(box.x)},${Math.round(box.y)})`,
  );
  ok(
    Math.round(wrap.x + wrap.width) === Math.round(box.x) && wrap.width < gridBefore.width,
    'le contenu se resserre : il partage la largeur avec le panneau, sans surcouche',
  );
  ok(
    (await card.evaluate((el) => getComputedStyle(el).borderLeftWidth)) === '1px' &&
      (await card.getAttribute('role')) === null,
    'filet à gauche, ni modale ni dialogue',
  );
  ok(
    new RegExp(`${N} étapes sur\\s${T}\\. Elles se cochent seules`).test(sp(await card.innerText())),
    `« ${N} étapes sur ${T} »`,
  );
  const bar = card.getByRole('progressbar');
  ok(sp(await bar.getAttribute('aria-valuetext')) === `${N} étapes sur ${T}`, 'progression : aria-valuetext');
  const next = card.locator('.onb-next');
  ok(
    /Prochaine étape/i.test(await next.innerText()) &&
      /Flouter les données sensibles/.test(await next.innerText()),
    'carte « Prochaine étape » : flouter',
  );
  ok(
    !/automatique/.test(await card.innerText()),
    'L48-G écart 7 : aucune mention « automatique » dans la prise en main',
  );
  ok((await next.locator('.fd-btn--primary', { hasText: 'Voir comment' }).count()) === 1, 'bouton principal');
  ok((await card.locator('.fd-btn--primary').count()) === 1, 'une seule action principale dans le panneau');
  ok(
    // r113 : l'étape « Bientôt » (extension non publiée) n'est plus listée
    /À faire ensuite\s*3/.test(sp(await card.locator('.onb-h3').innerText())) &&
      (await card.locator('.onb-rows:not(.onb-rows--done) li').count()) === 3,
    '« À faire ensuite 3 » en lignes compactes',
  );
  if (published)
    ok((await card.locator('.onb-soon').count()) === 0, 'extension publiée : aucune étape « Bientôt »');
  else
    ok(
      !/Installer l’extension/.test(await card.innerText()) &&
        (await card.locator('.onb-soon').count()) === 0,
      'r113 : extension non publiée, l’étape « Installer l’extension » absente, aucun « Bientôt »',
    );
  const doneBtn = card.getByRole('button', { name: /^Terminées/ });
  ok(
    (await doneBtn.getAttribute('aria-expanded')) === 'false' &&
      (await card.locator('.onb-rows--done').count()) === 0,
    `« Terminées ${N} » replié`,
  );
  await doneBtn.click();
  ok(
    (await card.locator('.onb-rows--done li').count()) === Number(N) &&
      (await card.locator('.onb-rows--done .sr-only', { hasText: 'Fait' }).count()) === Number(N),
    `déplié : ${N} étapes faites, « Fait » pour les lecteurs d’écran`,
  );
  await doneBtn.click();
  ok((await page.locator('.gs-banner').count()) === 0, 'remplace « Premiers pas »');
  // Indicateurs en 2 × 2 dans la largeur restante
  ok(
    (await page.locator('.kpi-short').count()) === 0 ||
      (await page
        .locator('.kpi-short')
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)) === 2,
    'panneau ouvert : indicateurs en 2 × 2',
  );
  if (SHOTS) {
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${SHOTS}/l26-01-prise-en-main${sfx}.png` });
  }
  // Le choix est gardé pour la personne
  await page.reload();
  await card.waitFor();
  ok(true, 'rechargement : le panneau reste ouvert (choix gardé)');
  // Lecteur simulé : reçoit le manifeste puis signale la dernière étape vue
  await page.route('https://demos.tutoclick.example/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<script>addEventListener('message', (e) => { if (e.data && e.data.type === 'fd:preview')
        parent.postMessage({ type: 'flowdsiml:event', event: 'demo_complete' }, '*'); });
        parent.postMessage({ type: 'fd:preview-ready' }, '*');</script>`,
    }),
  );
  // « Voir comment » : visite guidée du floutage
  await next.getByRole('button', { name: 'Voir comment' }).click();
  const how = page.getByRole('dialog', { name: 'Flouter les données' });
  await how.waitFor();
  ok(true, '« Voir comment » : visite guidée du floutage');
  await page.keyboard.press('Escape');
  await how.waitFor({ state: 'detached' }).catch(() => undefined);

  // ===== « Apprendre TutoClick » (modules disponibles seulement) =====
  await page.getByRole('button', { name: 'Aide', exact: true }).first().click();
  const drawer = page.getByRole('complementary', { name: 'Aide' });
  const ac = drawer.getByRole('region', { name: 'Apprendre TutoClick' });
  await ac.waitFor();
  await ac.locator('li.done').first().waitFor();
  ok(
    sp(await ac.getByRole('progressbar').getAttribute('aria-valuetext')) === '1 module sur 5',
    'parcours : 1 sur 5 (modules disponibles)',
  );
  ok(
    (await ac.locator('.soon-text').count()) === 0 && (await ac.locator('li').count()) === 5,
    'r113 : module sans démo absent, aucun « Bientôt », 5 modules listés',
  );
  ok(/Revoir/.test(await ac.locator('li').nth(0).innerText()), 'module fait : « Revoir »');
  ok(/Commencer/.test(await ac.locator('li').nth(1).innerText()), 'prochain : « Commencer »');
  ok(/\d+ étapes/.test(await ac.locator('li').nth(3).innerText()), 'les autres : « n étapes »');
  ok(!/min/.test(await ac.innerText()), 'pas de durée affichée');
  if (SHOTS) {
    await drawer.getByRole('searchbox').focus();
    await page.screenshot({ path: `${SHOTS}/l26-02-aide-parcours${sfx}.png` });
  }
  // Visite terminée (dernière étape vue, relayée par le lecteur)
  await ac.getByRole('button', { name: /Commencer : Flouter les données/ }).click();
  const tour = page.getByRole('dialog', { name: 'Flouter les données' });
  await tour.waitFor();
  await ac.locator('li.done').nth(1).waitFor({ timeout: 5000 });
  ok(
    state.tables.learn_progress.some((r) => r.module === 'flouter'),
    'dernière étape vue : module terminé et enregistré',
  );
  await page.keyboard.press('Escape');
  await tour.waitFor({ state: 'detached' }).catch(() => undefined);
  ok(
    sp(await ac.getByRole('progressbar').getAttribute('aria-valuetext')) === '2 modules sur 5',
    'parcours : 2 sur 5',
  );
  await page.keyboard.press('Escape');

  // ===== Fermer par la croix, puis reprendre depuis l'aide =====
  await card.getByRole('button', { name: 'Fermer le panneau' }).click();
  await card.waitFor({ state: 'detached' });
  ok((await toggle.getAttribute('aria-expanded')) === 'false', 'la croix ferme le panneau, le bouton reste');
  await page.reload();
  await toggle.waitFor();
  ok((await card.count()) === 0, 'rechargement : le panneau reste fermé (choix gardé)');
  await page.getByRole('button', { name: 'Aide', exact: true }).first().click();
  await drawer.getByRole('button', { name: /Reprendre la prise en main/ }).click();
  await card.waitFor();
  ok(true, 'aide : « Reprendre la prise en main » rouvre le panneau');

  // ===== Rôles =====
  state.tables.members[0].role = 'editor';
  await page.reload();
  await card.waitFor();
  ok(/1 étape sur\s3/.test(sp(await card.innerText())), 'éditeur : progression sur 3 (étapes 3 à 5)');
  ok(
    (await page.getByRole('button', { name: /^Prise en main 1\/3, 1 étape sur\s3$/ }).count()) === 1 &&
      (await page.locator('#onb-toggle .onb-btn__n').textContent()) === '1/3',
    'éditeur : bouton « Prise en main 1/3 »',
  );
  state.tables.members[0].role = 'viewer';
  await page.reload();
  await page.getByRole('heading', { name: 'Démos', level: 1 }).waitFor();
  await page.locator('.demo-card, .fd-empty').first().waitFor();
  ok(
    (await card.count()) === 0 && (await page.locator('#onb-toggle').count()) === 0,
    'lecteur : ni bouton ni panneau',
  );

  // ===== Retour client du 24/11 : « Inviter un membre » se coche dès l'envoi d'une invitation =====
  state.tables.members[0].role = 'owner';
  const all = Object.keys(state.onboarding);
  const inviteDone = async () =>
    (
      await card
        .locator('#onb-done-list')
        .innerText()
        .catch(() => '')
    ).includes('Inviter un membre');
  {
    // Toutes les étapes sont faites sauf l'invitation, déduite des données comme sur le serveur
    state.onboarding = null;
    state.onboardingPartial = Object.fromEntries(all.filter((k) => k !== 'invite').map((k) => [k, true]));
    state.tables.members = state.tables.members.filter((m) => m.user_id === state.user.id);
    state.tables.invitations = [];
    await page.goto(`${BASE}/#/`);
    await page.reload();
    await card.waitFor();
    ok(
      /Inviter un membre de l’équipe/.test(sp(await card.locator('.onb-next').innerText())),
      'seul dans l’espace, aucune invitation : « Inviter un membre de l’équipe » est la prochaine étape',
    );
    await card.locator('.onb-next').getByRole('button').first().click();
    const modal = page.locator('dialog.fd-modal[open]');
    await modal.waitFor();
    await page.locator('#inv-email').fill('camille.martin@acme.example');
    await modal.getByRole('button', { name: /^Envoyer/ }).click();
    await page.getByText('Invitation envoyée', { exact: false }).first().waitFor();
    ok(
      state.tables.invitations.length === 1 && state.tables.members.length === 1,
      'une invitation envoyée, pas encore acceptée (toujours un seul membre)',
    );
    await page.goto(`${BASE}/#/`);
    await page.locator('#onb-toggle').waitFor();
    ok(
      /^Prise en main (\d+)\/\1/.test(sp(await page.locator('#onb-toggle').innerText()).replace(/\s+/g, ' ')),
      `invitation envoyée : toutes les étapes sont faites (${sp(await page.locator('#onb-toggle').innerText()).replace(/\s+/g, ' ')})`,
    );
    await card.waitFor();
    // §9 : « Terminées » est dépliée quand tout est fait
    ok(
      (await card.getByRole('button', { name: /^Terminées/ }).getAttribute('aria-expanded')) === 'true' &&
        (await inviteDone()),
      'invitation envoyée : « Inviter un membre de l’équipe » est dans « Terminées », dépliée',
    );

    // ===== Tout est fait : état terminé (maquette onb-fin), puis « Masquer la prise en main » =====
    const fin = card.locator('.onb-fin');
    const total = await card.getByRole('progressbar').getAttribute('aria-valuemax');
    ok(
      (await page.locator('#onb-toggle.is-done').count()) === 1 &&
        (await fin.getAttribute('role')) === 'status' &&
        sp(await fin.innerText()).replace(/\s+/g, ' ') ===
          `Prise en main terminée Les ${total} étapes sont faites. Votre espace est prêt : bonne création ! Masquer la prise en main Vous la retrouverez dans le Centre d’aide.`,
      'tout est fait : pastille en « n/n », carte « Prise en main terminée »',
    );
    // r113 : l'extension non publiée n'est plus listée ; aucune section ne reste
    if (!published)
      ok(
        (await card.locator('.onb-h3').count()) === 0 &&
          !/Bientôt|À faire ensuite/.test(await card.innerText()),
        'tout est fait : plus de section « Bientôt disponible » ni « À faire ensuite »',
      );
    ok(
      (await fin.evaluate((el) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--fd-color-success-soft)';
        document.body.append(probe);
        const want = getComputedStyle(probe).color;
        probe.remove();
        return getComputedStyle(el).backgroundColor === want;
      })) && (await fin.locator('svg.lucide-circle-check').count()) === 1,
      'tout est fait : carte sur success-soft, tuile CircleCheck',
    );
    ok(
      (await card.getByRole('progressbar').getAttribute('aria-valuenow')) ===
        (await card.getByRole('progressbar').getAttribute('aria-valuemax')),
      'tout est fait : barre de progression pleine',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/onb-termine${sfx}.png` });
    await fin.getByRole('button', { name: 'Masquer la prise en main', exact: true }).click();
    await card.waitFor({ state: 'detached' });
    await page.locator('#onb-toggle').waitFor({ state: 'detached' });
    ok(
      state.tables.onboarding_prefs.some(
        (p) => p.workspace_id === state.tables.workspaces[0].id && p.hidden_at,
      ),
      '« Masquer la prise en main » : préférence enregistrée, pastille et panneau disparus',
    );
    await page.reload();
    await page.getByRole('heading', { name: 'Démos', level: 1 }).waitFor();
    await page.locator('.demo-card, .fd-empty').first().waitFor();
    ok(
      (await card.count()) === 0 && (await page.locator('#onb-toggle').count()) === 0,
      'rechargement : la prise en main reste masquée',
    );
    state.tables.onboarding_prefs = [];
    state.onboardingPartial = null;
  }

  // ===== Tout est fait depuis plus de 7 jours : le bouton disparaît de lui-même =====
  state.onboarding = Object.fromEntries(all.map((k) => [k, true]));
  state.onboardingDoneAt = new Date(Date.now() - 8 * 864e5).toISOString();
  await page.reload();
  await page.getByRole('heading', { name: 'Démos', level: 1 }).waitFor();
  await page.locator('.demo-card, .fd-empty').first().waitFor();
  ok(
    (await card.count()) === 0 && (await page.locator('#onb-toggle').count()) === 0,
    '7 sur 7 depuis plus de 7 jours : le bouton et le panneau disparaissent',
  );
  await page.getByRole('button', { name: 'Aide', exact: true }).first().click();
  await drawer.getByRole('button', { name: /Reprendre la prise en main/ }).click();
  await card.waitFor();
  ok(
    /Prise en main terminée/.test(await card.innerText()),
    '7 sur 7 : l’aide rouvre le panneau, « Prise en main terminée »',
  );

  // ===== Espace tout neuf : panneau ouvert à la première visite du propriétaire =====
  {
    const nctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
    const n = await nctx.newPage();
    n.on('pageerror', (e) => errors.push(e.message));
    const ns = seed();
    // Aucune étape faite : l'espace vient d'être créé
    ns.onboarding = {
      brand: false,
      extension: false,
      capture: false,
      pii: false,
      publish: false,
      invite: false,
      distribute: false,
    };
    await install(n, ns);
    await n.goto(`${BASE}/#/`);
    const np = n.getByRole('complementary', { name: 'Prise en main' });
    await np.waitFor();
    ok(
      (await n.locator('#onb-toggle').getAttribute('aria-expanded')) === 'true' &&
        new RegExp(`^Prise en main\\s*0/${T}`).test(await n.locator('#onb-toggle').textContent()),
      `espace neuf (0/${T}) : panneau ouvert à la première visite du propriétaire`,
    );
    // ON-01 : ouvert seul une seule fois ; laissé ouvert, il ne se rouvre pas à la visite suivante
    await n.reload();
    await n.locator('#onb-toggle').waitFor();
    ok((await np.count()) === 0, 'espace neuf : visite suivante, le panneau ne se rouvre pas seul');
    await n.locator('#onb-toggle').click();
    await np.waitFor();
    await np.getByRole('button', { name: 'Fermer le panneau' }).click();
    await n.reload();
    await n.locator('#onb-toggle').waitFor();
    ok((await np.count()) === 0, 'espace neuf : une fois fermé, il reste fermé (choix gardé)');
    await nctx.close();
  }

  // ===== Sous 1 024 px : anneau seul de 44 px (800 px), ou replié dans « Actions de la page » (390 px, r109 B5) ;
  // tiroir modal par la droite =====
  for (const width of [800, 390]) {
    const mctx = await themedContext(b, { viewport: { width, height: 844 } });
    const m = await mctx.newPage();
    m.on('pageerror', (e) => errors.push(e.message));
    const st = seed();
    st.onboarding = { ...st.onboarding, brand: true, extension: true, capture: true };
    await install(m, st);
    await m.goto(`${BASE}/#/`);
    const name = /^Prise en main \d\/\d, \d étapes? sur\s\d$/;
    let opener;
    if (width === 800) {
      const ring = m.locator('#onb-toggle');
      await ring.waitFor();
      const rb = await ring.boundingBox();
      ok(
        Math.round(rb.width) >= 44 && Math.round(rb.height) === 44,
        `${width} px : anneau dans la barre, cible d’au moins 44 × 44 px (${Math.round(rb.width)} × ${Math.round(rb.height)})`,
      );
      const count = ring.locator('.onb-btn__n');
      ok(
        (await count.isVisible()) &&
          /^\d\/\d$/.test((await count.textContent()).trim()) &&
          (await m.getByRole('button', { name }).count()) === 1,
        `r116 : « ${(await count.textContent()).trim()} » visible à côté de l’anneau, nom lu « Prise en main n/N, n étapes sur N » (WCAG 2.5.3)`,
      );
      await ring.click();
      opener = ring;
    } else {
      // r109 B5 : sous 768 px, l'entrée est dans « Actions de la page » (barre mobile), avec son nom et « 3/6 »
      const more = m.getByRole('button', { name: 'Actions de la page' });
      await more.waitFor();
      ok(
        !(await m.locator('#onb-toggle').isVisible()),
        `${width} px : anneau replié hors de la barre de page`,
      );
      await more.click();
      const item = m.locator('.fd-page-header__menu').getByRole('menuitem', { name });
      await item.waitFor();
      ok(
        /\d\/\d/.test(await item.innerText()) && /Prise en main/.test(await item.innerText()),
        `${width} px : « Prise en main n/N » dans « Actions de la page », nom lu « Prise en main n/N, n étapes sur N »`,
      );
      await item.click();
      opener = more;
    }
    const dlg = m.getByRole('dialog', { name: 'Prise en main' });
    await dlg.waitFor();
    const db = await dlg.boundingBox();
    ok(
      (await dlg.getAttribute('aria-modal')) === 'true' &&
        Math.round(db.width) === 340 &&
        Math.round(db.x + db.width) === width,
      `${width} px : tiroir modal de 340 px par la droite (${Math.round(db.width)} px)`,
    );
    ok(
      await dlg.evaluate((el) => el.contains(document.activeElement)),
      `${width} px : le focus entre dans le tiroir`,
    );
    // Focus piégé : Maj + Tab depuis le premier bouton va au dernier
    await m.keyboard.press('Shift+Tab');
    ok(
      await dlg.evaluate((el) => el.contains(document.activeElement)),
      `${width} px : focus piégé dans le tiroir`,
    );
    await m.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached' });
    ok(
      await opener.evaluate((el) => el === document.activeElement),
      `${width} px : Échap ferme le tiroir et rend le focus au bouton qui l’a ouvert`,
    );
    await mctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
