/**
 * « Se connecter avec TutoClick » (docs/ux/specs/extension-connexion-app.md) : page /extension/connexion, 12 états.
 *  - rien ne part vers le serveur avant « Autoriser » ; le code n'est ni affiché, ni gardé, ni dans l'adresse, et ne va
 *    qu'à l'extension figée dans la construction (VITE_EXTENSION_ID) ;
 *  - le titre a le focus à chaque état ; personne non connectée et « Changer de compte » reviennent sur la question.
 * L'extension est imitée (chrome.runtime.sendMessage), la fonction extension-connect aussi. Données fictives.
 * Usage : VITE_EXTENSION_ID=abcdefghijklmnopabcdefghijklmnop pour l'app ;
 *   [THEME=dark] [WIDTH=390] [SHOTS_DIR=…] node e2e/extension-connexion.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const WIDTH = Number(process.env.WIDTH || 1440);
const EXT = process.env.VITE_EXTENSION_ID || 'abcdefghijklmnopabcdefghijklmnop';
const NONCE = '0123456789abcdef0123456789abcdef';
const CODE = 'codefictif0123456789abcdef0123456789abcdef';
const HERE = `/extension/connexion?n=${NONCE}&ext=${EXT}`;
const ASK = 'Autoriser l’extension TutoClick à se connecter à votre compte ?';
const sp = (s) => (s || '').replace(/[\u202f\u00a0]/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  /** check, connect : réponses de l'extension ('muet' : pas de réponse du navigateur) ; server : [statut, corps]. */
  const open = async ({
    path = HERE,
    check = { ok: true },
    connect = { ok: true },
    server = [200, { code: CODE }],
    prepare = () => {},
    wait = true,
  } = {}) => {
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 900 }, locale: 'fr-FR' });
    const page = await ctx.newPage();
    const logs = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => logs.push(m.text()));
    const state = seed();
    state.user.email = 'camille@acme.example';
    state.tables.profiles[0].full_name = 'Camille Martin';
    prepare(state);
    await install(page, state);
    const calls = [];
    const sim = { server, delay: 0 };
    await page.route('**/functions/v1/extension-connect', async (r) => {
      if (r.request().method() === 'OPTIONS') return r.fallback();
      calls.push(r.request().postData());
      if (sim.delay) await new Promise((f) => setTimeout(f, sim.delay));
      if (!sim.server) return r.abort();
      return r.fulfill({
        status: sim.server[0],
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(sim.server[1]),
      });
    });
    await page.addInitScript(
      ({ check, connect }) => {
        window.__sent = [];
        window.__reply = { check, connect };
        window.chrome = window.chrome || {};
        window.chrome.runtime = {
          sendMessage: (id, msg, cb) => {
            if (msg.type === 'fd:ping') return setTimeout(() => cb({ ok: true, version: '0.5.0' }), 10);
            window.__sent.push({ id, msg });
            const r = msg.type === 'fd:connect' ? window.__reply.connect : window.__reply.check;
            setTimeout(() => cb(r === 'muet' ? undefined : r), 10);
          },
        };
      },
      { check, connect },
    );
    await page.goto(`${APP}/#${path}`);
    if (wait) await page.locator('.xc h1').waitFor();
    return { page, state, calls, logs, sim, sent: () => page.evaluate(() => window.__sent) };
  };
  const h1 = async (page, text) => {
    await page.waitForFunction(
      (t) => (document.querySelector('.xc h1')?.textContent || '').replace(/[\u202f\u00a0]/g, ' ') === t,
      text,
    );
    await page.waitForFunction(() => document.activeElement === document.querySelector('.xc h1'));
  };
  const allow = (page) => page.getByRole('button', { name: 'Autoriser' });
  const shot = async (page, name) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/connexion-${name}-${WIDTH}${sfx}.png` });
  };
  const noScroll = (page) =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

  // ===== États 1, 2, 3, 4 : parcours complet =====
  {
    const { page, calls, logs, sim, sent } = await open();
    await h1(page, ASK);
    ok(true, 'état 2 : la question, titre avec le focus');
    const card = page.locator('.xc-card');
    ok(
      /Camille Martin/.test(await card.innerText()) &&
        /camille@acme\.example/.test(await card.innerText()) &&
        (await page.locator('.sidebar, nav').count()) === 0 &&
        (await card.evaluate((e) => e.getBoundingClientRect().width)) <= 420 &&
        (await card.getAttribute('aria-live')) === 'polite',
      'état 2 : nom et adresse du compte, écran seul, carte de 420 px au plus',
    );
    ok(calls.length === 0, 'rien n’est demandé au serveur avant « Autoriser »');
    ok(
      (await sent()).every((x) => x.id === EXT && x.msg.type === 'fd:connect-check'),
      'avant le clic : seulement le contrôle de la demande',
    );
    ok(await noScroll(page), 'état 2 : pas de défilement horizontal');
    await shot(page, '02-question');
    sim.delay = 800;
    await allow(page).click();
    const busy = page.getByRole('button', { name: 'Autoriser' });
    await busy.attendreBrut();
    ok(
      (await busy.getAttribute('aria-busy')) === 'true' &&
        (await page
          .getByRole('status')
          .filter({ hasText: /^Connexion…$/ })
          .count()) === 1 &&
        (await busy.evaluate((e) => e.scrollWidth <= e.clientWidth)) &&
        (await page.getByRole('button', { name: 'Annuler' }).count()) === 0 &&
        sp(await page.locator('.xc h1').innerText()) === ASK,
      'état 3 : « Autoriser » occupé, « Connexion… » annoncé, « Annuler » retiré, titre gardé',
    );
    const look = await busy.evaluate((e) => {
      const lum = (c) => {
        const [r, g, b] = c
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const cs = getComputedStyle(e);
      const [hi, lo] = [lum(cs.color), lum(cs.backgroundColor)].sort((x, y) => y - x);
      return { opacity: cs.opacity, ratio: (hi + 0.05) / (lo + 0.05) };
    });
    ok(
      look.opacity === '1' && look.ratio >= 4.5,
      `état 3 (CNX-01) : bouton occupé plein, texte lisible (${look.ratio.toFixed(1)}:1, opacité ${look.opacity})`,
    );
    await shot(page, '03-en-cours');
    await h1(page, 'L’extension est connectée');
    ok(
      sp(await card.innerText()).includes(
        'Se déconnecter de TutoClick, ici ou dans l’extension, déconnecte les deux.',
      ),
      'état 4 : réussite, déconnexion liée annoncée',
    );
    await shot(page, '04-reussite');
    const all = await sent();
    const last = all[all.length - 1];
    ok(
      last.id === EXT &&
        JSON.stringify(Object.keys(last.msg).sort()) === '["code","nonce","type","v"]' &&
        last.msg.type === 'fd:connect' &&
        last.msg.v === 1 &&
        last.msg.nonce === NONCE &&
        last.msg.code === CODE,
      'message fd:connect : quatre clés, à l’extension figée',
    );
    ok(calls.length === 1 && !calls[0], 'un seul code demandé, corps vide');
    const traces = await page.evaluate(() =>
      [
        location.href,
        document.documentElement.outerHTML,
        JSON.stringify({ ...localStorage }),
        JSON.stringify({ ...sessionStorage }),
        document.cookie,
        JSON.stringify(history.state),
      ].join('\n'),
    );
    ok(!`${traces}${logs.join()}`.includes(CODE), 'code : ni adresse, ni page, ni stockage, ni journal');
    await page.context().close();
  }

  // ===== État 1 : vérification lente =====
  {
    const { page } = await open({ wait: false, check: 'muet' });
    await page.context().close();
    const slow = await open({ wait: false });
    await slow.page.evaluate(() => {
      window.chrome.runtime.sendMessage = () => {};
    });
    await slow.page.goto(`${APP}/#/legal/terms`);
    await slow.page.goto(`${APP}/#${HERE}`);
    await slow.page.getByText('Vérification de la demande…').attendreBrut();
    ok(true, 'état 1 : « Vérification de la demande… » quand elle dure');
    await shot(slow.page, '01-verification');
    await h1(slow.page, 'Extension introuvable dans ce navigateur');
    ok(true, 'état 1 : sans réponse après 5 s, l’extension est dite introuvable');
    await slow.page.context().close();
  }

  // ===== État 5 : annulé =====
  {
    const { page, calls, sent } = await open();
    await h1(page, ASK);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await h1(page, 'Connexion annulée');
    ok(
      calls.length === 0 && (await sent()).every((x) => x.msg.type === 'fd:connect-check'),
      'état 5 : annulé, aucun code, rien d’envoyé',
    );
    await shot(page, '05-annulee');
    await page.context().close();
  }

  // ===== États 6, 7, 8 : refus de l'extension ou de l'adresse, à l'arrivée =====
  for (const [name, opts, title, button] of [
    ['06-expiree', { check: { ok: false, error: 'expired' } }, 'Cette demande a expiré', null],
    ['06-deja-utilisee', { check: { ok: false, error: 'no-request' } }, 'Cette demande a expiré', null],
    ['06-remplacee', { check: { ok: false, error: 'nonce' } }, 'Cette demande a expiré', null],
    ['07-origine', { check: { ok: false, error: 'origin' } }, 'Cette demande n’est pas valable', null],
    ['07-incomplete', { path: '/extension/connexion' }, 'Cette demande n’est pas valable', null],
    [
      '07-autre-extension',
      { path: `/extension/connexion?n=${NONCE}&ext=ponmlkjihgfedcbaponmlkjihgfedcba` },
      'Cette demande n’est pas valable',
      null,
    ],
    ['08-absente', { check: 'muet' }, 'Extension introuvable dans ce navigateur', 'Installer l’extension'],
  ]) {
    const { page, calls, sent } = await open(opts);
    await h1(page, title);
    const install = await page.getByRole('link', { name: 'Installer l’extension' }).count();
    ok(
      calls.length === 0 &&
        (await allow(page).count()) === 0 &&
        // Le lien d'installation n'existe que s'il est configuré
        (button ? install <= 1 : install === 0) &&
        (opts.path ? (await sent()).length === 0 : true) &&
        (await noScroll(page)),
      `état ${name} : « ${title} », aucun code${opts.path ? ', aucun message' : ''}`,
    );
    await shot(page, name);
    await page.context().close();
  }

  // ===== État 6 au clic : la question est restée ouverte plus de 5 minutes =====
  {
    const { page, calls } = await open();
    await h1(page, ASK);
    await page.evaluate(() => (window.__reply.check = { ok: false, error: 'expired' }));
    await allow(page).click();
    await h1(page, 'Cette demande a expiré');
    ok(calls.length === 0, 'demande périmée pendant la question : aucun code créé');
    await page.context().close();
  }

  // ===== États 9 à 12 : refus du serveur ou panne, après « Autoriser » =====
  for (const [name, opts, title, button] of [
    ['09-essais', { server: [429, { error: 'RATE_LIMIT' }] }, 'Trop d’essais', null],
    ['10-serveur', { server: [500, { error: 'SERVER' }] }, 'La connexion n’a pas abouti', 'Réessayer'],
    ['10-reseau', { server: null }, 'La connexion n’a pas abouti', 'Réessayer'],
    ['10-code', { connect: { ok: false, error: 'code' } }, 'La connexion n’a pas abouti', 'Réessayer'],
    [
      '11-lien',
      { server: [409, { error: 'LINK_PENDING' }] },
      'Un lien reçu par e‑mail est en attente',
      'Réessayer',
    ],
    [
      '12-visiteur-serveur',
      { server: [403, { error: 'VISITOR' }] },
      'Ce compte sert seulement à consulter des démos',
      'Changer de compte',
    ],
  ]) {
    const { page, sent, sim } = await open(opts);
    await h1(page, ASK);
    await allow(page).click();
    await h1(page, title);
    const btns = (await page.locator('.xc-actions button').allInnerTexts()).map(sp);
    const connects = (await sent()).filter((x) => x.msg.type === 'fd:connect').length;
    ok(
      btns.join('|') === (button ?? '') &&
        connects === (name === '10-code' ? 1 : 0) &&
        (await noScroll(page)),
      `état ${name} : « ${title} » (${btns.join('|') || 'aucun bouton'})`,
    );
    await shot(page, name);
    if (button === 'Réessayer') {
      sim.server = [200, { code: CODE }];
      await page.getByRole('button', { name: 'Réessayer' }).click();
      await h1(page, ASK);
      ok(
        true,
        `état ${name} : « Réessayer » revient à la question, sans autoriser à la place de la personne`,
      );
    }
    await page.context().close();
  }
  {
    const { page, calls, sent } = await open({
      prepare: (s) => {
        s.user.app_metadata = { kind: 'visitor' };
      },
    });
    await h1(page, 'Ce compte sert seulement à consulter des démos');
    ok(
      calls.length === 0 && (await sent()).length === 0,
      'état 12 : compte visiteur reconnu tout de suite, rien n’est envoyé',
    );
    await page.context().close();
  }

  // ===== « Changer de compte » et personne non connectée : retour sur la question =====
  {
    const { page, state } = await open({
      prepare: (s) => {
        s.passwordSession = true;
      },
    });
    await h1(page, ASK);
    await page.getByRole('button', { name: 'Changer de compte' }).click();
    await page.getByLabel('E‑mail').or(page.locator('input[type=email]')).first().waitFor();
    ok(
      decodeURIComponent(page.url()).endsWith(`/login?redirect=${HERE}`) &&
        state.calls.some((c) => c.path.startsWith('/auth/v1/logout')),
      '« Changer de compte » : déconnecté, connexion ouverte avec la même demande',
    );
    state.user.email = 'hugo@acme.example';
    await page.locator('input[type=email]').first().fill('hugo@acme.example');
    await page.locator('input[type=password]').first().fill('mot-de-passe-fictif');
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await h1(page, ASK);
    ok(
      page.url().endsWith(HERE) && /hugo@acme\.example/.test(await page.locator('.xc-account').innerText()),
      'après la connexion : retour sur la question, avec l’autre compte',
    );
    await page.context().close();
  }

  // ===== Retour de Google ou d'un lien par e-mail : l'adresse de retour garde la demande =====
  // Google et l'e-mail eux-mêmes se vérifient à la main ; ici, l'adresse demandée, puis l'arrivée sur cette adresse
  {
    const { page } = await open({
      wait: false,
      prepare: (s) => {
        s.signedOut = true;
      },
    });
    let asked = '';
    await page.route('**/auth/v1/authorize**', (r) => {
      asked = new URL(r.request().url()).searchParams.get('redirect_to') ?? '';
      return r.fulfill({ status: 200, contentType: 'text/html', body: 'faux Google' });
    });
    await page.getByRole('button', { name: /Google/ }).click();
    await page.getByText('faux Google').waitFor();
    ok(
      new URL(asked).searchParams.get('next') === HERE,
      `non connecté, puis Google : l’adresse de retour garde la demande (${asked})`,
    );
    await page.context().close();
    const back = await open({ wait: false });
    await back.page.goto(asked.replace(/^https?:\/\/[^/]+/, APP));
    await h1(back.page, ASK);
    ok(back.page.url().endsWith(HERE), 'arrivée sur l’adresse de retour : la question, avec la même demande');
    await back.page.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
