/**
 * INVITE-01 §6 : page d'un lien d'invitation, ses 6 cas et la demande d'une nouvelle invitation.
 * Faux Supabase, données fictives (.example). Clair et sombre, 1440 et 390 px.
 * Usage : [SHOTS_DIR=…] node e2e/invitation-etats.e2e.cjs
 */
const { chromium } = require('playwright');
const path = require('path');
const { install, seed } = require('./fake-supabase.cjs');
const { jour, heure } = require('./_dates.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) => s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

const WS = 'Acme Analytics';
const year = new Date().getFullYear();
const CASES = {
  expired: {
    token: '00000000-0000-4000-8000-0000000000a1',
    status: {
      state: 'expired',
      workspace: WS,
      inviter: 'Camille M.',
      email: 'c••••@acme.example',
      at: `${year}-11-12T10:00:00Z`,
    },
    title: 'Cette invitation a expiré',
    body: 'Elle était valable jusqu’au 12 novembre. Demandez-en une nouvelle à Camille M. : votre demande lui arrivera dans l’app et par e‑mail.',
    ctx: ['Espace', WS, 'Invité par', 'Camille M.', 'Adresse', 'c••••@acme.example'],
    actions: ['Demander une nouvelle invitation', 'Retour à l’accueil'],
    tone: 'warning',
  },
  revoked: {
    token: '00000000-0000-4000-8000-0000000000b1',
    status: {
      state: 'revoked',
      workspace: WS,
      inviter: 'Camille M.',
      email: 'c••••@acme.example',
      at: `${year}-11-20T10:00:00Z`,
    },
    title: 'Cette invitation a été annulée',
    body: 'L’espace Acme Analytics l’a retirée. Si c’est une erreur, demandez-en une nouvelle à Camille M.',
    ctx: ['Espace', WS, 'Invité par', 'Camille M.', 'Adresse', 'c••••@acme.example'],
    actions: ['Demander une nouvelle invitation', 'Retour à l’accueil'],
    tone: 'warning',
  },
  accepted: {
    token: '00000000-0000-4000-8000-0000000000c1',
    signedIn: true,
    status: { state: 'accepted', workspace: WS, at: `${year}-11-03T10:00:00Z` },
    title: 'Vous avez déjà rejoint Acme Analytics',
    body: 'Cette invitation a été acceptée le 3 novembre avec votre compte.',
    ctx: [],
    actions: ['Ouvrir l’espace'],
    tone: 'success',
  },
  wrong_account: {
    token: '00000000-0000-4000-8000-0000000000d1',
    signedIn: true,
    status: {
      state: 'wrong_account',
      workspace: WS,
      inviter: 'Camille M.',
      email: 'c••••@acme.example',
      me: 'a••••@acme.example',
    },
    title: 'Cette invitation est adressée à un autre compte',
    body: 'Elle a été envoyée à c••••@acme.example. Vous êtes connecté avec a••••@acme.example.',
    ctx: ['Espace', WS, 'Invité par', 'Camille M.'],
    actions: ['Changer de compte', 'Se déconnecter'],
    tone: 'warning',
  },
  replaced: {
    token: '00000000-0000-4000-8000-0000000000e2',
    status: { state: 'replaced', workspace: WS, email: 'c••••@acme.example', at: `${year}-11-25T10:00:00Z` },
    title: 'Ce lien a été remplacé',
    body: 'Une invitation plus récente vous a été envoyée le 25 novembre. Ouvrez le dernier e‑mail reçu de TutoClick.',
    ctx: ['Espace', WS, 'Adresse', 'c••••@acme.example'],
    actions: ['Retour à l’accueil'],
    tone: 'neutral',
  },
  invalid: {
    token: 'lien-abime',
    status: { state: 'invalid' },
    title: 'Ce lien n’est pas valide',
    body: 'Il a peut-être été copié en partie. Demandez un nouveau lien à la personne qui vous a invité.',
    ctx: [],
    actions: ['Retour à l’accueil'],
    tone: 'neutral',
  },
};

const statuses = () => Object.fromEntries(Object.values(CASES).map((c) => [c.token, c.status]));

/** Contenu visible de la page : tuile, titre, phrase, encadré, actions, rayons. */
const read = (p) =>
  p.evaluate(() => {
    const main = document.querySelector('#main');
    const tile = main.querySelector('.inv-tile');
    const radius = getComputedStyle(document.documentElement).getPropertyValue('--fd-radius-control').trim();
    const actions = [...main.querySelectorAll('.inv-actions button, .inv-actions a')];
    return {
      h1: main.querySelector('h1')?.textContent ?? '',
      focused: document.activeElement === main.querySelector('h1'),
      body: main.querySelector('.auth-sub')?.textContent ?? '',
      tile: tile
        ? { cls: tile.className, hidden: tile.getAttribute('aria-hidden'), w: tile.offsetWidth }
        : null,
      ctx: [...main.querySelectorAll('.inv-ctx dt, .inv-ctx dd')].map((x) => x.textContent),
      dl: !!main.querySelector('dl.inv-ctx'),
      actions: actions.map((a) => a.textContent.trim()),
      radii: actions
        .filter((a) => a.classList.contains('btn'))
        .map((a) => getComputedStyle(a).borderTopLeftRadius === radius),
      heights: actions.filter((a) => a.classList.contains('btn')).map((a) => a.offsetHeight),
      html: document.body.innerHTML,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (c, { theme = 'light', width = 1440, extra = {} } = {}) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    await ctx.addInitScript((t) => localStorage.setItem('fd.theme', t), theme);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const state = { ...seed(), signedOut: !c.signedIn, inviteStatus: statuses(), ...extra };
    await install(p, state);
    await p.goto(`${APP}/#/invite/${c.token}`);
    await p.locator('#main h1').waitFor();
    await p.waitForTimeout(300);
    return { p, ctx, state };
  };

  // ===== Les 6 cas, clair et sombre, 1440 et 390 =====
  for (const [name, c] of Object.entries(CASES))
    for (const theme of ['light', 'dark'])
      for (const width of [1440, 390]) {
        const { p, ctx } = await open(c, { theme, width });
        const r = await read(p);
        const tag = `${name} (${theme}, ${width})`;
        ok(r.h1 === c.title, `${tag} : titre « ${r.h1} »`);
        ok(norm(r.body) === norm(c.body), `${tag} : phrase « ${norm(r.body)} »`);
        ok(JSON.stringify(r.ctx) === JSON.stringify(c.ctx), `${tag} : contexte ${JSON.stringify(r.ctx)}`);
        ok(c.ctx.length === 0 || r.dl, `${tag} : contexte en liste de définitions`);
        ok(
          JSON.stringify(r.actions) === JSON.stringify(c.actions),
          `${tag} : actions ${JSON.stringify(r.actions)}`,
        );
        ok(
          !!r.tile &&
            r.tile.hidden === 'true' &&
            r.tile.w === 40 &&
            (c.tone === 'neutral'
              ? !/inv-tile--/.test(r.tile.cls)
              : r.tile.cls.includes(`inv-tile--${c.tone}`)),
          `${tag} : tuile d’icône ${c.tone}, 40 px, décorative`,
        );
        ok(r.radii.every(Boolean), `${tag} : boutons au rayon --fd-radius-control`);
        ok(
          r.heights.every((h) => h >= 44),
          `${tag} : boutons de 44 px au moins (${r.heights.join(', ')})`,
        );
        ok(r.focused, `${tag} : le titre a le focus à l’arrivée`);
        ok(!r.overflow, `${tag} : aucun défilement horizontal`);
        // §4 : aucune adresse complète dans le DOM
        ok(
          !/[a-z0-9._-]+@acme\.example/i.test(r.html.replace(/[a-z]••••@acme\.example/g, '')),
          `${tag} : aucune adresse complète`,
        );
        if (name === 'invalid')
          ok(!r.html.includes(WS) && !r.html.includes('Camille'), `${tag} : ni espace ni personne`);
        if (SHOTS && theme === 'light' && width === 1440)
          await p.screenshot({ path: path.join(SHOTS, `invite-${name}.png`) });
        if (SHOTS && theme === 'dark' && width === 390)
          await p.screenshot({ path: path.join(SHOTS, `invite-${name}-390-sombre.png`), fullPage: true });
        await ctx.close();
      }

  // ===== Demande d'une nouvelle invitation =====
  {
    const { p, ctx, state } = await open(CASES.expired);
    await p.getByRole('button', { name: 'Demander une nouvelle invitation' }).click();
    await p.locator('h1', { hasText: 'Demande envoyée à Camille M.' }).waitFor();
    const r = await read(p);
    ok(r.focused, 'confirmation : le titre reprend le focus');
    ok(
      norm(r.body) ===
        'Vous recevrez un nouvel e‑mail d’invitation dès que cette personne l’aura renvoyée. Vous pourrez redemander dans 24 h si rien n’arrive.',
      `confirmation : phrase « ${norm(r.body)} »`,
    );
    ok(
      (await p.locator('.auth-sub[role="status"]').count()) === 1,
      'confirmation : annoncée (role="status")',
    );
    ok(
      JSON.stringify(r.ctx) === JSON.stringify(['Espace', WS, 'Adresse', 'c••••@acme.example']),
      `confirmation : contexte ${JSON.stringify(r.ctx)}`,
    );
    ok(
      JSON.stringify(r.actions) === JSON.stringify(['Retour à l’accueil']),
      'confirmation : retour à l’accueil',
    );
    ok(state.inviteRequestNotifications === 1, 'la demande crée la notification de la personne qui a invité');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'invite-confirmation.png') });
    // Seconde demande dans les 24 h : « déjà demandé »
    await p.reload();
    await p.getByRole('button', { name: 'Demander une nouvelle invitation' }).click();
    await p.locator('h1', { hasText: 'Demande envoyée' }).waitFor();
    const again = norm(await p.locator('.auth-sub').textContent());
    const le = state.inviteRequests[0].at;
    ok(
      again ===
        `Vous avez déjà demandé une nouvelle invitation le ${jour(le, { long: true })} à ${heure(le)}. Vous pourrez redemander à partir de ${heure(le)} demain.`,
      `seconde demande : « ${again} »`,
    );
    ok(state.inviteRequestNotifications === 1, 'seconde demande : aucune nouvelle notification');
    await ctx.close();
  }
  // Demande déjà faite : la page s'ouvre directement sur la confirmation
  {
    const at = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const c = { ...CASES.revoked, status: { ...CASES.revoked.status, requested_at: at } };
    const { p, ctx } = await open(c, {
      extra: { inviteStatus: { ...statuses(), [c.token]: c.status } },
    });
    const r = await read(p);
    ok(r.h1 === 'Demande envoyée à Camille M.', `déjà demandée : confirmation à l’ouverture (« ${r.h1} »)`);
    ok(/Vous pourrez redemander à partir de/.test(norm(r.body)), 'déjà demandée : heure du prochain essai');
    ok(!r.actions.includes('Demander une nouvelle invitation'), 'déjà demandée : pas de bouton de demande');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'invite-deja-demandee.png') });
    await ctx.close();
  }
  // Limite par connexion : le message apparaît au-delà de 5 demandes
  {
    const { p, ctx } = await open(CASES.revoked, {
      extra: {
        inviteRequests: [1, 2, 3, 4, 5].map((i) => ({ token: `autre-${i}`, at: new Date().toISOString() })),
      },
    });
    await p.getByRole('button', { name: 'Demander une nouvelle invitation' }).click();
    const alert = p.locator('[role="alert"]');
    await alert.waitFor();
    ok(
      norm(await alert.textContent()) ===
        'Trop de demandes depuis cette connexion. Réessayez dans une heure.',
      'limite : message au-delà de 5 demandes',
    );
    ok(
      await p.getByRole('button', { name: 'Demander une nouvelle invitation' }).isEnabled(),
      'limite : le bouton reste actif',
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'invite-limite.png') });
    await ctx.close();
  }
  // Échec d'envoi : erreur sous le bouton, bouton actif
  {
    const { p, ctx } = await open(CASES.expired, { extra: { inviteRequestFail: true } });
    await p.getByRole('button', { name: 'Demander une nouvelle invitation' }).click();
    const alert = p.locator('[role="alert"]');
    await alert.waitFor();
    ok(
      norm(await alert.textContent()) === 'La demande n’a pas pu être envoyée. Réessayez dans un instant.',
      'échec : message sous le bouton',
    );
    ok(
      await p.getByRole('button', { name: 'Demander une nouvelle invitation' }).isEnabled(),
      'échec : le bouton reste actif',
    );
    await ctx.close();
  }
  // Mauvais compte : « Changer de compte » déconnecte et ouvre la connexion, l'invitation en attente
  {
    const { p, ctx } = await open(CASES.wrong_account);
    await p.getByRole('button', { name: 'Changer de compte' }).click();
    await p.waitForURL(/#\/login\?redirect=/);
    ok(
      decodeURIComponent(p.url()).endsWith(`/invite/${CASES.wrong_account.token}`),
      'changer de compte : connexion avec l’invitation en attente',
    );
    await ctx.close();
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
