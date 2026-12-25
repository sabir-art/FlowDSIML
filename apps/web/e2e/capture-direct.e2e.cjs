/**
 * r013 (docs/ux/specs/capture-en-direct.md, docs/tech/capture-en-direct.md) : les étapes arrivent une par une pendant la
 * capture, sans rien envoyer.
 *  - Mes démos : carte « Capture en cours » en tête (cartes et liste), hors des comptes ; pastille sur la démo complétée ;
 *  - éditeur : étapes provisoires à leur place, suivantes renumérotées, ni panneau ni outil, clavier sans effet, neuf états ;
 *  - vue de la capture : l'aperçu suit la dernière étape, puis l'éditeur prend la place après l'envoi ;
 *  - autre espace, extension ancienne, aucune requête d'écriture ni donnée gardée dans les stockages du site.
 * Extension simulée selon le contrat §4.2, faux Supabase, données fictives.
 * Usage : [THEME=dark] [WIDTH=390] [SHOTS_DIR=…] node e2e/capture-direct.e2e.cjs (VITE_EXTENSION_ID du banc requis)
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const WIDTH = Number(process.env.WIDTH) || 1440;
const SHOTS = process.env.SHOTS_DIR;
const NARROW = WIDTH < 1024;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const NEW = '0b5c1f0e-0000-4000-8000-0000000000f0';
const sid = (n) => `0b5c1f0e-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
const TITLES = [
  'Ouvrir le CRM',
  'Créer un contact',
  '',
  'Remplir la fiche',
  'Enregistrer',
  'Exporter',
  'Terminer',
];

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sp = (s) => s.replace(/[\u00a0\u202f\s]+/g, ' ').trim();

/** Extension simulée : `__live` est l'état de la capture, `__add` celui de l'ajout ; messages gardés dans `__sent`. */
function fakeExtension() {
  window.__sent = [];
  window.__live = { state: 'none' };
  window.__add = { state: 'none', steps: 0, stepIds: [] };
  window.__old = false;
  window.__other = false;
  const draw = (n, w) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = (w * 10) / 16;
    const x = c.getContext('2d');
    x.fillStyle = `hsl(${(n * 47) % 360} 45% 88%)`;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#4f5966';
    x.fillRect(w * 0.08, w * 0.08, w * 0.4, w * 0.05);
    x.fillRect(w * 0.08, w * 0.18, w * 0.6, w * 0.03);
    return c.toDataURL('image/png');
  };
  window.chrome = {
    runtime: {
      sendMessage: (id, msg, cb) => {
        window.__sent.push(msg);
        const l = window.__live;
        let r = { ok: false, error: 'schema' };
        if (msg.type === 'fd:ping') r = { ok: true, version: '0.5.0' };
        if (msg.type === 'fd:add-status') r = { ok: true, ...window.__add };
        if (msg.type === 'fd:add-clear') {
          window.__add = { state: 'none', steps: 0, stepIds: [] };
          window.__live = { state: 'none' };
          r = { ok: true };
        }
        if (msg.type === 'fd:add-focus') r = { ok: true };
        if (!window.__old) {
          if (msg.type === 'fd:live-focus') r = { ok: true };
          if (msg.type === 'fd:live-image')
            r = {
              ok: true,
              image: draw(
                l.steps.findIndex((s) => s.id === msg.id),
                1280,
              ),
            };
          if (msg.type === 'fd:live')
            r =
              l.state === 'none' || (msg.demoId && msg.demoId !== l.demoId)
                ? { ok: true, state: 'none' }
                : {
                    ok: true,
                    ...l,
                    steps: l.steps.map((s, i) =>
                      msg.have.includes(s.id) || l.mode === 'html' ? s : { ...s, thumb: draw(i, 320) },
                    ),
                  };
        }
        // Autre compte dans l'extension : rien, si l'app a bien dit le sien
        if (window.__other && msg.user && /^fd:live/.test(msg.type)) r = { ok: false, error: 'account' };
        setTimeout(() => cb(r), 0);
      },
    },
  };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (path, before) => {
    const data = seed();
    data.tables.workspaces[0].plan_code = 'free';
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(fakeExtension);
    if (before) await page.addInitScript(before.fn, before.arg);
    await install(page, data);
    const writes = [];
    page.on('request', (r) => {
      const u = r.url();
      if (/\/(rest|storage|functions)\/v1\//.test(u) && !['GET', 'HEAD', 'OPTIONS'].includes(r.method()))
        writes.push(`${r.method()} ${u.split('/v1/')[1].slice(0, 60)} ${r.postData() ?? ''}`);
    });
    await page.goto(`${APP}/#${path}`);
    return { data, page, ctx, writes, ws: data.tables.workspaces[0].id };
  };
  const liveOf = (ws, n, p = {}) => ({
    state: 'recording',
    demoId: NEW,
    newDemo: true,
    workspaceId: ws,
    mode: 'clicks',
    afterStepId: null,
    steps: TITLES.slice(0, n).map((title, i) => ({ id: sid(i + 1), title })),
    done: 0,
    ...p,
  });
  /** Change l'état de l'extension, puis demande une lecture (retour sur la page). */
  const set = (page, live, add) =>
    page.evaluate(
      ([l, a]) => {
        if (l) window.__live = l;
        if (a) window.__add = a;
        window.dispatchEvent(new Event('focus'));
      },
      [live, add],
    );
  const shot = async (page, name) => {
    if (!SHOTS) return;
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${name}${sfx}-${WIDTH}.png` });
  };
  const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const axe = async (page, name, part) => {
    const all = new AxeBuilder({ page });
    const r = await (part ? all.include(part) : all).analyze();
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    ok(
      !bad.length,
      `${name} : axe sans violation (${bad.map((v) => `${v.id} ${v.nodes[0]?.target}`).join(' ; ')})`,
    );
  };
  /** Rien de la capture dans les stockages du site. */
  const kept = (page) =>
    page.evaluate(
      (needles) => {
        const all = [localStorage, sessionStorage].flatMap((s) => Object.values({ ...s })).join('\n');
        return needles.filter((x) => all.includes(x));
      },
      ['data:image/', 'Créer un contact', sid(2)],
    );

  // ===== Mes démos =====
  {
    const { page, ctx, ws, writes } = await open('/');
    await demosPretes(page);
    // Sous 480 px, le choix du statut est une liste déroulante : elle montre « Toutes · n »
    const statut = page.getByRole(WIDTH < 480 ? 'combobox' : 'group', { name: 'Statut' });
    const total = () => statut.textContent();
    // Les nombres arrivent avec les démos (squelette avant)
    await statut.filter({ hasText: /Toutes · \d/ }).waitFor();
    const counts = await total();
    ok((await page.locator('.lc-card').count()) === 0, 'Mes démos : aucune carte sans capture');
    await set(page, liveOf(ws, 2));
    const card = page.locator('.lc-card');
    await card.waitFor();
    writes.length = 0;
    ok(
      sp(await card.innerText()) ===
        'Capture en cours En direct 2 étapes · visible seulement dans ce navigateur Voir la capture',
      `carte : textes (${sp(await card.innerText())})`,
    );
    await set(page, liveOf(ws, 7));
    await card.getByText(/^7\s/).waitFor();
    ok(
      (await page.locator('.demo-card').first().getAttribute('class')).includes('lc-card') &&
        (await card.locator('.lc-mos img').count()) === 3 &&
        (await card.getByRole('button').count()) === 0,
      'carte : première de la liste, 3 dernières vignettes, pas de menu',
    );
    ok(
      (await total()) === counts,
      `la carte ne compte pas dans « Toutes · n » (${counts} ; ${await total()})`,
    );
    ok(await fits(page), 'Mes démos : aucun défilement horizontal');
    await shot(page, 'direct-demos');
    await axe(page, 'Mes démos, carte', '.lc-card');
    await set(page, liveOf(ws, 7, { state: 'paused' }));
    await card.getByText('En pause').waitFor();
    await set(page, liveOf(ws, 7, { state: 'sending', done: 4 }));
    await card.getByText('Envoi… 4 sur 7').waitFor();
    ok(true, 'pastille : En pause, puis Envoi… 4 sur 7');
    await page.getByRole('radio', { name: 'Liste' }).click();
    ok(
      (await page.locator('.demo-table').count()) === 1 && (await card.isVisible()),
      'affichage en liste : la carte reste en tête',
    );
    ok(!writes.length, `pendant la capture : aucune écriture vers le serveur (${writes.join(' ; ')})`);
    ok(!(await kept(page)).length, 'rien de la capture dans les stockages du site');
    // Un autre espace : rien
    await set(page, liveOf('0b5c1f0e-0000-4000-8000-0000000000ff', 3));
    await card.waitFor({ state: 'detached' });
    ok(true, 'capture d’un autre espace : la carte ne s’affiche pas');
    // Démo existante : pastille sur sa carte
    await set(page, liveOf(ws, 2, { demoId: DEMO, newDemo: false }));
    await page.locator('.demo-table tr', { hasText: 'Démo CRM' }).getByText('Capture en cours').waitFor();
    ok((await card.count()) === 0, 'ajout à une démo : pastille sur cette démo, pas de carte');
    await ctx.close();
  }
  {
    const { page, ctx, ws } = await open('/');
    await demosPretes(page);
    await set(page, liveOf(ws, 2));
    await page.locator('.lc-card').waitFor();
    await set(page, { state: 'none' });
    await page.getByText('Capture annulée. Aucune étape n’a été envoyée.').waitFor();
    ok((await page.locator('.lc-card').count()) === 0, 'capture annulée : message, la carte disparaît');
    await ctx.close();
  }

  // ===== Éditeur ouvert, ajout d'étapes =====
  if (!NARROW) {
    const pending = {
      fn: (k) => sessionStorage.setItem(k, JSON.stringify({ afterId: null })),
      arg: `tc.addCapture:${DEMO}`,
    };
    const { page, ctx, ws, data, writes } = await open('/demos/' + DEMO + '/edit', {
      fn: ([k, v]) =>
        sessionStorage.getItem('seen') || (sessionStorage.setItem(k, v), sessionStorage.setItem('seen', '1')),
      arg: [pending.arg, JSON.stringify({ afterId: seed().tables.steps[0].id })],
    });
    const first = data.tables.steps[0].id;
    const add = (n, p = {}) => liveOf(ws, n, { demoId: DEMO, newDemo: false, afterStepId: first, ...p });
    const rec = { state: 'recording', steps: 2, stepIds: [] };
    await page.evaluate((a) => (window.__add = a), rec);
    await page.locator('.rail-list .step').first().waitFor();
    await set(page, add(2), rec);
    const rows = page.locator('.rail-list .lc-step');
    await rows.nth(1).waitFor();
    const list = async () =>
      page
        .locator('.rail-list > li')
        .evaluateAll((l) => l.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    const l1 = await list();
    ok(
      /^1 /.test(l1[0]) &&
        /^2 Ouvrir le CRM Étape 2, Ouvrir le CRM, Non envoyée/.test(l1[1]) &&
        /^3 Créer un contact/.test(l1[2]) &&
        l1[3].startsWith('Les prochaines arriveront ici') &&
        /^4 /.test(l1[4]),
      `liste : 2 étapes provisoires après l’étape 1, suivantes renumérotées (${l1.join(' | ')})`,
    );
    ok(
      (await page.getByRole('button', { name: /^Étape\s3, Créer un contact, Non envoyée$/ }).count()) === 1,
      'nom accessible « Étape 3, Créer un contact, Non envoyée »',
    );
    const band = page.locator('.lc-band');
    ok(
      sp(await band.innerText()) ===
        'Capture en cours · 2 étapes Elles s’ajoutent ici au fil de vos clics. Vous pourrez les modifier après l’envoi. Revenir à la capture Annuler l’ajout' &&
        (await band.getAttribute('role')) === 'status',
      'bandeau « Capture en cours · 2 étapes »',
    );
    await set(page, add(3), rec);
    await rows.nth(2).waitFor();
    ok(
      (await rows.nth(2).innerText()).includes('Étape') &&
        (await page.locator('[aria-live="polite"]', { hasText: /1\snouvelle étape/ }).count()) === 1,
      'arrivée annoncée ; sans titre sûr, « Étape 4 »',
    );
    writes.length = 0;
    await rows.nth(1).click();
    const note = page.locator('.cap-live-note');
    await note.waitFor();
    await page.waitForFunction(() => document.querySelector('.lc-stage__shot img')?.naturalWidth === 1280);
    ok(
      sp(await note.innerText()) ===
        'Étape 3 Non envoyée Cette étape est encore dans votre navigateur. Elle sera modifiable après l’envoi.' &&
        !(await page.locator('.ed-rail').count()) &&
        !(await page.locator('#canvas').isVisible()),
      'étape provisoire choisie : image en grand, une phrase à la place du panneau, aucun outil',
    );
    const before = await list();
    for (const k of [
      'Delete',
      'Backspace',
      'Alt+ArrowDown',
      'Alt+ArrowUp',
      'Control+d',
      'Control+x',
      'h',
      'b',
      'z',
      'Alt+1',
    ])
      await page.keyboard.press(k);
    await page.waitForTimeout(300);
    ok(
      JSON.stringify(await list()) === JSON.stringify(before) && (await note.isVisible()) && !writes.length,
      `clavier sans effet sur une étape provisoire (${writes.join(' ; ')})`,
    );
    ok(await fits(page), 'éditeur : aucun défilement horizontal');
    await shot(page, 'direct-editeur');
    await axe(page, 'éditeur, étape provisoire');
    await page.locator('.rail-list .step').first().click();
    await page.locator('#canvas').waitFor();
    ok((await note.count()) === 0, 'une vraie étape choisie : le canevas et les outils reviennent');
    // États du bandeau
    const states = [
      [
        add(3, { state: 'paused' }),
        'Capture en pause · 3 étapes Reprenez-la depuis la barre de l’extension. Revenir à la capture',
      ],
      [
        add(3, { state: 'review' }),
        'Vérification en cours · 3 étapes Relisez les zones floutées dans l’onglet de vérification, puis envoyez. Ouvrir la vérification',
      ],
      [add(3, { state: 'sending', done: 2 }), 'Envoi… 2 sur 3 Gardez ce navigateur ouvert jusqu’à la fin.'],
      [
        add(3, { state: 'stopped', done: 2 }),
        'L’envoi s’est arrêté à 2 sur 3 Rien n’est perdu. Il reprendra là où il s’est arrêté, sans doublon. Réessayer',
      ],
    ];
    for (const [l, text] of states) {
      await set(page, l, { ...rec, state: l.state === 'paused' ? 'recording' : 'review' });
      await page.waitForFunction(
        (k) => document.querySelector('.lc-band')?.classList.contains(`lc-band--${k}`),
        l.state,
      );
      ok(sp(await band.innerText()) === text, `bandeau ${l.state} (${sp(await band.innerText())})`);
      if (l.state === 'sending') {
        const bar = band.getByRole('progressbar');
        ok(
          (await bar.getAttribute('aria-valuenow')) === '2' &&
            (await bar.getAttribute('aria-valuemax')) === '3' &&
            (await page.getByRole('button', { name: /^Étape\s2, Ouvrir le CRM, Envoyée$/ }).count()) === 1,
          'envoi : barre 2 sur 3, badge « Envoyée »',
        );
      }
      await shot(page, `direct-bandeau-${l.state}`);
    }
    await band.getByRole('button', { name: 'Réessayer' }).click();
    ok(
      await page.evaluate(() => window.__sent.some((m) => m.type === 'fd:live-focus')),
      '« Réessayer » met devant l’onglet de vérification',
    );
    // Limite du plan Free (30) : étapes de la démo et provisoires
    const many = (n) =>
      add(0, { steps: Array.from({ length: n }, (_, i) => ({ id: sid(i + 1), title: '' })) });
    const own = data.tables.steps.filter((s) => s.demo_id === DEMO && !s.deleted_at).length;
    await set(page, many(30 - own - 3), rec);
    await page.locator('.lc-band--limitNear').waitFor();
    ok(
      sp(await band.innerText()).startsWith(
        'Encore 3 étapes possibles Le plan Free permet 30 étapes par démo.',
      ) && (await band.getByRole('link', { name: 'Voir les plans' }).count()) === 1,
      `limite proche (${sp(await band.innerText())})`,
    );
    await set(page, many(30 - own), rec);
    await page.locator('.lc-band--limitFull').waitFor();
    ok(
      sp(await band.innerText()).startsWith('Limite de 30 étapes atteinte'),
      `limite atteinte (${sp(await band.innerText())})`,
    );
    await axe(page, 'éditeur, limite atteinte');
    await shot(page, 'direct-limite');
    // Envoi terminé : les vraies étapes prennent la place, sans doublon
    const made = [1, 2].map((n) => ({
      ...data.tables.steps[0],
      id: sid(n),
      demo_id: DEMO,
      title: TITLES[n - 1],
      position: 50 + n,
    }));
    data.tables.steps.push(...made);
    await set(page, add(2, { state: 'sent' }), { state: 'sent', steps: 2, stepIds: made.map((s) => s.id) });
    await page.locator('.lc-band').waitFor({ state: 'detached' });
    const l2 = await list();
    ok(
      (await rows.count()) === 0 &&
        /^2 Ouvrir le CRM Nouveau/.test(l2[1]) &&
        /^3 Créer un contact/.test(l2[2]) &&
        l2.length === own + 2,
      `après l’envoi : étapes à leur place, sans doublon (${l2.join(' | ')})`,
    );
    await ctx.close();
  }
  if (!NARROW) {
    // Annulation, puis extension trop ancienne
    const { page, ctx, ws } = await open('/demos/' + DEMO + '/edit', {
      fn: ([k, v]) => {
        sessionStorage.setItem(k, v);
        window.__add = { state: 'recording', steps: 3, stepIds: [] };
        window.__old = true;
      },
      arg: [`tc.addCapture:${DEMO}`, JSON.stringify({ afterId: null })],
    });
    const band = page.locator('.lc-band');
    await band.getByText('Capture en cours · 3').waitFor();
    ok(
      sp(await band.innerText()) ===
        'Capture en cours · 3 étapes Elles arriveront à la fin de la capture. Mettez l’extension à jour pour les voir arriver une à une. Revenir à la capture Annuler l’ajout',
      `extension ancienne (${sp(await band.innerText())})`,
    );
    void ws;
    await band.getByRole('button', { name: 'Annuler l’ajout' }).click();
    await page.locator('.lc-band--cancelled').waitFor();
    ok(
      sp(await band.innerText()) === 'Capture annulée Aucune étape n’a été envoyée.' &&
        (await page.locator('.lc-here').count()) === 0,
      'annulée : bandeau d’information, le repère disparaît',
    );
    await ctx.close();
  }

  // ===== Vue de la capture =====
  {
    const { page, ctx, ws, data, writes } = await open('/capture');
    await page.getByRole('heading', { name: 'Aucune capture en cours' }).waitFor();
    ok(
      (await page.getByRole('link', { name: 'Retour à Mes démos' }).count()) >= 1,
      'sans capture : état vide et retour à Mes démos',
    );
    // Envoi fini juste avant l'ouverture de la page : l'extension le dit encore, la page ne bouge pas
    await set(page, liveOf(ws, 2, { state: 'sent', done: 2 }));
    await page.waitForTimeout(500);
    ok(
      (await page.evaluate(() => location.hash)) === '#/capture' && !(await page.locator('.lc-step').count()),
      'envoi déjà fini à l’ouverture : état vide, pas de renvoi vers l’éditeur',
    );
    await set(page, liveOf(ws, 3));
    const rows = page.locator('.lcv-list .lc-step');
    await rows.nth(2).waitFor();
    writes.length = 0;
    ok(
      sp(await page.locator('.lc-band').innerText()) ===
        'Rien n’est encore envoyé Les étapes restent dans ce navigateur jusqu’à votre vérification. Vous les modifierez dans l’éditeur après l’envoi.',
      'bandeau « Rien n’est encore envoyé »',
    );
    const on = () => page.locator('.lc-step[aria-current="step"]').innerText().then(sp);
    if (!NARROW) {
      ok((await on()).startsWith('3 Étape 3'), 'l’aperçu est sur la dernière étape');
      await set(page, liveOf(ws, 4));
      await rows.nth(3).waitFor();
      ok((await on()).startsWith('4 Remplir la fiche'), 'une étape arrive : l’aperçu suit');
      await rows.nth(0).click();
      await set(page, liveOf(ws, 5));
      await rows.nth(4).waitFor();
      ok((await on()).startsWith('1 Ouvrir le CRM'), 'étape choisie : l’aperçu y reste');
    } else ok(!(await page.locator('.lcv-stage').isVisible()), 'fenêtre étroite : la liste seule');
    ok(
      (await fits(page)) &&
        (await page
          .locator('.lcv-bar')
          .evaluate((e) => e.scrollWidth <= e.clientWidth && e.offsetHeight < 64)),
      'vue de la capture : aucun défilement horizontal, barre sur une ligne',
    );
    if (!NARROW)
      ok(
        await page.evaluate(() => {
          const [a, b] = ['.lc-stage__shot img', '.lc-stage > p'].map((q) =>
            document.querySelector(q).getBoundingClientRect(),
          );
          return a.bottom <= b.top;
        }),
        'aperçu : l’image ne recouvre pas la ligne du dessous',
      );
    await shot(page, 'direct-vue');
    await axe(page, 'vue de la capture');
    await set(page, liveOf(ws, 5, { mode: 'html' }));
    await page.waitForTimeout(300);
    await set(page, liveOf(ws, 5, { state: 'sending', done: 4 }));
    await page.locator('.lc-band--sending').waitFor();
    await shot(page, 'direct-vue-envoi');
    ok(
      !writes.length && !(await kept(page)).length,
      `rien d’envoyé ni de gardé par la page (${writes.join(' ; ')})`,
    );
    // Envoi fini : le véritable éditeur
    data.tables.demos.push({ ...data.tables.demos.find((d) => d.id === DEMO), id: NEW, title: 'Démo reçue' });
    data.tables.steps.push({
      ...data.tables.steps[0],
      id: sid(1),
      demo_id: NEW,
      title: TITLES[0],
      position: 0,
    });
    await set(page, liveOf(ws, 5, { state: 'sent', done: 5 }));
    await page.waitForFunction((d) => location.hash === `#/demos/${d}/edit`, NEW);
    await page.getByText('Démo envoyée. Vous pouvez la modifier.').waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'ed-page-title');
    ok(true, 'après l’envoi : éditeur ouvert, message, focus sur le titre');
    await ctx.close();
  }
  {
    // Extension connectée à un autre compte : rien n'est montré, sans message d'erreur
    const { page, ctx, ws } = await open('/capture');
    await page.getByRole('heading', { name: 'Aucune capture en cours' }).waitFor();
    await page.evaluate(() => (window.__other = true));
    await set(page, liveOf(ws, 2));
    await page.waitForTimeout(800);
    ok(
      (await page.locator('.lc-step, .lc-band').count()) === 0 &&
        (await page.getByRole('heading', { name: 'Aucune capture en cours' }).count()) === 1,
      'autre compte dans l’extension : ni étape, ni bandeau',
    );
    ok(
      await page.evaluate(() =>
        window.__sent.filter((m) => m.type === 'fd:live').every((m) => m.user === 'u-alice'),
      ),
      'chaque demande porte le compte de l’app',
    );
    await ctx.close();
  }
  {
    // HTML : pas d'image avant l'envoi
    const { page, ctx, ws } = await open('/capture');
    await page.getByRole('heading', { name: 'Aucune capture en cours' }).waitFor();
    await set(page, liveOf(ws, 2, { mode: 'html' }));
    await page.locator('.lcv-list .lc-step').nth(1).waitFor();
    ok(
      (await page.locator('.lc-step__th svg').count()) === 2 &&
        (NARROW ||
          sp(await page.locator('.lc-stage__shot').innerText()).includes('Aperçu de la page après l’envoi.')),
      'capture HTML : icône de page et nom de l’écran',
    );
    await shot(page, 'direct-vue-html');
    // Envoi fini pendant que la page était masquée : la base dit que la démo n'existe pas, la vue reste vide
    await set(page, { state: 'none' });
    await page.locator('.lc-band--cancelled').waitFor();
    ok(true, 'capture annulée : bandeau et état vide');
    await ctx.close();
  }
  ok(!errors.length, `aucune erreur JS (${errors.join(' ; ')})`);
  await b.close();
})();
