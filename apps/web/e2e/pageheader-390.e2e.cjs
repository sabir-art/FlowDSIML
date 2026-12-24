/**
 * COMP-01 §12.1 (règle UX du 07/12, dette « titre coupé à 390 px ») : PageHeader de moins de 600 px de large.
 *  - ligne 1 : titre jamais recouvert (entier, ou deux lignes au plus puis « … » avec le titre en infobulle),
 *    statut collé au titre, informations secondaires sur une ligne de 13 px coupée par « … » ;
 *  - ligne 2 : actions alignées à droite, primaire à droite, boutons de 40 px au contenu (jamais pleine largeur),
 *    une seule ligne ; ce qui ne tient pas passe dans « Plus d'actions » (40 px), juste avant le primaire ;
 *  - aucun défilement horizontal ; à 1 440 px, une ligne de 56 px comme avant.
 * Retouches UX (13649830) : « Plus d'actions » ouvre le Menu commun (role menu, lignes de 36 px, sans contour) ;
 * une page sans action ni information garde sa barre de 56 px ; sous 600 px la barre n'est plus collante (elle
 * l'est à 1 440 px) ; ordre de rétrécissement : le titre en dernier (« Centre de formation » entier à 1 440 px).
 * Pages : Apprenants (regroupement), Centre de formation (cas témoin), Démos, Équipe (sans action).
 * Données fictives. Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/pageheader-390.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const PAGES = {
  Apprenants: '/#/learners',
  'Centre de formation': '/#/center',
  Démos: '/#/',
  Équipe: '/#/settings/members',
};

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Mesures de l'en-tête de page. */
const measure = (p) =>
  p.evaluate(() => {
    const h = document.querySelector('.fd-page-header');
    const hr = h.getBoundingClientRect();
    const t = h.querySelector('.fd-page-header__title, .fd-crumb__current');
    const tr = t.getBoundingClientRect();
    const inter = (a, b) =>
      a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    // Rien ne recouvre le titre : aucun autre élément visible de l'en-tête ne croise sa boîte
    const covering = [...h.querySelectorAll('*')].filter((e) => {
      if (e === t || t.contains(e) || e.contains(t) || !e.getClientRects().length) return false;
      return inter(e.getBoundingClientRect(), tr);
    });
    const lh = parseFloat(getComputedStyle(t).lineHeight) || 21;
    const acts = h.querySelector('.fd-page-header__actions');
    const ar = acts.getBoundingClientRect();
    const items = [...acts.children].filter(
      (c) =>
        !c.matches('.fd-page-header__sep, .fd-page-header__tools') && c.getBoundingClientRect().width > 0,
    );
    const boxes = items.map((c) => {
      const r = c.getBoundingClientRect();
      const btn = c.matches('.fd-btn') ? c : c.querySelector('.fd-btn');
      return {
        text: c.textContent.trim() || c.getAttribute('aria-label'),
        left: r.left,
        right: r.right,
        top: r.top,
        w: r.width,
        h: Math.round((btn ?? c).getBoundingClientRect().height),
        primary: !!(c.matches('.fd-btn--primary') || c.querySelector('.fd-btn--primary')),
        more: c.matches('.fd-page-header__more'),
      };
    });
    const info = h.querySelector('.fd-page-header__info');
    const ir = info?.getBoundingClientRect();
    const right = items.length ? Math.max(...boxes.map((b) => b.right)) : 0;
    return {
      narrow: h.classList.contains('fd-page-header--narrow'),
      position: getComputedStyle(h).position,
      // Titre entier : aucune coupure par « … » (largeur de contenu contenue dans la boîte)
      whole: t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1,
      h: Math.round(hr.height),
      text: t.textContent,
      tip: t.getAttribute('title'),
      lines: Math.round(tr.height / lh),
      covering: covering.map((e) => e.className || e.tagName),
      actions: boxes,
      line2: boxes.every((b) => b.top >= tr.bottom - 1),
      rightAligned:
        !items.length || Math.abs(right - (hr.right - parseFloat(getComputedStyle(h).paddingRight))) <= 1,
      primaryLast:
        !boxes.some((b) => b.primary) || boxes.reduce((a, b) => (b.right > a.right ? b : a)).primary,
      fullWidth: boxes.some((b) => b.w >= ar.width - 1 && ar.width > 200),
      info: info
        ? {
            oneLine: Math.round(ir.height) <= 21,
            size: getComputedStyle(info).fontSize,
            ellipsis: getComputedStyle(info).textOverflow,
            belowTitle: ir.top >= tr.bottom - 1,
            // Centre (recette UX de e1988134) : sous 480 px, l'adresse et « n modifications non publiées » ont
            // chacune leur ligne ; chaque ligne est mesurée à part
            lines: [...info.children].map((c) => ({
              cls: c.className,
              oneLine: Math.round(c.getBoundingClientRect().height) <= 21,
              size: getComputedStyle(c).fontSize,
              ellipsis: getComputedStyle(c).textOverflow,
            })),
          }
        : null,
      scroll: document.documentElement.scrollWidth > innerWidth,
    };
  });

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const w of [390, 1440]) {
    for (const [title, route] of Object.entries(PAGES)) {
      const ctx = await themedContext(b, { viewport: { width: w, height: 800 }, locale: 'fr-FR' });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      const s = seed();
      seedCenterTables(s);
      await install(p, s);
      await p.goto(`${APP}${route}`);
      await p.locator('.fd-page-header').first().waitFor();
      await p.waitForTimeout(800);
      const m = await measure(p);
      const tag = `${w} px · ${title}`;
      ok(
        m.text === title && m.tip === title && m.covering.length === 0 && m.lines <= 2 && !m.scroll,
        `${tag} : titre jamais recouvert, deux lignes au plus, infobulle, aucun défilement horizontal (${JSON.stringify(m)})`,
      );
      if (w === 390 && !m.actions.length && !m.info) {
        ok(
          !m.narrow && m.h === 56 && m.position === 'sticky',
          `${tag} : sans action ni information, une seule ligne de 56 px (${m.h}, ${m.position})`,
        );
      } else if (w === 390) {
        ok(
          m.narrow && m.position === 'static',
          `${tag} : barre de moins de 600 px, deux lignes, non collante (${m.position})`,
        );
        if (m.actions.length)
          ok(
            m.line2 &&
              m.rightAligned &&
              m.primaryLast &&
              !m.fullWidth &&
              // 40 px, ou la cible de 44 px d'un contrôle qui l'a déjà (anneau de la prise en main, Démos)
              m.actions.every((a) => a.h >= 40 && a.h <= 44) &&
              // Une seule ligne : toutes les actions se chevauchent verticalement (centrées, hauteurs 40 à 44 px)
              Math.max(...m.actions.map((a) => a.top)) < Math.min(...m.actions.map((a) => a.top + a.h)),
            `${tag} : actions en ligne 2, alignées à droite, primaire à droite, 40 px (44 au plus), jamais pleine largeur, une seule ligne (${JSON.stringify(m.actions)})`,
          );
        if (m.info && title === 'Centre de formation' && m.info.lines.some((l) => l.cls === 'cfg-pending'))
          // Sous 480 px : l'adresse (coupée par « … ») puis les modifications non publiées, une ligne de 13 px chacune
          ok(
            m.info.belowTitle &&
              m.info.lines.length === 2 &&
              m.info.lines[0].cls === 'cfg-url' &&
              m.info.lines[0].ellipsis === 'ellipsis' &&
              m.info.lines[1].cls === 'cfg-pending' &&
              m.info.lines.every((l) => l.oneLine && l.size === '13px'),
            `${tag} : adresse puis modifications non publiées, une ligne de 13 px chacune sous le titre, adresse coupée par « … » (${JSON.stringify(m.info)})`,
          );
        else if (m.info)
          ok(
            m.info.oneLine && m.info.size === '13px' && m.info.ellipsis === 'ellipsis' && m.info.belowTitle,
            `${tag} : informations secondaires sur une ligne de 13 px sous le titre, coupée par « … » (${JSON.stringify(m.info)})`,
          );
      } else {
        ok(
          !m.narrow && m.h === 56 && m.position === 'sticky',
          `${tag} : une ligne de 56 px, collante, comme avant (${m.h}, ${m.position})`,
        );
        ok(m.whole, `${tag} : titre entier, jamais coupé par « … » (le titre rétrécit en dernier)`);
      }
      // Cas témoin : statut collé au titre
      if (w === 390 && title === 'Centre de formation') {
        const gap = await p.evaluate(() => {
          const t = document.querySelector('.fd-page-header__title').getBoundingClientRect();
          const pill = document.querySelector('.fd-page-header__after .fd-pill').getBoundingClientRect();
          return Math.round(pill.left - t.right);
        });
        ok(gap >= 0 && gap <= 12, `${tag} : statut « Publié » collé au titre (${gap} px)`);
      }
      // Apprenants : trois actions qui ne tiennent pas, « Plus d'actions » juste avant le primaire
      if (w === 390 && title === 'Apprenants') {
        const order = m.actions.map((a) => (a.more ? 'plus' : a.primary ? 'primaire' : 'autre'));
        ok(
          order.join() === 'plus,primaire' && m.actions[0].h === 40,
          `${tag} : « Plus d’actions » (40 px) juste avant le primaire, les autres regroupés (${order.join()})`,
        );
        const more = p.getByRole('button', { name: 'Plus d’actions' });
        await more.click();
        const menu = p.locator('.fd-page-header__menu');
        await menu.waitFor();
        await p.waitForTimeout(250);
        const listed = await menu.evaluate((m) =>
          [...m.children]
            // Ce qui est vraiment affiché, pas l'attribut hidden
            .filter((c) => c.getClientRects().length)
            .map((c) => c.textContent.trim()),
        );
        // Menu commun : role menu, lignes de 36 px, icône de 16 px, sans contour par ligne
        const look = await menu.evaluate((m) => {
          const rows = [...m.children].filter((c) => c.getClientRects().length);
          return {
            role: m.getAttribute('role'),
            rows: rows.map((r) => {
              const cs = getComputedStyle(r);
              const svg = r.querySelector('svg')?.getBoundingClientRect();
              return {
                role: r.getAttribute('role'),
                h: Math.round(r.getBoundingClientRect().height),
                border: cs.borderTopWidth,
                shadow: cs.boxShadow,
                icon: svg ? Math.round(svg.width) : 16,
              };
            }),
          };
        });
        ok(
          look.role === 'menu' &&
            look.rows.every(
              (r) =>
                r.role === 'menuitem' &&
                r.h === 36 &&
                r.border === '0px' &&
                r.shadow === 'none' &&
                r.icon === 16,
            ),
          `${tag} : Menu commun (role menu, lignes de 36 px, icône de 16 px, sans contour) (${JSON.stringify(look)})`,
        );
        const focusIn = await p.evaluate(() => !!document.activeElement?.closest('.fd-page-header__menu'));
        ok(
          listed.join('|') === 'Gérer les formations|Exporter CSV' &&
            focusIn &&
            (await more.getAttribute('aria-expanded')) === 'true',
          `${tag} : « Plus d’actions » ouvre les actions regroupées, sans le primaire, focus dedans (${listed.join(' | ')})`,
        );
        await p.keyboard.press('ArrowDown');
        const second = await p.evaluate(() => document.activeElement?.textContent.trim());
        ok(second === 'Exporter CSV', `${tag} : flèche bas passe à la ligne suivante (${second})`);
        if (SHOTS)
          await p.screenshot({
            path: `${SHOTS}/entete-plus-actions${sfx}.png`,
            clip: { x: 0, y: 0, width: 390, height: 300 },
          });
        await p.keyboard.press('Escape');
        await p.waitForTimeout(200);
        ok(
          (await menu.count()) === 0 &&
            (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Plus d’actions',
          `${tag} : Échap ferme, le focus revient sur « Plus d’actions »`,
        );
      }
      if (SHOTS)
        await p.screenshot({
          path: `${SHOTS}/entete-${route.replace(/\W+/g, '-')}${w}${sfx}.png`,
          clip: { x: 0, y: 0, width: w, height: 260 },
        });
      await ctx.close();
    }
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
