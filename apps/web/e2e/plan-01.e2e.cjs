/**
 * PLAN-01 (docs/ux/specs/plan-01-limites.md §5) : les limites de l'offre, là où on agit. Offre Free : 2 places,
 * 3 démos publiées. Français seulement (D5). Faux Supabase qui refuse comme la vraie base.
 *  1. Équipe : 1 membre et 1 invitation sur 2 places, espace complet, « Inviter » en aria-disabled avec la raison et
 *     « Voir l’utilisation » ; retirer l'invitation : « 1 place libérée. », bouton réactivé sans recharger ;
 *     invitation expirée : hors du compteur ;
 *  2. fenêtre d'invitation : « Il reste 1 place. », 2 adresses : alerte et envoi désactivé ; course entre deux
 *     administrateurs : refus du serveur, alerte, rien n'est envoyé ; aide du rôle qui suit le choix ;
 *  3. personne invitée, espace complet : « Cet espace est complet pour l’instant… » ;
 *  4. publication 3 sur 3 d'un brouillon : alerte en tête, pas de cases, « Voir mes démos publiées » (AD-05) ;
 *  5. Utilisation : stockage plein et voix épuisée, phrases d'effet avec la date longue ;
 *  6. « Supprimer l’espace » : une phrase, seulement ce qui existe ; « Retirer un membre » : nouvelle phrase ;
 *  7. axe sur Équipe, la fenêtre d'invitation, la publication et Utilisation.
 * Usage : serveurs lancés (e2e/README.md), puis [THEME=dark] node e2e/plan-01.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l} (${THEME})`);
  if (!c) process.exitCode = 1;
};
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const day = 86400_000;
const invite = (ws, email, expiresIn = 10 * day) => ({
  id: `inv-${email}`,
  workspace_id: ws,
  email,
  role: 'viewer',
  token: `00000000-0000-4000-8000-${String(Math.abs(email.length * 7919)).padStart(12, '0')}`,
  invited_by: 'u-alice',
  created_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + expiresIn).toISOString(),
  accepted_at: null,
  sent_at: new Date().toISOString(),
});
const axe = async (page, include, tag) => {
  const r = await new AxeBuilder({ page }).include(include).analyze();
  const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  ok(bad.length === 0, `axe ${tag} (${bad.map((v) => v.id).join(', ')})`);
};

/** Espace Free, Alice propriétaire ; `prepare` complète les données. */
async function open(b, route, prepare, viewport = { width: 1440, height: 900 }) {
  const ctx = await themedContext(b, { viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  s.tables.workspaces[0].plan_code = 'free';
  prepare?.(s);
  await install(page, s);
  /** Adresses des réponses reçues, pour attendre une lecture précise. */
  const lues = [];
  page.on('response', (r) => lues.push(r.url()));
  await page.goto(`${APP}/#${route}`);
  return { ctx, page, s, errors, lues };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];

  // ===== 1. Équipe : espace complet, puis une place libérée =====
  for (const width of [1440, 390]) {
    const tag = `${width} px`;
    const {
      ctx,
      page,
      s,
      errors: e,
    } = await open(
      b,
      '/settings/members',
      (st) => {
        st.tables.invitations.push(invite('ws-1', 'nina@globex.example'));
        // Invitation expirée : ne compte pas
        st.tables.invitations.push(invite('ws-1', 'remi@globex.example', -2 * day));
      },
      { width, height: 900 },
    );
    const seats = page.locator('#team-seats');
    await seats.waitFor();
    await page.waitForFunction(() => /places/.test(document.querySelector('#team-seats')?.textContent || ''));
    const txt = plain(await seats.innerText());
    ok(
      txt.startsWith(
        '1 membre et 1 invitation sur 2 places : l’espace est complet. Retirez un membre ou une invitation, ou demandez plus de places à la DSI.',
      ) && (await seats.getByRole('link', { name: 'Voir l’utilisation' }).count()) === 1,
      `${tag} · Équipe complète : « ${txt} » et « Voir l’utilisation » (invitation expirée hors du compteur)`,
    );
    const btn = page.getByRole('button', { name: 'Inviter', exact: true });
    ok(
      (await btn.getAttribute('aria-disabled')) === 'true' &&
        (await btn.getAttribute('aria-describedby')) === 'team-seats' &&
        (await btn.evaluate((x) => !x.disabled && x.tabIndex >= 0)),
      `${tag} · « Inviter » en aria-disabled (atteignable), décrit par la raison`,
    );
    // Recette UX 2cc5d266 (P2) : le bouton paraît désactivé (aplat clair, pas le primaire plein) et le clic
    // montre la raison (focus sur la phrase, anneau visible)
    const look = await btn.evaluate((x) => {
      const c = getComputedStyle(x);
      const primary = getComputedStyle(document.documentElement)
        .getPropertyValue('--fd-color-primary')
        .trim();
      const probe = document.createElement('i');
      probe.style.color = primary;
      document.body.append(probe);
      const p = getComputedStyle(probe).color;
      probe.remove();
      return { bg: c.backgroundColor, primary: p, cursor: c.cursor };
    });
    ok(
      look.bg !== look.primary && look.cursor === 'not-allowed',
      `${tag} · « Inviter » paraît désactivé (fond ${look.bg}, primaire ${look.primary})`,
    );
    await btn.click({ force: true });
    await page.waitForTimeout(300);
    ok((await page.locator('dialog[open]').count()) === 0, `${tag} · un clic n’ouvre pas la fenêtre`);
    const shown = await page.evaluate(() => {
      const el = document.activeElement;
      return { id: el?.id, outline: el ? getComputedStyle(el).outlineStyle : '' };
    });
    ok(
      shown.id === 'team-seats' && shown.outline === 'solid',
      `${tag} · le clic montre la raison : focus sur « l’espace est complet… », anneau visible`,
    );
    if (width === 1440) {
      await axe(page, 'main', 'Équipe complète');
      // Retirer l'invitation : « 1 place libérée. », bouton réactivé sans recharger
      await page.locator('tr[data-invite="inv-nina@globex.example"]').getByRole('button').last().click();
      await page.getByRole('menuitem', { name: /Retirer l’invitation/ }).click();
      await page
        .locator('dialog[open]')
        .getByRole('button', { name: /Retirer/ })
        .last()
        .click();
      const toast = page.locator('.fd-toast, [role="status"]').filter({ hasText: '1 place libérée.' });
      const freed = await toast
        .first()
        .waitFor({ timeout: 5000 })
        .then(
          () => true,
          () => false,
        );
      await page.waitForFunction(() =>
        (document.querySelector('#team-seats')?.textContent || '')
          .replace(/[\u00a0\u202f]/g, ' ')
          .includes('1 membre sur 2 places'),
      );
      ok(
        freed &&
          (await btn.getAttribute('aria-disabled')) === null &&
          !s.tables.invitations.some((i) => i.email === 'nina@globex.example'),
        `${tag} · invitation retirée : « 1 place libérée. », compteur et bouton à jour sans recharger`,
      );
    }
    errors.push(...e);
    await ctx.close();
  }

  // ===== 2. Fenêtre d'invitation =====
  {
    const { ctx, page, s, errors: e } = await open(b, '/settings/members');
    // Bouton de l'en-tête (l'état vide de la liste a le sien depuis r109 A1)
    await page
      .getByRole('button', { name: 'Inviter', exact: true })
      .and(page.locator(':not(.fd-es *)'))
      .click();
    const dlg = page.locator('dialog[open]');
    await dlg.waitFor();
    const help = dlg.locator('#inv-seats');
    ok(
      plain(await help.innerText()) === 'Il reste 1 place.',
      `fenêtre : « ${plain(await help.innerText())} »`,
    );
    const field = dlg.locator('#inv-email');
    await field.fill('lea@globex.example, paul@globex.example,');
    await page.waitForTimeout(200);
    const send = dlg.getByRole('button', { name: /^Envoyer/ });
    ok(
      plain(await help.innerText()) === 'Il reste 1 place : retirez des adresses pour en garder 1 au plus.' &&
        (await help.getAttribute('role')) === 'alert' &&
        (await send.getAttribute('aria-disabled')) === 'true' &&
        (await send.getAttribute('aria-describedby')) === 'inv-seats',
      `2 adresses pour 1 place : alerte, envoi désactivé avec la raison (« ${plain(await help.innerText())} »)`,
    );
    await send.click({ force: true });
    await page.waitForTimeout(300);
    ok(
      !s.tables.invitations.some((i) => i.email === 'lea@globex.example'),
      '2 adresses : aucun envoi partiel',
    );
    // Une seule adresse : envoi possible
    await field.fill('lea@globex.example');
    await page.waitForTimeout(200);
    ok(
      (await send.getAttribute('aria-disabled')) === null &&
        plain(await help.innerText()) === 'Cet envoi utilise la dernière place.',
      `1 adresse pour 1 place : envoi possible (« ${plain(await help.innerText())} »)`,
    );
    // Aide du rôle : suit le choix, lue par aria-describedby
    const role = dlg.locator('#inv-role');
    const roleHelp = dlg.locator('#inv-role-help');
    const editorHelp = plain(await roleHelp.innerText());
    await role.focus();
    await page.keyboard.press('Enter');
    await dlg.getByRole('option', { name: /Admin/ }).click();
    ok(
      editorHelp === 'Crée, modifie et publie les démos. Ne gère ni l’équipe ni les réglages de l’espace.' &&
        plain(await roleHelp.innerText()) ===
          'Tout, y compris l’équipe et les réglages, sauf supprimer l’espace et gérer les propriétaires.' &&
        (await role.getAttribute('aria-describedby'))?.includes('inv-role-help'),
      'rôle : l’aide suit le rôle choisi (Éditeur puis Admin), reliée par aria-describedby',
    );
    await axe(page, 'dialog[open]', 'fenêtre d’invitation');
    // Course : un autre administrateur prend la dernière place pendant que la fenêtre est ouverte
    s.tables.invitations.push(invite('ws-1', 'autre@globex.example'));
    await send.click();
    const full = dlg.locator('#inv-full');
    await full.waitFor({ timeout: 5000 });
    ok(
      plain(await full.innerText()) ===
        'L’espace est complet depuis l’ouverture de cette fenêtre. Aucune invitation n’a été envoyée.' &&
        (await dlg.count()) === 1 &&
        !s.tables.invitations.some((i) => i.email === 'lea@globex.example'),
      'course entre deux administrateurs : refus du serveur, fenêtre ouverte, alerte, rien envoyé',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 3. Personne invitée, espace complet =====
  {
    const token = '00000000-0000-4000-8000-0000000000f1';
    const {
      ctx,
      page,
      errors: e,
    } = await open(b, `/invite/${token}`, (st) => {
      st.tables.members.push({ workspace_id: 'ws-1', user_id: 'u-bob', role: 'editor', created_at: '' });
      st.invitation = {
        workspace_id: 'ws-1',
        workspace_name: 'Acme',
        email: 'alice@example.com',
        role: 'viewer',
        inviter_name: 'Bob',
      };
    });
    await page.getByRole('button', { name: /Accepter/ }).click();
    const msg = page.locator('.fd-alert').filter({ hasText: 'complet' });
    await msg.waitFor({ timeout: 5000 });
    ok(
      plain(await msg.innerText()) ===
        'Cet espace est complet pour l’instant. Prévenez la personne qui vous a invité : elle doit libérer une place.' &&
        !(await page.locator('body').innerText()).includes('Limite de membres atteinte'),
      'personne invitée : « Cet espace est complet pour l’instant… », pas le message générique',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 4. Publication : 3 démos publiées sur 3, brouillon =====
  {
    const {
      ctx,
      page,
      s,
      errors: e,
    } = await open(b, `/demos/${DEMO}/edit`, (st) => {
      st.tables.workspaces[0].public_links_enabled = true;
      for (let n = 2; n <= 4; n++)
        st.tables.demos.push({
          ...st.tables.demos[0],
          id: `0b5c1f0e-0000-4000-8000-00000000000${n}`,
          title: `Démo publiée ${n}`,
          status: 'published',
        });
    });
    await page.waitForSelector('.canvas-frame img');
    await page
      .locator('.ed-bar')
      .getByRole('button', { name: /^Publier/ })
      .first()
      .click();
    const gdpr = page.locator('dialog.gdpr-dialog[open]');
    await gdpr.waitFor();
    const alert = gdpr.locator('.fd-alert--warning');
    await alert.waitFor({ timeout: 5000 });
    ok(
      plain(await alert.innerText()).startsWith(
        'Limite de 3 démos publiées atteinte. Dépubliez une démo, ou demandez plus à la DSI.',
      ) &&
        (await alert.getByRole('link', { name: 'Voir l’utilisation' }).count()) === 1 &&
        (await gdpr.getByRole('checkbox').count()) === 0 &&
        // AD-05 (26/12) : ni choix d'accès ni « À compléter », et plus de « Publier » inactif
        (await gdpr.getByRole('radio').count()) === 0 &&
        (await gdpr.locator('.publish-todo').count()) === 0 &&
        (await gdpr.getByRole('button', { name: 'Publier', exact: true }).count()) === 0 &&
        (await gdpr
          .getByRole('button', { name: 'Voir mes démos publiées' })
          .evaluate((x) => x === document.activeElement)),
      'publication 3 sur 3 : alerte en tête, ni accès ni cases, « Voir mes démos publiées » a le focus',
    );
    // Contraste mesuré fenêtre posée : on attend la fin du fondu d'ouverture (MOTION-01, 200 ms)
    await gdpr.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((x) => x.finished)));
    await axe(page, 'dialog.gdpr-dialog[open]', 'publication, limite atteinte');
    await gdpr.getByRole('button', { name: 'Voir mes démos publiées' }).click();
    await page.getByRole('button', { name: /^Publiées · / }).waitFor();
    ok(
      s.tables.demos[0].status !== 'published' &&
        (await page.getByRole('button', { name: /^Publiées · / }).getAttribute('aria-pressed')) === 'true',
      'limite atteinte : rien n’est publié, la liste s’ouvre sur les démos publiées',
    );
    errors.push(...e);
    await ctx.close();
  }

  // ===== 5. Utilisation : stockage plein, voix épuisée =====
  {
    const {
      ctx,
      page,
      errors: e,
    } = await open(b, '/settings/usage', (st) => {
      st.mediaBaseUsed = 524288000;
      st.ai = { ...(st.ai || {}), enabled: true, ttsUsed: 300, ttsQuota: 300, renewsOn: '2026-12-01' };
    });
    await page.waitForSelector('main table, main .usage, main [role="meter"]');
    await page.waitForTimeout(500);
    // AD-08 (26/12) : la date de l'état est passée, la page annonce donc le 1er du mois suivant
    const auj = new Date();
    const remise = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(auj.getFullYear(), auj.getMonth() + 1, 1))
      .replace(/^1 /, '1er ');
    const body = plain(await page.locator('main').innerText());
    ok(
      body.includes('Nouveaux imports bloqués : libérez de la place dans la médiathèque.') &&
        body.includes(`Génération de voix bloquée jusqu’au ${remise}.`),
      'Utilisation : stockage plein et voix épuisée, phrases d’effet, date longue',
    );
    await axe(page, 'main', 'Utilisation');
    errors.push(...e);
    await ctx.close();
  }

  // ===== 6. « Supprimer l’espace » et « Retirer un membre » =====
  {
    const {
      ctx,
      page,
      errors: e,
      lues,
    } = await open(b, '/settings/workspace', (st) => {
      st.tables.members.push({ workspace_id: 'ws-1', user_id: 'u-bob', role: 'editor', created_at: '' });
      st.tables.leads = [{ id: 'l1', workspace_id: 'ws-1', email: 'x@globex.example' }];
    });
    // Les nombres sont lus à l'arrivée sur la page ; avant, la fenêtre a une phrase générale
    await jusqua(() => lues.some((u) => u.includes('/workspace_delete_summary')));
    await page.calme();
    await page.getByRole('button', { name: /Supprimer l’espace/ }).click();
    const dlg = page.locator('dialog[open]');
    await dlg.waitFor();
    // AD-02 (26/12) : une phrase au lieu d'une liste
    const phrase = plain(await dlg.locator('.dialog-body p').first().innerText());
    ok(
      phrase ===
        'Cette action est définitive et supprime 2 démos, leurs statistiques et 1 lead. Les 2 membres perdent l’accès.',
      `Supprimer l’espace : une phrase, seulement ce qui existe (${phrase})`,
    );
    errors.push(...e);
    await ctx.close();
  }
  {
    const {
      ctx,
      page,
      errors: e,
    } = await open(b, '/settings/members', (st) => {
      st.tables.members.push({ workspace_id: 'ws-1', user_id: 'u-bob', role: 'editor', created_at: '' });
      st.memberDirectory = { 'u-bob': { email: 'bob@example.com', full_name: 'Bob Martin' } };
    });
    const row = page.locator('tr', { hasText: 'Bob' });
    await row
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    if (await row.count()) {
      await row.getByRole('button').last().click();
      await page.getByRole('menuitem', { name: 'Retirer de l’espace' }).click();
      const dlg = page.locator('dialog[open] .dialog-body');
      await dlg.waitFor();
      ok(
        plain(await dlg.innerText()) === 'Bob perdra l’accès à l’espace.',
        `Retirer un membre : « ${plain(await dlg.innerText())} »`,
      );
    } else ok(false, 'Retirer un membre : ligne de Bob affichée');
    errors.push(...e);
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
