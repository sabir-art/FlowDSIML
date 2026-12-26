/**
 * Passage « premier visiteur sur téléphone » (docs/ux/audit/passage-visiteur-telephone-2026-12-26). Données fictives, 390 px.
 *  VT-01 : démo HTML : texte de l'élément visé à 12 px au moins, élément entier et centré (tant que la page va jusqu'aux bords),
 *          cadre sur la hauteur libre, « Voir tout l'écran », un doigt défile sans changer d'étape, deux doigts zooment ;
 *  VT-01-b : Sandbox : zoom de lecture, lien touchable (24 px), déplacement dans les deux sens, zoom de 0,3 à 1.
 * Isolation : la page reste en sandbox « allow-scripts » seul.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/visiteur-telephone.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const PLAYER = process.env.PLAYER_URL ?? 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const ID = '0b5c1f0e-0000-4000-8000-0000000000c1';
const S = [1, 2, 3, 4].map((n) => `0b5c1f0e-0000-4000-8000-0000000000d${n}`);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

const page = (titre, corps) => `<!doctype html><html lang="fr"><head><title>${titre}</title><style>
  body{margin:0;font:15px/1.4 system-ui;background:#f4f5f3;color:#1f2430}
  nav{display:flex;gap:16px;background:#a3195b;padding:0 24px}nav a{color:#fff;font-weight:600;line-height:52px;padding:0 8px}
  main{padding:24px}button{font:600 14px system-ui;padding:10px 16px}
  .milieu{position:absolute;left:640px;top:420px}.long{height:1800px}
  </style></head><body>
  <nav id="menu"><a href="https://app.acme.example/">Accueil</a><a href="https://app.acme.example/agenda">Agenda</a></nav>
  <main>${corps}</main></body></html>`;
const PAGES = {
  'bord.html': page('Tableau de bord', '<h1>Tableau de bord</h1><button id="cible">Exporter</button>'),
  'milieu.html': page(
    'Agenda',
    '<h1>Agenda</h1><button id="cible" class="milieu">Nouveau rendez-vous</button>',
  ),
  'lecture.html': page(
    'Statistiques',
    '<h1>Statistiques</h1><div class="long">Longue page</div><p id="fin">Fin</p>',
  ),
  'large.html': page(
    'Liste',
    '<h1>Liste</h1><div id="cible" style="width:700px;height:60px;background:#fff">Rechercher un usager</div>',
  ),
};
const etape = (i, fichier, sel, links = []) => ({
  id: S[i],
  kind: 'html',
  title: `Étape ${i + 1}`,
  body: 'Touchez l’élément entouré.',
  hotspots: sel
    ? [
        {
          id: `h${i}`,
          x: 0.02,
          y: 0.1,
          w: 0.1,
          h: 0.05,
          title: `Bulle ${i + 1}`,
          body: 'Texte de la bulle.',
          placement: 'auto',
          action: { type: 'next' },
          cta: null,
          pulse: true,
          style: 'beacon',
          sel,
        },
      ]
    : [],
  html: { url: `assets/${fichier}`, title: fichier, viewport: { w: 1280, h: 800 }, ops: [], links },
});
const manifeste = (kind, steps) => ({
  schemaVersion: 1,
  demoId: ID,
  versionId: ID,
  workspaceId: 'w',
  title: 'Découvrir le tableau de bord',
  locale: 'fr',
  publishedAt: '2026-12-24T10:00:00Z',
  theme: {},
  kind,
  ...(kind === 'sandbox'
    ? {
        sandbox: {
          start: S[0],
          autoLink: true,
          unlinked: 'toast',
          guide: false,
          keyPages: [S[0], S[1]],
          guideSteps: [],
        },
      }
    : {}),
  steps,
});

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (manifest, viewport = { width: 390, height: 844 }) => {
    const ctx = await themedContext(b, { viewport, locale: 'fr-FR', hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest }),
      }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.route('**/assets/*.html', (r) =>
      r.fulfill({ contentType: 'text/html', headers: cors, body: PAGES[r.request().url().split('/').pop()] }),
    );
    await p.goto(`${PLAYER}/#/d/${ID}`);
    await p.locator('.p-html-frame iframe').waitFor();
    return { p, ctx, cdp: await ctx.newCDPSession(p) };
  };
  const cadre = (p) => p.frameLocator('.p-html-frame iframe');
  const vue = (p) =>
    p.evaluate(() => {
      const f = document.querySelector('.p-html-frame');
      const r = f.getBoundingClientRect();
      const i = f.querySelector('iframe');
      const pan = f.querySelector('.p-html-pan');
      const lien = document.querySelector('.p-autozoom')?.getBoundingClientRect();
      const bulle = document
        .querySelector('.p-sheet, .p-gd--sheet, .p-panel, .p-controls')
        ?.getBoundingClientRect();
      return {
        l: r.left,
        r: r.right,
        t: r.top,
        b: r.bottom,
        h: r.height,
        zoom: i.getBoundingClientRect().width / i.offsetWidth,
        sx: pan.scrollLeft,
        sy: pan.scrollTop,
        maxX: pan.scrollWidth - pan.clientWidth,
        lien: lien?.bottom ?? null,
        bulle: bulle?.top ?? null,
        large: document.documentElement.scrollWidth <= innerWidth,
        sandbox: i.getAttribute('sandbox'),
        etape: document.querySelector('.p-controls')?.innerText.match(/(\d+) *\/ *\d+/)?.[1] ?? null,
      };
    });
  /** Élément de la page, à l'écran (Playwright tient compte de l'échelle du cadre). */
  const ecran = async (p, sel) => {
    const box = await cadre(p).locator(sel).boundingBox();
    const font = await cadre(p)
      .locator(sel)
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    return { ...box, texte: font * (await vue(p)).zoom };
  };
  const stable = async (p) => {
    let avant = '';
    await jusqua(async () => {
      const v = JSON.stringify(await vue(p));
      const pareil = v === avant;
      avant = v;
      if (!pareil) await p.waitForTimeout(150);
      return pareil;
    });
  };
  const doigts = (cdp, type, pts) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  /** Un doigt glisse de a à b. */
  const glisse = async (p, cdp, a, z) => {
    await doigts(cdp, 'touchStart', [a]);
    for (let i = 1; i <= 8; i += 1)
      await doigts(cdp, 'touchMove', [[a[0] + ((z[0] - a[0]) * i) / 8, a[1] + ((z[1] - a[1]) * i) / 8]]);
    await doigts(cdp, 'touchEnd', []);
    await stable(p);
  };
  /** Deux doigts autour de (x, y) : l'écart passe de e0 à e1. */
  const pince = async (p, cdp, [x, y], e0, e1) => {
    await doigts(cdp, 'touchStart', [
      [x - e0 / 2, y],
      [x + e0 / 2, y],
    ]);
    for (let i = 1; i <= 8; i += 1) {
      const e = e0 + ((e1 - e0) * i) / 8;
      await doigts(cdp, 'touchMove', [
        [x - e / 2, y],
        [x + e / 2, y],
      ]);
    }
    await doigts(cdp, 'touchEnd', []);
    await stable(p);
  };
  const shot = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/tel-${nom}${sfx}.png` });
  };

  // ───────────────────────── VT-01 : démo HTML guidée ─────────────────────────
  {
    const { p, ctx, cdp } = await ouvre(
      manifeste('guided', [
        etape(0, 'bord.html', '#cible'),
        etape(1, 'milieu.html', '#cible'),
        etape(2, 'lecture.html', null),
        etape(3, 'large.html', '#cible'),
      ]),
    );
    const entier = (v, e) =>
      e.x >= v.l && e.x + e.width <= v.r + 0.5 && e.y >= v.t && e.y + e.height <= v.b + 0.5;
    await stable(p);
    let v = await vue(p);
    let e = await ecran(p, '#cible');
    ok(e.texte >= 12, `élément au bord : texte de ${e.texte.toFixed(1)} px à l’écran (12 au moins)`);
    ok(entier(v, e), 'élément au bord : entier dans le cadre');
    ok(v.zoom <= 1, `jamais plus grand que la page réelle (zoom ${v.zoom.toFixed(2)})`);
    ok(v.sandbox === 'allow-scripts', `page toujours isolée (sandbox « ${v.sandbox} »)`);
    ok(v.large, 'pas de défilement horizontal du lecteur');
    ok(
      (await p.getByRole('button', { name: 'Voir tout l’écran' }).count()) === 1,
      '« Voir tout l’écran » présent',
    );
    ok(
      v.h > 300 && v.bulle - v.lien < 40,
      `cadre sur la hauteur libre (${Math.round(v.h)} px, ${Math.round(v.bulle - v.lien)} px sous le lien)`,
    );
    await shot(p, 'html-bord');
    const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    ok(!axe.violations.length, `axe : ${axe.violations.map((x) => x.id).join(', ') || '0 violation'}`);

    await p
      .getByRole('button', { name: /Suivant|Étape suivante/ })
      .first()
      .click();
    await cadre(p).locator('.milieu').waitFor();
    await stable(p);
    v = await vue(p);
    e = await ecran(p, '#cible');
    const ecart = [e.x + e.width / 2 - (v.l + v.r) / 2, e.y + e.height / 2 - (v.t + v.b) / 2].map(Math.round);
    ok(
      Math.abs(ecart[0]) <= 4 && Math.abs(ecart[1]) <= 4,
      `élément au milieu de la page : au centre du cadre (écart ${ecart.join(', ')} px)`,
    );
    ok(
      e.texte >= 12 && e.width >= 0.4 * (v.r - v.l) - 1,
      `texte ${e.texte.toFixed(1)} px, ${Math.round((100 * e.width) / (v.r - v.l))} % de la largeur`,
    );
    const anneau = await p.locator('.p-gd-ring').boundingBox();
    ok(Math.abs(anneau.x - e.x) <= 3 && Math.abs(anneau.y - e.y) <= 3, 'le contour est sur l’élément');
    await shot(p, 'html-milieu');

    // Un doigt : la page se déplace, l'étape ne change pas
    const m = [(v.l + v.r) / 2, (v.t + v.b) / 2 + 80];
    await glisse(p, cdp, m, [m[0] - 140, m[1]]);
    let w = await vue(p);
    ok(
      w.sx > v.sx + 60,
      `un doigt vers la gauche : la page suit (${Math.round(v.sx)} → ${Math.round(w.sx)})`,
    );
    ok(w.etape === v.etape, `glisser dans le cadre ne change pas d’étape (${w.etape})`);
    const a2 = await p.locator('.p-gd-ring').boundingBox();
    const e2 = await ecran(p, '#cible');
    ok(Math.abs(a2.x - e2.x) <= 3, 'le contour suit la page déplacée');

    // Page entière, puis deux doigts
    await p.getByRole('button', { name: 'Voir tout l’écran' }).click();
    await stable(p);
    v = await vue(p);
    ok(
      Math.abs(v.zoom - (v.r - v.l) / 1280) < 0.01,
      `« Voir tout l’écran » : toute la largeur de la page (zoom ${v.zoom.toFixed(2)})`,
    );
    await shot(p, 'html-entier');
    await pince(p, cdp, [(v.l + v.r) / 2, (v.t + v.b) / 2], 60, 160);
    w = await vue(p);
    ok(
      w.zoom > 2 * v.zoom && w.zoom <= 1,
      `deux doigts sur la page entière : elle s’agrandit (zoom ${w.zoom.toFixed(2)})`,
    );
    ok(
      (await p.getByRole('button', { name: 'Voir tout l’écran' }).count()) === 1,
      '« Voir tout l’écran » revient',
    );

    // Étape de lecture
    await p
      .getByRole('button', { name: /Suivant|Étape suivante/ })
      .first()
      .click();
    await cadre(p).locator('.long').waitFor();
    await stable(p);
    v = await vue(p);
    ok(
      Math.abs(v.zoom - 0.5) < 0.01 && v.sx === 0 && v.sy === 0,
      `sans élément visé : haut de la page, zoom ${v.zoom.toFixed(2)}`,
    );
    await shot(p, 'html-lecture');
    for (let i = 0; i < 6; i += 1) await glisse(p, cdp, [195, v.b - 40], [195, v.t + 20]);
    const fin = await cadre(p).locator('#fin').boundingBox();
    ok(fin.y < v.b, 'un doigt vers le haut : la page défile jusqu’à sa fin');

    // Élément trop large pour tenir en entier à une taille lisible
    await p
      .getByRole('button', { name: /Suivant|Étape suivante|Terminer/ })
      .first()
      .click();
    await cadre(p).getByText('Rechercher un usager').waitFor();
    await stable(p);
    v = await vue(p);
    e = await ecran(p, '#cible');
    ok(
      v.zoom >= 0.5 && e.x >= v.l - 1,
      `élément très large : lisible (zoom ${v.zoom.toFixed(2)}), son début est visible`,
    );
    await shot(p, 'html-large');
    await ctx.close();
  }

  // ───────────────────────── VT-01-b : Sandbox ─────────────────────────
  {
    const liens = (autre) => [{ sel: `#menu > a:nth-of-type(${autre === S[1] ? 2 : 1})`, step: autre }];
    const { p, ctx, cdp } = await ouvre(
      manifeste('sandbox', [
        etape(0, 'bord.html', null, liens(S[1])),
        etape(1, 'milieu.html', null, liens(S[0])),
      ]),
    );
    await stable(p);
    let v = await vue(p);
    ok(
      Math.abs(v.zoom - 0.5) < 0.01 && v.sx === 0 && v.sy === 0,
      `Sandbox : ouvert en haut à gauche, zoom ${v.zoom.toFixed(2)}`,
    );
    ok(v.h > 400, `Sandbox : cadre sur la hauteur libre (${Math.round(v.h)} px)`);
    ok(v.sandbox === 'allow-scripts', 'Sandbox : page toujours isolée');
    ok(v.large, 'Sandbox : pas de défilement horizontal du lecteur');
    const lien = await cadre(p).locator('#menu > a:nth-of-type(2)').boundingBox();
    ok(
      lien.height >= 24,
      `Sandbox : un lien du menu fait ${lien.height.toFixed(0)} px de haut (24 au moins)`,
    );
    await shot(p, 'sandbox');
    await p.getByRole('button', { name: /Zones cliquables/ }).click();
    const zone = await cadre(p).locator('[data-fd-zones] > *').first().boundingBox();
    ok(
      Math.abs(zone.y - lien.y) <= 6 && zone.height >= 24,
      'Sandbox : « Zones cliquables » entoure le lien à ce zoom',
    );

    const c = [(v.l + v.r) / 2, (v.t + v.b) / 2];
    await glisse(p, cdp, c, [c[0] - 150, c[1]]);
    let w = await vue(p);
    ok(
      w.sx > 80 && w.etape === v.etape,
      `Sandbox : la page se déplace vers la droite (${Math.round(w.sx)} px), même page`,
    );
    await pince(p, cdp, c, 40, 300);
    w = await vue(p);
    ok(Math.abs(w.zoom - 1) < 0.01, `Sandbox : deux doigts écartés, zoom 1 au plus (${w.zoom.toFixed(2)})`);
    await glisse(p, cdp, c, [c[0], c[1] - 150]);
    ok((await vue(p)).sy > 80, 'Sandbox : la page se déplace aussi vers le bas');
    await pince(p, cdp, c, 300, 20);
    w = await vue(p);
    ok(
      Math.abs(w.zoom - 0.3) < 0.01,
      `Sandbox : deux doigts serrés, zoom 0,3 au moins (${w.zoom.toFixed(2)})`,
    );
    await pince(p, cdp, [w.l + 60, w.t + 60], 100, 170);
    // Retour en haut à gauche, où est le menu
    await glisse(p, cdp, [w.l + 60, w.t + 200], [w.l + 330, w.t + 200]);
    const l2 = await cadre(p).locator('#menu > a:nth-of-type(2)').boundingBox();
    await p.touchscreen.tap(l2.x + l2.width / 2, l2.y + l2.height / 2);
    ok(
      await cadre(p)
        .locator('.milieu')
        .waitFor({ timeout: 5000 })
        .then(() => true)
        .catch(() => false),
      'Sandbox : toucher un lien change de page',
    );
    await ctx.close();
  }

  // ───────────────────────── Grand écran : rien ne change ─────────────────────────
  {
    const { p, ctx } = await ouvre(
      manifeste('guided', [etape(0, 'bord.html', '#cible'), etape(1, 'milieu.html', '#cible')]),
      {
        width: 1280,
        height: 900,
      },
    );
    await p.locator('.p-gd-ring').waitFor();
    ok(
      (await p.locator('.p-html-frame.is-pan').count()) === 0 &&
        (await p.getByRole('button', { name: 'Voir tout l’écran' }).count()) === 0,
      '1280 px : page réduite dans la scène, comme avant',
    );
    const e = await cadre(p).locator('#cible').boundingBox();
    const a = await p.locator('.p-gd-ring').boundingBox();
    ok(Math.abs(a.x - e.x) <= 3 && Math.abs(a.y - e.y) <= 3, '1280 px : le contour est sur l’élément');
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
