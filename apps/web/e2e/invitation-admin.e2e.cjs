/**
 * INVITE-01 §3 et §7 (lot C) : côté admin. États des invitations dans Paramètres › Équipe, « Renvoyer »
 * (ligne, menu, cloche), limite d'un renvoi par heure, échec d'envoi, réglage « Demandes d'invitation ».
 * Faux Supabase, aucun envoi réel, données fictives (.example).
 * Usage : [SHOTS_DIR=…] node e2e/invitation-admin.e2e.cjs
 */
const { chromium } = require('playwright');
const path = require('path');
const { install, seed } = require('./fake-supabase.cjs');
const { menuMixte } = require('./_menu-mixte.cjs');
const { jour } = require('./_dates.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) => s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
const H = 3600_000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
/**
 * Le détail des dates ne dépend pas du jour où tourne le test (CI de nuit du 22/12, expiration un 1er janvier) :
 * - Léa expire toujours un 1er du mois (celui d'après le mois suivant, à midi) : « Expire le 1er <mois> » exact ;
 * - ailleurs, la date attendue est calculée (_dates.cjs), avec l'année si ce n'est pas l'année en cours.
 */
const FIRST = (() => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 2, 1, 12);
})();
const exact = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

function admin(extra = {}) {
  const state = seed();
  const ws = state.tables.workspaces[0];
  ws.name = 'Acme Analytics';
  ws.plan_code = 'enterprise';
  state.tables.profiles[0].full_name = 'Camille Martin';
  const inv = (email, o) => ({
    id: `00000000-0000-4000-8000-${email.length.toString().padStart(4, '0')}${Math.abs(hash(email))
      .toString()
      .padStart(8, '0')
      .slice(0, 8)}`,
    workspace_id: ws.id,
    email,
    role: 'editor',
    token: `00000000-0000-4000-9000-${Math.abs(hash(email)).toString().padStart(12, '0').slice(0, 12)}`,
    invited_by: state.user.id,
    created_at: iso(-2 * 24 * H),
    expires_at: iso(10 * 24 * H),
    accepted_at: null,
    sent_at: iso(-2 * 24 * H),
    resent_at: null,
    send_error: null,
    ...o,
  });
  state.tables.invitations = [
    inv('lea@acme.example', { expires_at: FIRST.toISOString() }),
    inv('marc@acme.example', { role: 'viewer' }),
    inv('paul@acme.example', { expires_at: iso(-4 * 24 * H) }),
    inv('sofia@acme.example', { sent_at: null, send_error: 'unavailable' }),
    inv('hugo@acme.example', { expires_at: iso(30 * H) }),
    inv('nina@acme.example', { resent_at: iso(-10 * 60_000), sent_at: iso(-10 * 60_000) }),
  ];
  state.inviteRequestsPending = [{ email: 'marc@acme.example', requested_at: iso(-H) }];
  return Object.assign(state, extra);
}
function hash(s) {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return h;
}

const EXPECT = {
  'lea@acme.example': { state: 'Envoyée', tone: 'info', detail: exact(`Expire le ${jour(FIRST)}`) },
  'marc@acme.example': {
    state: 'Demande reçue',
    tone: 'attention',
    detail: new RegExp(`^Renvoi demandé (à|le ${jour(iso(-H)).replace('.', '\\.')} à) \\d{2}:\\d{2}$`),
  },
  'paul@acme.example': {
    state: 'Expirée',
    tone: 'danger',
    detail: exact(`Depuis le ${jour(iso(-4 * 24 * H))}`),
  },
  'sofia@acme.example': {
    state: 'Pas envoyée',
    tone: 'danger',
    detail: exact(`Service indisponible · ${jour(iso(-2 * 24 * H))}`),
  },
  'hugo@acme.example': {
    state: 'Expire bientôt',
    tone: 'attention',
    detail: new RegExp(`^Expire (demain|le ${jour(iso(30 * H)).replace('.', '\\.')})$`),
  },
  'nina@acme.example': {
    state: 'Envoyée',
    tone: 'info',
    detail: exact(`Expire le ${jour(iso(10 * 24 * H))}`),
  },
};

