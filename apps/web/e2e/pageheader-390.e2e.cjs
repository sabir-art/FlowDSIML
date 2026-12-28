/**
 * r109 B5 (spec recette-r109/ameliorations.md, planche r109-lot-b) : en-tête de page compact sous 768 px. Il remplace,
 * sous 768 px d'écran, la règle COMP-01 §12.1 du 07/12 (deux lignes sous 600 px de barre), qui reste au-delà.
 *  - une ligne de 56 px : titre de 18 px coupé par « … » (titre entier en infobulle), recherche en bouton icône de
 *    44 px, action principale de 44 px de haut ; aucun défilement horizontal ;
 *  - les autres actions (et « Prise en main 2/6 », avec son nom accessible) passent dans « Actions de la page »
 *    (⋯, 44 px), placé dans la barre mobile de l'app juste avant l'aide (décision UX du 24/12), seulement quand la
 *    page a des actions secondaires ; c'est le Menu commun (role menu, lignes de 36 px, flèches, Échap qui rend le
 *    focus) ;
 *  - le sous-titre (informations secondaires) passe sous la barre, en 14 px atténué ;
 *  - la recherche s'ouvre sur toute la largeur avec « ← » et le focus dans le champ ; Échap ou « ← » la referme et
 *    rend le focus au bouton ;
 *  - la première carte de Mes démos commence avant 360 px du haut, son titre visible sans défiler (critère d'A2,
 *    gardé par l'UX le 24/12 : les 300 px de la spec venaient d'un en-tête de 152 px) ;
 *  - à 1 440 px, une ligne de 56 px collante comme avant, titre entier.
 * Pages : Démos, Sandbox, Apprenants, Équipe, Clés d'accès, Analytics, et le Centre de formation (statut collé au
 * titre, adresse et modifications sous la barre).
 * Données fictives. Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/pageheader-390.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const PAGES = {
  Démos: '/#/',
  Sandbox: '/#/sandbox',
  Apprenants: '/#/learners',
  Équipe: '/#/settings/members',
  'Clés d’accès': '/#/settings/keys',
  Analytics: '/#/analytics',
  'Centre de formation': '/#/center',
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
    const acts = h.querySelector('.fd-page-header__actions');
    const items = [...acts.children].filter(
      (c) =>
        !c.matches('.fd-page-header__sep, .fd-page-header__tools') && c.getBoundingClientRect().width > 0,
    );
    const boxes = items.map((c) => {
      const r = c.getBoundingClientRect();
      const btn = c.matches('.fd-btn') ? c : c.querySelector('.fd-btn');
      const b = (btn ?? c).getBoundingClientRect();
      return {
        text: c.textContent.trim() || c.getAttribute('aria-label'),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        w: Math.round(b.width),
        h: Math.round(b.height),
        primary: !!(c.matches('.fd-btn--primary') || c.querySelector('.fd-btn--primary')),
        more: c.matches('.fd-page-header__more'),
        search: c.matches('.ph-search-btn'),
      };
    });
    // « Actions de la page » : dans la barre mobile, juste avant l'aide
    const tm = document.querySelector('.topbar .fd-page-header__more');
    const help = document.querySelector('.topbar__tools .fd-btn--icon');
    const topMore = tm
      ? {
          name: tm.getAttribute('aria-label'),
          w: Math.round(tm.getBoundingClientRect().width),
          h: Math.round(tm.getBoundingClientRect().height),
          beforeHelp:
            !!help &&
            tm.getBoundingClientRect().right <= help.getBoundingClientRect().left &&
            !!(tm.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING),
        }
      : null;
    const sub = document.querySelector('.fd-page-header__sub');
    const sr = sub?.getBoundingClientRect();
    const subInfo = sub?.querySelector('.fd-page-header__info');
    const cs = getComputedStyle(t);
    return {
      compact: h.classList.contains('fd-page-header--compact'),
      topMore,
      narrow: h.classList.contains('fd-page-header--narrow'),
      position: getComputedStyle(h).position,
      whole: t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1,
      h: Math.round(hr.height),
      text: t.textContent,
      tip: t.getAttribute('title'),
      size: cs.fontSize,
      ellipsis: cs.textOverflow,
      oneLine: Math.round(tr.height) <= 30,
      covering: covering.map((e) => e.className || e.tagName),
      actions: boxes,
      // Une seule ligne : chaque action tient dans la barre de 56 px
      inBar: boxes.every((b) => b.top >= hr.top - 1 && b.bottom <= hr.bottom + 1),
      info: !!h.querySelector('.fd-page-header__info'),
      sub: sub
        ? {
            below: sr.top >= hr.bottom - 1,
            size: getComputedStyle(subInfo).fontSize,
            color: getComputedStyle(subInfo).color,
            lines: [...subInfo.children].map((c) => c.className),
          }
        : null,
      muted: (() => {
        const e = document.createElement('span');
        e.style.color = 'var(--fd-color-text-muted)';
        document.body.append(e);
        const c = getComputedStyle(e).color;
        e.remove();
        return c;
      })(),
      scroll: document.documentElement.scrollWidth > innerWidth,
    };
  });

/** Contenu affiché du menu « Plus d'actions » et son aspect (Menu commun). */
const menuLook = (menu) =>
  menu.evaluate((m) => {
    const rows = [...m.children].filter((c) => c.getClientRects().length);
    return {
      role: m.getAttribute('role'),
      listed: rows.map((c) => c.textContent.replace(/\s+/g, ' ').trim()),
      names: rows.map((c) => c.getAttribute('aria-label') || c.textContent.replace(/\s+/g, ' ').trim()),
      ids: m.querySelectorAll('[id]').length,
      rows: rows.map((r) => {
        const cs = getComputedStyle(r);
        return {
          role: r.getAttribute('role'),
          h: Math.round(r.getBoundingClientRect().height),
          border: cs.borderTopWidth,
          shadow: cs.boxShadow,
        };
      }),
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
        m.text === title && m.tip === title && m.covering.length === 0 && !m.scroll,
        `${tag} : titre jamais recouvert, infobulle, aucun défilement horizontal (${JSON.stringify(m)})`,
      );
      if (w === 390) {
        // UX du 28/12 : le Centre seul passe sur deux lignes (titre entier, puis statut et publication)
        if (title === 'Centre de formation')
          ok(
            m.compact && m.h > 80 && m.h <= 100 && m.inBar,
            `${tag} : deux lignes, actions dans la barre (${m.h} px, ${JSON.stringify(m.actions)})`,
          );
        else
          ok(
            m.compact && !m.narrow && m.h === 56 && m.inBar,
            `${tag} : une seule ligne de 56 px, actions dans la barre (${m.h} px, ${JSON.stringify(m.actions)})`,
          );
        ok(
          m.size === '18px' && m.ellipsis === 'ellipsis' && m.oneLine,
          `${tag} : titre de 18 px sur une ligne, coupé par « … » (${m.size}, ${m.ellipsis})`,
        );
        const prim = m.actions.filter((a) => a.primary);
        const others = m.actions.filter((a) => !a.primary && !a.search);
        ok(
          prim.length <= 1 &&
            prim.every((a) => a.h === 44) &&
            m.actions.filter((a) => a.search).every((a) => a.w === 44 && a.h === 44) &&
            // La ligne ne garde que la recherche et le premier primaire ; sans primaire, aucune autre action (recette
            // UX du 24/12 : on ne garde jamais le dernier bouton à sa place)
            !m.actions.some((a) => a.more) &&
            others.length === 0,
          `${tag} : la ligne ne garde que titre, recherche (44 × 44 px) et action principale (44 px) (${JSON.stringify(m.actions)})`,
        );
        ok(
          !m.topMore ||
            (m.topMore.name === 'Actions de la page' &&
              m.topMore.w === 44 &&
              m.topMore.h === 44 &&
              m.topMore.beforeHelp),
          `${tag} : « Actions de la page » (44 px) dans la barre mobile, juste avant l'aide (${JSON.stringify(m.topMore)})`,
        );
        if (m.sub)
          ok(
            m.sub.below && m.sub.size === '14px' && m.sub.color === m.muted && !m.info,
            `${tag} : sous-titre sous la barre, 14 px atténué, hors de la ligne de 56 px (${JSON.stringify(m.sub)})`,
          );
      } else {
        ok(
          !m.compact && !m.narrow && m.h === 56 && m.position === 'sticky' && !m.sub,
          `${tag} : une ligne de 56 px, collante, comme avant (${m.h}, ${m.position})`,
        );
        ok(m.whole, `${tag} : titre entier, jamais coupé par « … » (le titre rétrécit en dernier)`);
      }
      // « ⋯ » seulement quand la page a des actions secondaires
      const withMore = ['Démos', 'Apprenants', 'Centre de formation'];
      if (w === 390)
        ok(
          !!m.topMore === withMore.includes(title),
          `${tag} : « Actions de la page » ${withMore.includes(title) ? 'présent' : 'absent'} dans la barre mobile`,
        );
      else ok(!m.topMore, `${tag} : pas de « ⋯ » dans la barre mobile`);
      // Pages vérifiées d'abord par la spec : l'action principale de chacune
      const expectPrimary = { Démos: /Nouvelle/, Sandbox: /Nouveau/, Apprenants: /Inviter/ };
      if (w === 390 && expectPrimary[title])
        ok(
          m.actions.some((a) => a.primary && expectPrimary[title].test(a.text)),
          `${tag} : action principale visible (${m.actions.map((a) => a.text).join(' | ')})`,
        );

      // Centre : statut sous le titre, aligné à gauche avec lui (UX du 28/12) ; l'adresse puis les modifications non publiées sous la barre
      if (w === 390 && title === 'Centre de formation') {
        const [gauche, dessous] = await p.evaluate(() => {
          const t = document.querySelector('.fd-page-header__title').getBoundingClientRect();
          const pill = document.querySelector('.fd-page-header__after .fd-pill').getBoundingClientRect();
          return [Math.round(pill.left - t.left), Math.round(pill.top - t.bottom)];
        });
        ok(
          Math.abs(gauche) <= 1 && dessous >= 0 && dessous <= 24,
          `${tag} : statut « Publié » sous le titre, à gauche (${gauche}, ${dessous} px)`,
        );
        ok(
          !!m.sub && m.sub.lines[0] === 'cfg-url',
          `${tag} : l'adresse du centre sous la barre (${JSON.stringify(m.sub)})`,
        );
      }

      // Apprenants : deux actions repliées dans « Actions de la page »
      if (w === 390 && title === 'Apprenants') {
        const order = m.actions.map((a) => (a.primary ? 'primaire' : 'autre'));
        ok(order.join() === 'primaire', `${tag} : le primaire seul dans la ligne (${order.join()})`);
        const more = p.getByRole('button', { name: 'Actions de la page' });
        await more.click();
        const menu = p.locator('.fd-page-header__menu');
        await menu.waitFor();
        await p.waitForTimeout(250);
        const look = await menuLook(menu);
        ok(
          look.role === 'menu' &&
            look.rows.every(
              (r) => r.role === 'menuitem' && r.h === 36 && r.border === '0px' && r.shadow === 'none',
            ),
          `${tag} : Menu commun (role menu, lignes de 36 px, sans contour) (${JSON.stringify(look.rows)})`,
        );
        const focusIn = await p.evaluate(() => !!document.activeElement?.closest('.fd-page-header__menu'));
        ok(
          look.listed.join('|') === 'Gérer les formations|Exporter CSV' &&
            focusIn &&
            (await more.getAttribute('aria-expanded')) === 'true',
          `${tag} : « ⋯ » ouvre les actions repliées, sans le primaire, focus dedans (${look.listed.join(' | ')})`,
        );
        await p.keyboard.press('ArrowDown');
        const second = await p.evaluate(() => document.activeElement?.textContent.trim());
        ok(second === 'Exporter CSV', `${tag} : flèche bas passe à la ligne suivante (${second})`);
        if (SHOTS)
          await p.screenshot({
            path: `${SHOTS}/entete-plus-actions${sfx}.png`,
            clip: { x: 0, y: 0, width: 390, height: 300 },
          });
        // Barre remesurée pendant que le menu est ouvert (polices, barre de défilement) : le menu est refait
        await p.evaluate(() => (document.querySelector('.fd-page-header').style.width = '370px'));
        await p.waitForTimeout(250);
        const encore = await menuLook(menu);
        const apres = await p.evaluate(() => ({
          focus: !!document.activeElement?.closest('.fd-page-header__menu'),
          ids: document.querySelectorAll('.fd-page-header__menu [id]').length,
        }));
        ok(
          encore.listed.join('|') === look.listed.join('|') &&
            encore.rows.length > 0 &&
            encore.rows.every((r) => r.role === 'menuitem') &&
            apres.focus &&
            !apres.ids,
          `${tag} : barre remesurée, menu ouvert : mêmes entrées, focus dedans (${encore.listed.join(' | ')} ; ${JSON.stringify(apres)})`,
        );
        await p.evaluate(() => (document.querySelector('.fd-page-header').style.width = ''));
        await p.waitForTimeout(250);
        await p.keyboard.press('Escape');
        await p.waitForTimeout(200);
        ok(
          (await menu.count()) === 0 &&
            (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
              'Actions de la page',
          `${tag} : Échap ferme, le focus revient sur « Actions de la page »`,
        );
      }

      // Démos : recherche au clavier, « Prise en main 2/6 » dans le menu, première carte avant 300 px
      if (w === 390 && title === 'Démos') {
        // Critère d'A2 gardé (décision UX du 24/12) : avant 360 px, titre de la carte visible sans défiler
        const first = await p
          .locator('.demo-card')
          .first()
          .evaluate((e) => ({
            top: Math.round(e.getBoundingClientRect().top),
            title: Math.round(e.querySelector('.demo-link').getBoundingClientRect().bottom),
          }));
        ok(
          first.top < 360 && first.title <= 800,
          `${tag} : première carte de Mes démos avant 360 px, titre visible sans défiler (${JSON.stringify(first)})`,
        );

        const btn = p.getByRole('button', { name: 'Rechercher une démo' });
        await btn.focus();
        await p.keyboard.press('Enter');
        await p.waitForTimeout(300);
        const open = await p.evaluate(() => {
          const h = document.querySelector('.fd-page-header');
          const f = document.querySelector('.ph-search.is-open');
          const back = document.querySelector('.ph-search-back');
          const vis = (e) => !!e && e.getClientRects().length > 0;
          return {
            focus: document.activeElement?.matches('.ph-search input'),
            w: f ? Math.round(f.getBoundingClientRect().width) : 0,
            back: vis(back) && back.getBoundingClientRect().right <= f.getBoundingClientRect().left,
            backName: back?.getAttribute('aria-label'),
            hidden: ['.fd-page-header__title', '.fd-btn--primary', '.ph-search-btn']
              .map((s) => h.querySelector(s))
              .every((e) => !vis(e)),
            h: Math.round(h.getBoundingClientRect().height),
          };
        });
        ok(
          open.focus &&
            open.w >= 300 &&
            open.back &&
            open.backName === 'Fermer la recherche' &&
            open.hidden &&
            open.h === 56,
          `${tag} : la recherche s'ouvre sur toute la largeur, « ← » à gauche, focus dans le champ (${JSON.stringify(open)})`,
        );
        if (SHOTS)
          await p.screenshot({
            path: `${SHOTS}/entete-recherche${sfx}.png`,
            clip: { x: 0, y: 0, width: 390, height: 140 },
          });
        await p.keyboard.type('acc');
        await p.keyboard.press('Escape');
        await p.waitForTimeout(200);
        const esc = await p.evaluate(() => ({
          open: !!document.querySelector('.ph-search.is-open'),
          focus: document.activeElement?.getAttribute('aria-label'),
        }));
        ok(
          !esc.open && esc.focus === 'Rechercher une démo',
          `${tag} : Échap referme la recherche, le focus revient au bouton (${JSON.stringify(esc)})`,
        );
        await p.keyboard.press('Enter');
        await p.waitForTimeout(200);
        await p.getByRole('button', { name: 'Fermer la recherche' }).click();
        await p.waitForTimeout(200);
        const back = await p.evaluate(() => ({
          open: !!document.querySelector('.ph-search.is-open'),
          focus: document.activeElement?.getAttribute('aria-label'),
        }));
        ok(
          !back.open && back.focus === 'Rechercher une démo',
          `${tag} : « ← » referme la recherche, le focus revient au bouton (${JSON.stringify(back)})`,
        );

        const more = p.getByRole('button', { name: 'Actions de la page' });
        await more.click();
        const menu = p.locator('.fd-page-header__menu');
        await menu.waitFor();
        await p.waitForTimeout(250);
        const look = await menuLook(menu);
        ok(
          look.names.some((n) => /^Prise en main 2\/6, 2\s(étapes|étape) sur\s6$/u.test(n)) &&
            look.listed.some((n) => /Prise en main 2\/6/.test(n)) &&
            look.ids === 0 &&
            !look.listed.some((n) => /Rechercher|Nouvelle/.test(n)),
          `${tag} : « Prise en main 2/6 » dans « ⋯ » avec son nom accessible, sans la recherche ni le primaire (${JSON.stringify(look.names)})`,
        );
        if (SHOTS)
          await p.screenshot({
            path: `${SHOTS}/entete-demos-menu${sfx}.png`,
            clip: { x: 0, y: 0, width: 390, height: 260 },
          });
        // « Prise en main » depuis le menu : le panneau s'ouvre ; fermé, le focus revient à « Actions de la page »
        await menu.getByRole('menuitem', { name: /^Prise en main/ }).click();
        const panel = p.locator('#onb-panel');
        await panel.waitFor();
        await p.waitForTimeout(300);
        await p.keyboard.press('Escape');
        await panel.waitFor({ state: 'detached' });
        await p.waitForTimeout(200);
        const refocus = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
        ok(
          refocus === 'Actions de la page',
          `${tag} : « Prise en main » s'ouvre depuis le menu ; fermée, le focus revient à « Actions de la page » (${refocus})`,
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
  // Recette UX du 24/12 (P3) : Apprenants sans parcours à modules, donc sans bouton primaire. La ligne ne garde
  // aucune action ; « Gérer les formations » et « Exporter CSV » passent dans « Actions de la page »
  {
    const ctx = await themedContext(b, { viewport: { width: 390, height: 800 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    seedCenterTables(s);
    for (const path of s.learners?.paths ?? []) path.modules = [];
    await install(p, s);
    await p.goto(`${APP}/#/learners`);
    await p.locator('.fd-page-header').first().waitFor();
    await p.waitForTimeout(800);
    const m = await measure(p);
    ok(
      m.actions.length === 0 && m.topMore?.name === 'Actions de la page',
      `390 px · Apprenants sans primaire : aucune action dans la ligne, tout dans « Actions de la page » (${JSON.stringify(m.actions)})`,
    );
    await p.getByRole('button', { name: 'Actions de la page' }).click();
    const menu = p.locator('.fd-page-header__menu');
    await menu.waitFor();
    await p.waitForTimeout(250);
    const look = await menuLook(menu);
    ok(
      look.listed.join('|') === 'Gérer les formations|Exporter CSV',
      `390 px · Apprenants sans primaire : le menu garde l'ordre de l'en-tête (${look.listed.join(' | ')})`,
    );
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
