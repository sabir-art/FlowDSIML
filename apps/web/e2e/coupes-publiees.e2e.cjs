/**
 * Coupes d'une vidéo : l'aide sous la liste, dans le panneau de l'étape, et la ligne de la fenêtre Publier, dont « Voir »
 * mène à la rubrique. Données fictives, faux Supabase.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/coupes-publiees.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const AIDE =
  'Une coupe saute le passage à la lecture, sans le retirer du fichier. Si ce passage montre une donnée à cacher, enregistrez une nouvelle vidéo.';
const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  /** Une étape vidéo par entrée, avec ses coupes. */
  const ouvre = async (videos, width = 1440) => {
    const state = seed();
    const t = state.tables;
    const base = t.steps.find((s) => s.demo_id === DEMO);
    videos.forEach((cuts, i) =>
      t.steps.push({
        ...base,
        id: `vid-${i + 1}`,
        position: 90 + i,
        kind: 'video',
        title: `Vidéo ${i + 1}`,
        image_path: null,
        element_meta: { imported: true },
        video_path: `ws-1/${DEMO}/v${i}.webm`,
        video_duration_ms: 9000,
        video: { pauses: [], captions: [], cuts },
      }),
    );
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    return { p, state, numero: (i) => t.steps.filter((s) => s.demo_id === DEMO).length - videos.length + i };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/coupes-${nom}${sfx}.png` });
  };
  const publier = async (p) => {
    await p
      .locator('.ed-bar')
      .getByRole('button', { name: /^Publier/ })
      .first()
      .click();
    const d = p.locator('dialog.gdpr-dialog[open]');
    await d.waitFor();
    return d;
  };
  const ligne = (d) => d.locator('.gdpr-summary li').filter({ hasText: 'avec des coupes' });

  // ===== Une vidéo coupée, une vidéo entière =====
  {
    const { p, state, numero } = await ouvre([[{ from: 1000, to: 2500 }], []]);
    await p.goto(`${APP}/#/demos/${DEMO}/edit?step=vid-2`);
    await p.waitForSelector('.vd-stage');
    ok((await p.locator('.vd-cutnote').count()) === 0, 'vidéo sans coupe : pas d’aide');
    await p.goto(`${APP}/#/demos/${DEMO}/edit?step=vid-1`);
    await p.reload();
    const aide = p.locator('.vd-cutnote');
    await aide.waitFor();
    ok(
      plat(await aide.innerText()) === AIDE,
      `aide sous la liste des coupes (${plat(await aide.innerText())})`,
    );
    const m = await p.evaluate(() => {
      const n = document.querySelector('.vd-cutnote');
      const liste = document.querySelector(`[aria-describedby="${n.id}"]`);
      return {
        dessous: n.getBoundingClientRect().top >= liste.getBoundingClientRect().bottom,
        taille: getComputedStyle(n).fontSize,
        icone: n.querySelector('svg').getBoundingClientRect().width,
        deborde: n.scrollWidth > n.clientWidth,
      };
    });
    ok(
      m.dessous && m.taille === '12px' && m.icone === 14 && !m.deborde,
      `aide liée à la liste, dessous, 12 px, icône de 14 px (${JSON.stringify(m)})`,
    );
    await aide.scrollIntoViewIfNeeded();
    const axe = await new AxeBuilder({ page: p }).include('.ed-tool').analyze();
    ok(!axe.violations.length, `panneau : axe à 0 (${axe.violations.map((v) => v.id)})`);
    await photo(p, 'panneau');

    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    const d = await publier(p);
    await ligne(d).waitFor();
    ok(
      plat(await ligne(d).innerText()) ===
        '1 vidéo avec des coupes : les passages coupés restent dans le fichier · Voir',
      `fenêtre Publier : la ligne (${plat(await ligne(d).innerText())})`,
    );
    const axe2 = await new AxeBuilder({ page: p }).include('dialog[open]').analyze();
    ok(!axe2.violations.length, `fenêtre Publier : axe à 0 (${axe2.violations.map((v) => v.id)})`);
    await photo(p, 'publier');
    await ligne(d)
      .getByRole('button', { name: `Voir les coupes de l’étape ${numero(1)}` })
      .click();
    ok(
      await jusqua(() =>
        p.evaluate(() => {
          const el = document.activeElement;
          const r = el?.getBoundingClientRect();
          return el?.hasAttribute('data-cuts') && r.top >= 0 && r.bottom <= innerHeight;
        }),
      ),
      '« Voir » : l’étape s’ouvre, à la rubrique « Coupe »',
    );

    // Elle n'empêche pas de publier
    const d2 = await publier(p);
    await d2.getByLabel(/J’ai relu/).check();
    const n = state.tables.demo_versions.length;
    await d2.getByRole('button', { name: 'Publier', exact: true }).click();
    ok(await jusqua(() => state.tables.demo_versions.length === n + 1), 'la ligne n’empêche pas de publier');
    await p.context().close();
  }

  // ===== Deux vidéos coupées =====
  {
    const c = [{ from: 1000, to: 2500 }];
    const { p, numero } = await ouvre([c, c]);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForSelector('.canvas-frame img');
    const d = await publier(p);
    await ligne(d).waitFor();
    ok(
      plat(await ligne(d).innerText()) ===
        `2 vidéos avec des coupes : les passages coupés restent dans le fichier · Étape ${numero(1)} · Étape ${numero(2)}`,
      `deux vidéos : un lien par étape (${plat(await ligne(d).innerText())})`,
    );
    await p.context().close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
