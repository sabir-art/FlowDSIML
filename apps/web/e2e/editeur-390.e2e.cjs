/**
 * LOT3-01 (maquette lot3-editeur edition-390, recette UX du 16/12) : éditeur sur écran étroit, en clair et en sombre,
 * à 390 et 768 px. Faux Supabase, données fictives.
 *  - barre de 56 px en haut, pleine largeur, fond de la barre de navigation : retour « Démos » (icône, cible de
 *    44 px, nom « Retour à Démos »), titre de la démo en h1, « Partager » à droite ;
 *  - l'avis « L'éditeur s'utilise sur ordinateur » est un encart sous la barre (bordure, surface-sunken), et non
 *    plus un écran centré ;
 *  - Publier et Voir la démo sous l'encart, puis les commentaires ; aucun débordement horizontal ; axe sans violation ;
 *  - Partager ouvre sa fenêtre ; le retour mène à la liste des démos.
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` ${JSON.stringify(extra)}` : ''}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  for (const theme of ['light', 'dark'])
    for (const width of [390, 768]) {
      const tag = `${theme} ${width} px`;
      const ctx = await b.newContext({
        viewport: { width, height: 844 },
        colorScheme: theme,
        locale: 'fr-FR',
      });
      await ctx.addInitScript((t) => {
        try {
          localStorage.setItem('fd.theme', t);
        } catch {}
      }, theme);
      const p = await ctx.newPage();
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await install(p, seed());
      await p.goto(`${APP}/#/demos/${DEMO}/edit`);
      const bar = p.locator('.editor-narrow__bar');
      await bar.waitFor();
      await p.waitForTimeout(500);

      const g = await p.evaluate(() => {
        const r = (s) => document.querySelector(s)?.getBoundingClientRect();
        const bar = document.querySelector('.editor-narrow__bar');
        const nav = getComputedStyle(document.documentElement).getPropertyValue('--fd-color-nav-bg').trim();
        const probe = document.createElement('div');
        probe.style.background = nav;
        document.body.append(probe);
        const navBg = getComputedStyle(probe).backgroundColor;
        probe.remove();
        const notice = document.querySelector('.editor-narrow__notice');
        const ns = getComputedStyle(notice);
        const sunken = document.createElement('div');
        sunken.style.background = 'var(--fd-color-surface-sunken)';
        document.body.append(sunken);
        const sunkenBg = getComputedStyle(sunken).backgroundColor;
        sunken.remove();
        return {
          bar: r('.editor-narrow__bar'),
          barBg: getComputedStyle(bar).backgroundColor,
          navBg,
          back: r('.editor-narrow__back'),
          title: document.querySelector('h1')?.textContent,
          h1s: document.querySelectorAll('h1').length,
          share: r('.editor-narrow__bar .fd-btn'),
          notice: r('.editor-narrow__notice'),
          noticeBorder: ns.borderTopWidth,
          noticeBg: ns.backgroundColor,
          sunkenBg,
          acts: r('.editor-narrow__acts'),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      ok(
        Math.round(g.bar.top) === 0 &&
          Math.round(g.bar.height) === 56 &&
          Math.round(g.bar.width) === width &&
          g.barBg === g.navBg,
        `${tag} · barre de 56 px en haut, pleine largeur, fond de navigation`,
        g,
      );
      ok(
        g.back.width >= 44 && g.back.height >= 44 && g.back.left < 16,
        `${tag} · retour à gauche, cible de 44 px`,
        g.back,
      );
      ok(
        (await bar.getByRole('link', { name: 'Retour à Démos' }).count()) === 1 &&
          g.title === 'Démo CRM' &&
          g.h1s === 1,
        `${tag} · « Retour à Démos » et titre de la démo en h1`,
        g.title,
      );
      ok(
        Math.round(width - g.share.right) === 16 &&
          (await bar.getByRole('button', { name: 'Partager' }).count()) === 1,
        `${tag} · Partager à droite de la barre`,
        g.share,
      );
      ok(
        g.notice.top >= g.bar.bottom + 15 &&
          g.noticeBorder === '1px' &&
          g.noticeBg === g.sunkenBg &&
          Math.round(g.notice.left) === 16 &&
          (await p.getByRole('heading', { name: 'L’éditeur s’utilise sur ordinateur' }).count()) === 1,
        `${tag} · l’avis est un encart sous la barre (bordure, surface-sunken)`,
        g,
      );
      ok(g.acts.top > g.notice.bottom, `${tag} · Publier et Voir la démo sous l’encart`, g.acts);
      ok(g.overflow <= 0, `${tag} · aucun débordement horizontal`, g.overflow);
      const a = await new AxeBuilder({ page: p })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      ok(
        a.violations.length === 0,
        `${tag} · aucune violation axe`,
        a.violations.map((v) => v.id),
      );

      if (width === 390) {
        await bar.getByRole('button', { name: 'Partager' }).click();
        await p.locator('dialog[open]').first().waitFor();
        ok(true, `${tag} · Partager ouvre sa fenêtre`);
        await p.keyboard.press('Escape');
        await p.waitForTimeout(300);
        await bar.getByRole('link', { name: 'Retour à Démos' }).click();
        await p.waitForFunction(() => !location.hash.includes('/edit'));
        ok(
          /#\/?$/.test(new URL(p.url()).hash || '#/'),
          `${tag} · le retour mène à la liste des démos`,
          p.url(),
        );
      }
      ok(errors.length === 0, `${tag} · aucune erreur de page`, errors);
      await ctx.close();
    }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
