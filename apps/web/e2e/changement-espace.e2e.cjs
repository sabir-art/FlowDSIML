/**
 * Correctif client : changer d'espace dans le sélecteur ramène toujours sur Démos (#/) du nouvel espace,
 * avec un toast discret ; la page de l'ancien espace est abandonnée (données et requêtes). Données fictives.
 * CHOIX-01 : l'espace actif est un choix unique coché, fond teinté ; tuile de 20 px (moins de 28 px), donc pas de
 * pastille mais une coche de fin de 16 px (règle « texte seul », verdict UX du 07/12) ; initiale entière, tuiles alignées.
 * Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/changement-espace.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const state = seed();
  const ws1 = state.tables.workspaces[0];
  state.tables.workspaces.push({ ...ws1, id: 'ws-2', name: 'Antenne Sud', slug: 'antenne-sud' });
  state.tables.members.push({ ...state.tables.members[0], workspace_id: 'ws-2', role: 'owner' });
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await install(p, state);

  // Les vues d'une démo n'ont plus la barre latérale (§9, §1) : le changement d'espace se fait depuis
  // une page de l'application
  for (const route of ['/#/media', '/#/settings/brand', '/#/learners', '/#/']) {
    await p.goto(`${APP}${route}`);
    await p.waitForTimeout(1200);
    const from = (await p.locator('.ws-switch b').textContent()).trim();
    const to = from === 'Antenne Sud' ? ws1.name : 'Antenne Sud';
    await p.locator('.ws-switch').click();
    await p.getByRole('menuitemradio', { name: to }).click();
    await p.waitForTimeout(600);
    ok(/#\/$/.test(p.url()), `${route} → Démos du nouvel espace (${p.url().split('#')[1]})`);
    ok((await p.locator('.ws-switch b').textContent()).trim() === to, `espace actif : ${to}`);
    ok(
      (await p.locator('.toasts .toast-text').allTextContents()).some((x) =>
        x.includes(`Vous êtes maintenant dans l’espace ${to}`),
      ),
      'toast « Vous êtes maintenant dans l’espace … »',
    );
    ok(
      await p.evaluate(
        () =>
          !!document.activeElement?.closest('.ws-wrap, #main') || document.activeElement === document.body,
      ),
      'focus sur le sélecteur ou la page, jamais perdu dans un menu fermé',
    );
  }
  // Choisir l'espace déjà actif : rien ne change
  await p.goto(`${APP}/#/settings/brand`);
  await p.waitForTimeout(1000);
  const cur = (await p.locator('.ws-switch b').textContent()).trim();
  await p.locator('.ws-switch').click();
  await p.getByRole('menuitemradio', { name: cur }).click();
  await p.waitForTimeout(300);
  ok(/settings\/brand/.test(p.url()), 'même espace : on reste sur la page');

  // CHOIX-01 : menu des espaces, à 1 440 et à 390 px
  for (const w of [1440, 390]) {
    await p.setViewportSize({ width: w, height: 900 });
    await p.goto(`${APP}/#/media`);
    await p.waitForTimeout(1000);
    // À 390 px, le sélecteur est dans le tiroir de navigation
    if (w === 390) {
      await p.locator('.topbar [aria-controls="sidebar"]').click();
      await p.waitForTimeout(400);
    }
    const active = (await p.locator('.ws-switch b').textContent()).trim();
    await p.locator('.ws-switch').click();
    await p.getByRole('menuitemradio').first().waitFor();
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const rgb = (v) => {
        probe.style.color = v;
        return getComputedStyle(probe).color;
      };
      const want = rgb(
        'color-mix(in srgb, var(--fd-prune-500) 8%, var(--fd-color-surface-raised, var(--fd-color-surface)))',
      );
      const primary = rgb('var(--fd-color-primary)');
      probe.remove();
      const rows = [...document.querySelectorAll('[role="menuitemradio"]')].map((r) => {
        const logo = r.querySelector('.ws-logo').getBoundingClientRect();
        const end = r.querySelector('.menu-item__end svg');
        const e = end?.getBoundingClientRect();
        const label = [...r.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        const range = document.createRange();
        if (label) range.selectNodeContents(label);
        return {
          name: r.textContent.trim(),
          checked: r.getAttribute('aria-checked'),
          bg: getComputedStyle(r).backgroundColor,
          left: Math.round(logo.left - r.getBoundingClientRect().left),
          // Plus de pastille : la tuile ne contient que son initiale
          dot: !!r.querySelector('.ws-logo *'),
          initial: r.querySelector('.ws-logo').textContent,
          end: e
            ? {
                w: Math.round(e.width),
                h: Math.round(e.height),
                right: label ? e.left >= range.getBoundingClientRect().right : false,
                color: getComputedStyle(end).color,
              }
            : null,
        };
      });
      return { rows, want, primary };
    });
    const on = m.rows.filter((r) => r.checked === 'true');
    const off = m.rows.filter((r) => r.checked === 'false');
    ok(
      on.length === 1 &&
        on[0].name.includes(active) &&
        off.length === m.rows.length - 1 &&
        on[0].bg === m.want &&
        off.every((r) => r.bg !== m.want && r.end === null) &&
        on[0].end?.w === 16 &&
        on[0].end?.h === 16 &&
        on[0].end.right &&
        on[0].end.color === m.primary &&
        m.rows.every((r) => !r.dot && r.initial.length === 1 && r.left === m.rows[0].left),
      `${w} px · CHOIX-01 : espace actif coché (aria-checked), fond teinté, coche de fin de 16 px à droite, aucune pastille, initiale entière, tuiles alignées (${JSON.stringify(m)})`,
    );
    if (SHOTS) {
      const list = p.locator('.menu-list').last();
      const bb = await list.boundingBox();
      await p.screenshot({
        path: `${SHOTS}/espace-menu${w === 390 ? '-390' : ''}${sfx}.png`,
        clip: {
          x: 0,
          y: 0,
          width: Math.min(w, Math.ceil(bb.x + bb.width + 24)),
          height: Math.ceil(bb.y + bb.height + 24),
        },
      });
    }
    await p.keyboard.press('Escape');
  }
  ok(errors.length === 0, `aucune erreur JavaScript (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.log(`NOT OK - ${e.message.split('\n')[0]}`);
  process.exit(1);
});