const rows = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('tr[data-invite]')].map((tr) => {
      const vis = (el) => !!el && getComputedStyle(el).display !== 'none';
      const pill = tr.querySelector('.fd-status-badge');
      const mail = tr.querySelector('.st-inv-mail');
      const pending = tr.querySelector('.st-inv-pending');
      const btn = [...tr.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Renvoyer');
      return {
        email: tr.querySelectorAll('td')[1].textContent.trim(),
        pending: vis(pending) ? pending.textContent : null,
        mailInName: vis(mail),
        detail: tr.querySelector('.stg-table__sub').innerText,
        // Retouche UX : le détail tient sur une ligne
        oneLine: (() => {
          const sub = tr.querySelector('.stg-table__sub');
          return sub.getClientRects().length === 1 && sub.getBoundingClientRect().height < 20;
        })(),
        whole: (() => {
          const sub = tr.querySelector('.stg-table__sub');
          return sub.scrollWidth <= sub.clientWidth + 1;
        })(),
        // AD-04 : à 390, le texte entier, sur deux lignes au plus
        lines: (() => {
          const sub = tr.querySelector('.stg-table__sub');
          return Math.round(
            sub.getBoundingClientRect().height / parseFloat(getComputedStyle(sub).lineHeight),
          );
        })(),
        subTitle: tr.querySelector('.stg-table__sub').getAttribute('title'),
        // Contre-recette : gouttière de 16 px à droite (ligne et bouton ⋯)
        right: Math.round(tr.getBoundingClientRect().right),
        menuRight: Math.round(
          tr.querySelector('.stg-table__act button[aria-haspopup]').getBoundingClientRect().right,
        ),
        pillTitle: pill.getAttribute('title'),
        // BADGE-01 §8 : rayon de 6 px, 22 px de haut, contraste du texte sur son fond
        pillRadius: getComputedStyle(pill).borderTopLeftRadius,
        pillHeight: pill.offsetHeight,
        pillContrast: (() => {
          // rgb(…) en 0-255, color(srgb …) (sortie de color-mix) en 0-1
          const rgb = (c) => {
            const n = c
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map(Number);
            return c.startsWith('color(') ? n.map((v) => v * 255) : n;
          };
          const lum = ([r, g, b]) => {
            const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const cs = getComputedStyle(pill);
          const a = lum(rgb(cs.color));
          const b = lum(rgb(cs.backgroundColor));
          return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
        })(),
        pillDesc: pill.getAttribute('aria-description'),
        state: pill.textContent,
        tone: pill.dataset.tone,
        rowResend: vis(btn),
      };
    }),
  );

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (state, { width = 1440, theme = 'light', route = '/#/settings/members' } = {}) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    await ctx.addInitScript((t) => localStorage.setItem('fd.theme', t), theme);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    await p.goto(`${APP}${route}`);
    return { p, ctx };
  };

  // ===== §7.1 et §7.2 : états, « En attente », pastilles, à 1440 et 390 =====
  for (const width of [1440, 390])
    for (const theme of ['light', 'dark']) {
      const { p, ctx } = await open(admin(), { width, theme });
      await p.locator('tr[data-invite]').first().waitFor();
      const r = await rows(p);
      const tag = `${width} ${theme}`;
      ok(r.length === 6, `${tag} : 6 invitations`);
      ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${tag} : pas de défilement horizontal`,
      );
      for (const x of r) {
        const e = EXPECT[x.email];
        // AD-04 (26/12) : à 390, la colonne Rôle est masquée, le détail commence par le rôle (« Éditeur · expire… »)
        const role = x.email === 'marc@acme.example' ? 'Lecteur' : 'Éditeur';
        const [avant, ...suite] = norm(x.detail).split(' · ');
        const etat =
          width === 1440 ? norm(x.detail) : suite.join(' · ').replace(/^./, (c) => c.toUpperCase());
        ok(
          width === 1440 ? !norm(x.detail).includes(role) : avant === role && /^[a-z]/.test(suite[0] || ''),
          `${tag} ${x.email} : rôle ${width === 1440 ? 'dans sa colonne' : 'en tête du détail'}`,
        );
        ok(x.state === e.state && x.tone === e.tone, `${tag} ${x.email} : « ${x.state} » (${x.tone})`);
        ok(
          x.pillRadius === '6px' && x.pillHeight === 22 && x.pillContrast >= 4.5,
          `${tag} ${x.email} : pastille BADGE-01 (rayon ${x.pillRadius}, ${x.pillHeight} px, contraste ${x.pillContrast})`,
        );
        if (width === 1440 || x.email !== 'sofia@acme.example')
          ok(e.detail.test(etat), `${tag} ${x.email} : détail « ${norm(x.detail)} »`);
        // Décision UX du 26/12 : une ligne à 1440 ; à 390, le détail passe à la ligne au lieu d'être coupé
        if (width === 1440) ok(x.oneLine, `${tag} ${x.email} : détail sur une ligne`);
        else
          ok(
            x.whole && (x.lines === 1 || x.lines === 2),
            `${tag} ${x.email} : détail entier, 2 lignes au plus (${x.lines})`,
          );
        if (width === 1440) ok(x.whole, `${tag} ${x.email} : détail entier`);
        else if (x.email === 'sofia@acme.example') {
          // Sous 768 px, « Pas envoyée » : la raison seule, la date dans l'infobulle avec la phrase complète
          ok(
            etat === 'Service indisponible' && x.whole,
            `${tag} : raison seule, sans date (${norm(x.detail)})`,
          );
          ok(
            norm(x.subTitle || '') ===
              `Éditeur · Le service d’e‑mail était indisponible : l’invitation n’est pas partie. Le ${jour(iso(-2 * 24 * H), { long: true })}.`,
            `${tag} : date et phrase complète en infobulle (« ${norm(x.subTitle || '')} »)`,
          );
        }
        const vw = width;
        ok(
          x.right <= vw - 16 && x.menuRight <= vw - 16,
          `${tag} ${x.email} : gouttière de 16 px à droite (ligne ${x.right}, ⋯ ${x.menuRight}, écran ${vw})`,
        );
        if (x.email === 'sofia@acme.example')
          ok(
            norm(x.pillTitle || '') ===
              'Le service d’e‑mail était indisponible : l’invitation n’est pas partie.' &&
              x.pillDesc === x.pillTitle,
            `${tag} : phrase complète sur la pastille (title et aria-description)`,
          );
        if (width === 1440) {
          ok(
            // Revue L5-01 : une invitation expirée ne dit plus « En attente »
            x.pending === (x.email === 'paul@acme.example' ? 'Invitation expirée' : 'En attente') &&
              !x.mailInName,
            `${tag} ${x.email} : « ${x.pending} », adresse hors du nom`,
          );
          ok(
            x.rowResend === (x.email === 'marc@acme.example'),
            `${tag} ${x.email} : bouton « Renvoyer » sur la ligne`,
          );
        } else {
          ok(!x.pending && x.mailInName, `${tag} ${x.email} : adresse à la place de « En attente »`);
          ok(!x.rowResend, `${tag} ${x.email} : pas de bouton sur la ligne sous 768 px`);
        }
      }
      ok(
        !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)),
        `${tag} : aucun défilement horizontal`,
      );
      if (SHOTS)
        await p.screenshot({ path: path.join(SHOTS, `equipe-${width}-${theme}.png`), fullPage: true });
      await ctx.close();
    }

  // ===== §7.4 : ordre du menu ⋯ ; §7.3 : un renvoi par heure =====
  {
    const { p, ctx } = await open(admin());
    await p.locator('tr[data-invite]').first().waitFor();
    const row = p.locator('tr[data-invite]', { hasText: 'lea@acme.example' });
    await row.getByRole('button', { name: /Actions/ }).click();
    const items = await p.locator('[role="menu"] [role^="menuitem"]').allTextContents();
    ok(
      JSON.stringify(items.map((x) => x.trim())) ===
        JSON.stringify([
          'Renvoyer l’invitation',
          // Lot F : « Copier le lien » remonte avec les actions
          'Copier le lien d’invitation',
          'Admin',
          'Éditeur',
          'Lecteur',
          'Retirer l’invitation…',
        ]),
      `menu ⋯ dans l’ordre de la spec (${items.map((x) => x.trim()).join(' | ')})`,
    );
    const m = await menuMixte(p);
    ok(
      (m.ordre.match(/\|/g) ?? []).length === 2 && / \| Rôle\[[^\]]+\] \| /.test(m.ordre) && m.forme,
      `lot F : le rôle dans un seul bloc, entre deux filets (${m.ordre})`,
    );
    await p.keyboard.press('Escape');
    const nina = p.locator('tr[data-invite]', { hasText: 'nina@acme.example' });
    await nina.getByRole('button', { name: /Actions/ }).click();
    const item = p.getByRole('menuitem', { name: 'Renvoyer l’invitation' });
    ok(
      (await item.getAttribute('aria-disabled')) === 'true',
      'renvoyée il y a 10 min : élément aria-disabled',
    );
    const help = await item.evaluate((el) =>
      (el.getAttribute('aria-describedby') || '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' '),
    );
    ok(
      /^Renvoyée à \d{2}:\d{2}\. Nouveau renvoi possible à \d{2}:\d{2}\.$/.test(norm(help)),
      `aide du renvoi limité : « ${norm(help)} »`,
    );
    await ctx.close();
  }

  // ===== §7.3 : « Renvoyer » sur la ligne (Demande reçue) =====
  {
    const state = admin();
    const { p, ctx } = await open(state);
    const row = p.locator('tr[data-invite]', { hasText: 'marc@acme.example' });
    await row.getByRole('button', { name: 'Renvoyer', exact: true }).click();
    await p.getByText('Invitation renvoyée à marc@acme.example').waitFor();
    ok(true, 'renvoi : toast « Invitation renvoyée à marc@acme.example »');
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll('tr[data-invite]')]
          .find((tr) => tr.textContent.includes('marc@acme.example'))
          ?.querySelector('.fd-status-badge')?.textContent === 'Envoyée',
    );
    ok(true, 'renvoi : la ligne passe en « Envoyée », la demande est close');
    const inv = state.tables.invitations.find((i) => i.email === 'marc@acme.example');
    ok(
      inv.role === 'viewer' && !!inv.sent_at && (state.inviteEmails || []).some((m) => m.email === inv.email),
      'renvoi : rôle conservé, e‑mail parti',
    );
    ok(Date.parse(inv.expires_at) > Date.now() + 13.9 * 24 * H, 'renvoi : expiration à 14 jours');
    await ctx.close();
  }

  // ===== Échec d'envoi : « Pas envoyée » et toast d'erreur =====
  {
    const { p, ctx } = await open(admin({ inviteTransport: 'fail' }));
    const row = p.locator('tr[data-invite]', { hasText: 'lea@acme.example' });
    await row.getByRole('button', { name: /Actions/ }).click();
    await p.getByRole('menuitem', { name: 'Renvoyer l’invitation' }).click();
    await p.getByText('L’invitation n’a pas pu être envoyée. Réessayez plus tard.').waitFor();
    ok(true, 'échec : toast « L’invitation n’a pas pu être envoyée. Réessayez plus tard. »');
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll('tr[data-invite]')]
          .find((tr) => tr.textContent.includes('lea@acme.example'))
          ?.querySelector('.fd-status-badge')?.textContent === 'Pas envoyée',
    );
    ok(true, 'échec : la ligne passe en « Pas envoyée »');
    await ctx.close();
  }

  // ===== Sous 768 px : « Renvoyer l'invitation » en premier dans le menu =====
  {
    const { p, ctx } = await open(admin(), { width: 390 });
    const row = p.locator('tr[data-invite]', { hasText: 'marc@acme.example' });
    await row.getByRole('button', { name: /Actions/ }).click();
    const first = (await p.locator('[role="menu"] [role^="menuitem"]').first().textContent()).trim();
    ok(first === 'Renvoyer l’invitation', `390 : « Renvoyer l’invitation » en tête du menu (${first})`);
    await ctx.close();
  }

  // ===== Lien « Renvoyer l'invitation » du résumé par e-mail : ligne en surbrillance =====
  {
    const state = admin();
    const marc = state.tables.invitations.find((i) => i.email === 'marc@acme.example');
    const { p, ctx } = await open(state, { route: `/#/settings/members?invite=${marc.id}` });
    await p.locator('tr[data-invite]').first().waitFor();
    const hl = await p.evaluate(() =>
      [...document.querySelectorAll('tr.st-inv-highlight')].map((tr) =>
        tr.querySelectorAll('td')[1].textContent.trim(),
      ),
    );
    const bg = () =>
      p.evaluate(() => getComputedStyle(document.querySelector('tr.st-inv-highlight > td')).backgroundColor);
    const selected = await p.evaluate(() => {
      const s = document.createElement('span');
      s.style.color = 'var(--fd-color-surface-selected)';
      document.body.append(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    });
    ok((await bg()) === selected, `résumé : fond sélectionné (${await bg()})`);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'equipe-surbrillance.png') });
    await p.waitForTimeout(3000);
    ok(
      (await p.locator('tr.st-inv-highlight.is-faded').count()) === 1 && (await bg()) === 'rgba(0, 0, 0, 0)',
      `résumé : la surbrillance s’efface au bout de 2 s (${await bg()})`,
    );
    ok(
      (await p.evaluate(
        () => getComputedStyle(document.querySelector('tr.st-inv-highlight > td')).transitionDuration,
      )) === '0.6s',
      'résumé : effacement en 600 ms',
    );
    ok(
      JSON.stringify(hl) === JSON.stringify(['marc@acme.example']),
      `résumé : ligne en surbrillance (${hl.join()})`,
    );
    await ctx.close();
  }

  // ===== Mouvement réduit : la surbrillance s'efface sans transition =====
  {
    const state = admin();
    const marc = state.tables.invitations.find((i) => i.email === 'marc@acme.example');
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      reducedMotion: 'reduce',
    });
    const p = await ctx.newPage();
    await install(p, state);
    await p.goto(`${APP}/#/settings/members?invite=${marc.id}`);
    await p.locator('tr.st-inv-highlight').waitFor();
    const d = await p.evaluate(
      () => getComputedStyle(document.querySelector('tr.st-inv-highlight > td')).transitionDuration,
    );
    ok(parseFloat(d) <= 0.001, `mouvement réduit : aucune transition (${d})`);
    await ctx.close();
  }

  // ===== §3 : notification de la cloche et son bouton =====
  {
    const state = admin();
    const marc = state.tables.invitations.find((i) => i.email === 'marc@acme.example');
    state.tables.notifications = [
      {
        id: '00000000-0000-4000-8000-00000000aa01',
        workspace_id: state.tables.workspaces[0].id,
        user_id: state.user.id,
        kind: 'invite_request',
        demo_id: null,
        step_id: null,
        comment_id: null,
        alert_id: null,
        actor_id: null,
        data: {
          email: 'm••••@acme.example',
          token: marc.token,
          invitation_id: marc.id,
          workspace: 'Acme Analytics',
        },
        created_at: iso(-H),
        read_at: null,
      },
    ];
    const { p, ctx } = await open(state, { route: '/#/' });
    await p
      .getByRole('button', { name: /^Notifications/ })
      .first()
      .click();
    const text = p.getByText('m••••@acme.example demande une nouvelle invitation à Acme Analytics');
    await text.waitFor();
    ok(true, 'cloche : « m••••@acme.example demande une nouvelle invitation à Acme Analytics »');
    ok(
      !(await p.locator('.nb-text', { hasText: 'marc@acme.example' }).count()),
      'cloche : aucune adresse complète',
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'cloche-demande.png') });
    await p.getByRole('button', { name: 'Renvoyer l’invitation' }).click();
    await p.getByText('Invitation renvoyée', { exact: true }).waitFor();
    ok(
      (state.resent || []).includes('marc@acme.example'),
      'cloche : renvoi fait, toast « Invitation renvoyée »',
    );
    await ctx.close();
  }

  // ===== §3 : réglage « Demandes d'invitation », coché par défaut, pour les propriétaires et admins =====
  {
    const { p, ctx } = await open(admin(), { route: '/#/settings/notifications' });
    const row = p.locator('tr', { hasText: 'Demandes d’invitation' });
    await row.waitFor();
    ok(
      await row.getByRole('switch', { name: 'Demandes d’invitation, dans l’app' }).isChecked(),
      'réglage : dans l’app, coché par défaut',
    );
    await ctx.close();
    const editor = admin();
    editor.tables.workspaces[0].role = 'editor';
    for (const m of editor.tables.members || []) if (m.user_id === editor.user.id) m.role = 'editor';
    const e = await open(editor, { route: '/#/settings/notifications' });
    await e.p.locator('tr', { hasText: 'Réponses' }).waitFor();
    ok(
      !(await e.p.locator('tr', { hasText: 'Demandes d’invitation' }).count()),
      'réglage : absent pour un éditeur',
    );
    await e.ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
