/**
 * Barres de capture en fenêtre étroite (captures d'écran, HTML, Sandbox, vidéo), contre le faux Supabase.
 * À 1 280, 900, 720, 660, 640, 600 et 500 px de large (500 px : largeur minimale d'une fenêtre de Chrome), au repos puis
 * en pause :
 *  - la barre tient dans la fenêtre ;
 *  - aucun contrôle visible ne dépasse de la barre ;
 *  - deux contrôles visibles ne se chevauchent jamais ;
 *  - en pause, la phrase d'état n'est jamais coupée : « Vos clics ne sont pas capturés », ou « Clics non
 *    capturés » quand la barre est repliée (fit-1), ou masquée (fit-2) ; en vidéo, « L'écran et le son ne
 *    sont pas enregistrés », ou « Rien n'est enregistré » ;
 *  - le nom accessible de la barre garde le mode (« Sandbox en cours »…), même quand son nom n'est plus affiché ;
 *  - « Terminer » et Pause restent visibles ; « Ajouter cette page » aussi en HTML et en Sandbox, à partir de
 *    600 px (en dessous, la barre ne garde que le point, « Autres pages », Pause et Terminer : pages liées B).
 * E8 (docs/ux/specs/ext-lot-e) : plus de trait `.sep` ; deux éléments voisins sont à 8 px au moins l'un de l'autre,
 *  et le bouton Pause (ou « Reprendre ») à 16 px au moins de ce qui le précède.
 * Chaque largeur est mesurée deux fois : avec la police du poste, puis avec une police élargie d'environ 25 %
 * (une machine à la police système plus large, comme le runner de la CI, ne doit rien faire chevaucher).
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1, faux flux d'onglet pour la vidéo).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const SHOTS = process.env.SHOTS_DIR;
const WS = '11111111-1111-1111-1111-111111111111';
const WIDTHS = [1280, 900, 720, 660, 640, 600, 500];
const CASES = [
  {
    key: 'captures',
    label: 'Capture d’écrans en cours',
    start: { mode: 'clicks' },
    must: ['.pause', '.fin'],
  },
  {
    key: 'html',
    label: 'Capture en cours · Page interactive',
    start: { mode: 'html' },
    kind: 'guided',
    must: ['.pause', '.fin', '.cap'],
  },
  {
    key: 'sandbox',
    label: 'Sandbox en cours',
    start: { mode: 'html' },
    kind: 'sandbox',
    must: ['.pause', '.fin', '.cap', '.lk-btn'],
  },
  {
    key: 'video',
    label: 'Vidéo en cours',
    start: { mode: 'video', streamId: 'fd-e2e-faux-flux' },
    must: ['.fin'],
  },
];

/** Géométrie de la barre : débordements, chevauchements, contrôles attendus visibles. */
const measure = (page, must) =>
  page.evaluate((must) => {
    const host = [...document.querySelectorAll('[data-fd-ui]')].find((h) =>
      h.shadowRoot?.querySelector('.bar'),
    );
    const bar = host?.shadowRoot.querySelector('.bar');
    if (!bar) return { missing: true };
    const seen = (e) => {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 1 && r.height > 1;
    };
    const b = bar.getBoundingClientRect();
    // Feuilles visibles : boutons, puces, textes (un conteneur n'est pas comparé à ses propres enfants)
    const leaves = [
      ...bar.querySelectorAll(
        'button, .dot, .nm, .nmi, .pill, .note, .chip, .sep, [role=radiogroup], .t, .g',
      ),
    ]
      .filter(seen)
      .filter(
        (e) =>
          !e.parentElement.closest('button, [role=radiogroup]') ||
          !bar.contains(e.parentElement.closest('button, [role=radiogroup]')),
      );
    const name = (e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`;
    const out = [];
    const over = [];
    for (const e of leaves) {
      const r = e.getBoundingClientRect();
      if (r.left < b.left - 1 || r.right > b.right + 1) out.push(name(e));
    }
    for (let i = 0; i < leaves.length; i++)
      for (let j = i + 1; j < leaves.length; j++) {
        const a = leaves[i].getBoundingClientRect();
        const c = leaves[j].getBoundingClientRect();
        if (leaves[i].contains(leaves[j]) || leaves[j].contains(leaves[i])) continue;
        const w = Math.min(a.right, c.right) - Math.max(a.left, c.left);
        const h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
        if (w > 1 && h > 1) over.push(`${name(leaves[i])} / ${name(leaves[j])}`);
      }
    // E8 : écarts entre voisins (de gauche à droite), et avant le bouton Pause
    const line = [...leaves].sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);
    const tight = [];
    let beforePause = null;
    for (let i = 1; i < line.length; i++) {
      const gap = line[i].getBoundingClientRect().left - line[i - 1].getBoundingClientRect().right;
      const isPause = line[i].classList.contains('pause');
      if (isPause) beforePause = Math.round(gap * 10) / 10;
      if (gap < (isPause ? 16 : 8) - 0.5)
        tight.push(`${name(line[i - 1])} → ${name(line[i])} : ${Math.round(gap * 10) / 10}`);
    }
    return {
      sep: bar.querySelectorAll('.sep').length,
      tight,
      beforePause,
      inside: b.left >= 0 && b.right <= innerWidth,
      out,
      over,
      // Phrase de pause : texte visible et coupure éventuelle (aucune phrase d'état coupée par « … »)
      pause: (() => {
        const pz = bar.querySelector('.pz');
        if (!pz || !seen(pz)) return null;
        const shown = [...pz.querySelectorAll('span')].filter(seen).map((e) => e.textContent.trim());
        return { text: shown.join(' | '), cut: pz.scrollWidth > pz.clientWidth + 1 };
      })(),
      // Nom accessible de la barre et nom du mode affiché ou non (replié : il reste dans le nom accessible)
      label: bar.getAttribute('aria-label'),
      nameShown: (() => {
        const nm = bar.querySelector('.nm');
        const r = nm.getBoundingClientRect();
        return getComputedStyle(nm).display !== 'none' && r.width > 2 ? nm.textContent.trim() : null;
      })(),
      // 0.4.26 : icône du mode, à la place de son nom quand la barre est repliée ; nom en infobulle
      iconShown: (() => {
        const i = bar.querySelector('.nmi');
        return !!i && getComputedStyle(i).display !== 'none' && !!i.querySelector('svg');
      })(),
      nameTip: bar.querySelector('.st')?.title ?? null,
      fit: [...bar.classList].filter((c) => c.startsWith('fit-')).join(' '),
      gone: must.filter((q) => !bar.querySelector(q) || !seen(bar.querySelector(q))),
      named: must.every((q) => {
        const e = bar.querySelector(q);
        return !!e && !!(e.innerText.trim() || e.getAttribute('aria-label') || e.title);
      }),
    };
  }, must);

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  for (const c of CASES) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto('http://localhost:54400/page');
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(
      async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
    );
    await popup.evaluate(
      async (a) => {
        if (a.kind) await chrome.storage.local.set({ 'fd.htmlKind': a.kind, 'fd.htmlNoticeOk': true });
        return chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Barre',
          tabId: a.tabId,
          ...a.start,
        });
      },
      { WS, tabId, start: c.start, kind: c.kind },
    );
    await page.bringToFront();
    const found = await page
      .waitForFunction(
        () => [...document.querySelectorAll('[data-fd-ui]')].some((h) => h.shadowRoot?.querySelector('.bar')),
        null,
        { timeout: 20000 },
      )
      .then(
        () => true,
        () => false,
      );
    ok(found, `${c.key} · la barre s’affiche`);
    if (!found) {
      await ctx.close();
      continue;
    }
    // HTML et Sandbox : la première page se copie, puis la bulle « Prête » laisse la barre au repos
    await page.waitForTimeout(c.kind ? 5000 : 1200);
    // Phrase de pause du mode : la vidéo dit ce que la pause change (recette UX du lot 7)
    const [LONG, SHORT] =
      c.key === 'video'
        ? ['L’écran et le son ne sont pas enregistrés', 'Rien n’est enregistré']
        : ['Vos clics ne sont pas capturés', 'Clics non capturés'];
    for (const state of ['repos', 'pause']) {
      if (state === 'pause') {
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:pause' }));
        await page.waitForTimeout(600);
      }
      // Deux passes : police du poste, puis police très élargie (lettres espacées de 3 px, environ 25 % de
      // plus). Le repli est mesuré par script (fitBar) : la barre doit tenir quelle que soit la police.
      for (const font of ['normale', 'large']) {
        const tag = font === 'large' ? ' · police large' : '';
        await page.evaluate((large) => {
          for (const h of document.querySelectorAll('[data-fd-ui]')) {
            const root = h.shadowRoot;
            if (!root?.querySelector('.bar')) continue;
            root.querySelector('#fd-e2e-large')?.remove();
            if (!large) continue;
            const st = document.createElement('style');
            st.id = 'fd-e2e-large';
            st.textContent = '.bar,.bar *{letter-spacing:3px!important}';
            root.append(st);
          }
        }, font === 'large');
        for (const w of WIDTHS) {
          await page.setViewportSize({ width: w, height: 700 });
          await page.waitForTimeout(250);
          // En pause, le milieu de la barre laisse la place à « Vos clics ne sont pas capturés »
          const must = c.must.filter(
            (q) => (state === 'repos' || q === '.pause' || q === '.fin') && (w >= 600 || q !== '.cap'),
          );
          const m = await measure(page, must);
          if (SHOTS)
            await page.screenshot({
              path: `${SHOTS}/barre-${c.key}-${state}-${w}${font === 'large' ? '-large' : ''}.png`,
            });
          // Phrase de pause : entière, ou courte, ou masquée, jamais coupée ; courte seulement si la barre est repliée
          if (state === 'pause' && m.pause)
            ok(
              [LONG, SHORT].includes(m.pause.text) &&
                !m.pause.cut &&
                (m.pause.text === SHORT) === (m.fit === 'fit-1'),
              `${c.key} · pause · ${w} px${tag} : phrase d’état entière, ou courte si la barre est repliée (${JSON.stringify(m.pause)}, ${m.fit || 'complète'})`,
            );
          if (state === 'pause' && w >= 900 && font === 'normale')
            ok(
              m.pause?.text === LONG,
              `${c.key} · pause · ${w} px : phrase entière en fenêtre large, « ${LONG} »`,
            );
          // Le mode reste dans le nom accessible de la barre, et à l'écran tant que la barre n'est pas repliée à fond
          ok(
            m.label === c.label &&
              (m.nameShown !== null || m.fit.includes('fit-2') || w < 600) &&
              // 0.4.26 : en Page interactive et en Sandbox, le nom replié laisse son icône ; jamais les deux
              (!['html', 'sandbox'].includes(c.key) ||
                state !== 'repos' ||
                (m.iconShown === (m.nameShown === null && m.fit.includes('fit-2')) && !!m.nameTip)),
            `${c.key} · ${state} · ${w} px${tag} : nom accessible « ${c.label} », nom du mode affiché sauf barre repliée (${m.label} ; ${m.nameShown} ; ${m.fit || 'complète'})`,
          );
          ok(
            m.sep === 0 && !m.tight.length && (m.beforePause === null || m.beforePause >= 15.5),
            `${c.key} · ${state} · ${w} px${tag} : pas de trait, 8 px au moins entre voisins, 16 px avant Pause (${m.sep} trait ; avant Pause : ${m.beforePause} ; trop près : ${JSON.stringify(m.tight)})`,
          );
          ok(
            !m.missing && m.inside && !m.out.length && !m.over.length && !m.gone.length && m.named,
            `${c.key} · ${state} · ${w} px${tag} : barre dans la fenêtre, rien ne dépasse ni ne se chevauche, actions visibles et nommées (${JSON.stringify(m)})`,
          );
        }
      }
    }
    await ctx.close();
  }
})();
