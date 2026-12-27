/**
 * DEF-01 : zones masquées sur la page entière d'une étape avec défilement, hors de l'écran capturé (spec
 * lot-b-editeur-2026-12-27). Une page fictive de 4 000 px porte de fines barres rouges et cyan en haut, au milieu et en bas,
 * et une bande témoin jamais masquée. On trace une zone sur chaque bloc, à la souris et au clavier, on publie, puis on mesure
 * la trace des barres dans la page publiée. Données fictives, faux Supabase.
 * Usage : [SHOTS_DIR=…] node e2e/page-entiere-masques.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const [W, H, PAGE, HAUT] = [1280, 720, 4000, 1500];
const BARRE = 4;
/** Blocs de barres, en pixels de la page. */
const BLOCS = {
  haut: { x: 100, y: 60, w: 400, h: 60 },
  milieu: { x: 700, y: 2700, w: 400, h: 60 },
  bas: { x: 100, y: 3900, w: 400, h: 60 },
  temoin: { x: 700, y: 3500, w: 400, h: 60 },
};
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plat = (s) => (s || '').replace(/\s+/g, ' ').trim();
const errors = [];

/** Image fictive : `haut` px de haut, blocs de barres décalés de `y0`. */
const dessine = (p, haut, y0) =>
  p
    .evaluate(
      ({ W, haut, y0, BLOCS, BARRE }) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = haut;
        const x = c.getContext('2d');
        x.fillStyle = '#f4f5f7';
        x.fillRect(0, 0, W, haut);
        for (const b of Object.values(BLOCS))
          for (let i = 0; i < b.w; i += BARRE) {
            x.fillStyle = (i / BARRE) % 2 ? '#00ffff' : '#ff0000';
            x.fillRect(b.x + i, b.y - y0, BARRE, b.h);
          }
        return c.toDataURL('image/png').split(',')[1];
      },
      { W, haut, y0, BLOCS, BARRE },
    )
    .then((b64) => Buffer.from(b64, 'base64'));
/** Trace des barres de chaque bloc : 0 si rien n'en reste, plus de 200 dans l'original. */
const trace = (p, f) =>
  p.evaluate(
    async ({ b64, type, BLOCS, BARRE }) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin], { type }));
      const c = document.createElement('canvas');
      c.width = bmp.width;
      c.height = bmp.height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(bmp, 0, 0);
      return Object.fromEntries(
        Object.entries(BLOCS).map(([k, b]) => {
          const d = x.getImageData(b.x, b.y, b.w, b.h).data;
          const s = [0, 0];
          for (let j = 0; j < b.h; j++)
            for (let i = 0; i < b.w; i++) s[Math.floor(i / BARRE) % 2] += d[(j * b.w + i) * 4];
          return [k, Math.round(Math.abs(s[0] - s[1]) / ((b.w * b.h) / 2))];
        }),
      );
    },
    { b64: Buffer.from(f.data).toString('base64'), type: f.type, BLOCS, BARRE },
  );

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  await install(p, state);
  await p.goto(`${APP}/#/demos`);
  const page = await dessine(p, PAGE, 0);
  const capture = await dessine(p, H, HAUT);
  const s1 = state.tables.steps.find((s) => s.id === 's1');
  const ws = s1.workspace_id;
  Object.assign(s1, {
    image_width: W,
    image_height: H,
    blurs: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }],
    element_meta: { viewport: { width: W, height: H } },
    options: {
      animation: { type: 'scroll', direction: 'down', distance: 600, duration: 0.6 },
      fullPage: { path: `${ws}/${DEMO}/s1-page.webp`, width: W, height: PAGE, top: HAUT, viewportHeight: H },
    },
  });
  state.storage[`captures/${s1.image_path}`] = { data: capture, type: 'image/png' };
  state.storage[`captures/${ws}/${DEMO}/s1-page.webp`] = { data: page, type: 'image/png' };
  const brut = await trace(p, { data: page, type: 'image/png' });
  ok(
    Math.min(...Object.values(brut)) > 200,
    `le contrôle voit les barres d’origine (${JSON.stringify(brut)})`,
  );

  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.reload();
  await p.waitForSelector('.canvas-frame img');
  const zones = () => s1.options.fullPage.masks || [];

  // ===== Panneau Étape =====
  const sec = p.locator('.cap-anim');
  await sec.scrollIntoViewIfNeeded();
  ok(
    /vérifiez-la et masquez ce qui doit l’être\./.test(plat(await sec.innerText())),
    'panneau : l’aide invite à masquer',
  );
  await sec.getByRole('button', { name: 'Voir et masquer la page entière' }).click();
  const dlg = p.getByRole('dialog', { name: /Page entière/ });
  await dlg.waitFor();
  const vue = dlg.getByRole('region', { name: 'Page entière de l’étape 1' });
  const image = dlg.locator('.cap-page__img');
  await image.locator('canvas').first().waitFor();
  const boite = () => image.boundingBox();
  const defile = (y) =>
    vue.evaluate((v, y) => (v.scrollTop = y * v.firstElementChild.offsetHeight - 80), y / PAGE);
  ok((await vue.evaluate((v) => v.scrollTop)) > 100, 'fenêtre : ouverte sur l’écran capturé');
  ok((await dlg.getByText('Écran capturé').count()) === 1, 'fenêtre : repère de l’écran capturé');
  ok((await dlg.getByText('Aucune zone masquée').count()) === 1, 'fenêtre : aucune zone au départ');

  // ===== Souris : zones en haut et au milieu =====
  const tracer = async (z) => {
    await defile(z.y);
    const r = await boite();
    const at = (x, y) => [r.x + (x / W) * r.width, r.y + (y / PAGE) * r.height];
    await p.mouse.move(...at(z.x - 12, z.y - 12));
    await p.mouse.down();
    await p.mouse.move(...at(z.x + z.w / 2, z.y + z.h / 2), { steps: 4 });
    await p.mouse.move(...at(z.x + z.w + 12, z.y + z.h + 12), { steps: 4 });
    await p.mouse.up();
  };
  await tracer(BLOCS.haut);
  await jusqua(() => zones().length === 1);
  await tracer(BLOCS.milieu);
  await jusqua(() => zones().length === 2);
  ok(
    zones().length === 2 && zones().every((z) => z.w > 0.3),
    `souris : 2 zones (${JSON.stringify(zones())})`,
  );
  ok((await dlg.getByText('2 zones masquées').count()) === 1, 'nombre de zones annoncé');

  // ===== Clavier : zone du bas =====
  await vue.focus();
  await p.keyboard.press('End');
  await p.waitForFunction(() => {
    const v = document.querySelector('dialog[open] .cap-page');
    return v.scrollTop + v.clientHeight >= v.scrollHeight - 2;
  });
  await dlg.getByRole('button', { name: 'Ajouter une zone' }).press('Enter');
  await jusqua(() => zones().length === 3);
  const px = (z) => ({ x: z.x * W, y: z.y * PAGE, w: z.w * W, h: z.h * PAGE });
  const neuve = px(zones()[2]);
  ok(
    Math.abs(neuve.w - 240) < 0.5 && Math.abs(neuve.h - 80) < 0.5,
    `clavier : zone de 240 × 80 px (${neuve.w.toFixed(1)} × ${neuve.h.toFixed(1)})`,
  );
  const zone3 = dlg.getByRole('button', { name: /^Zone 3/ });
  ok(await zone3.evaluate((e) => e === document.activeElement), 'clavier : la zone ajoutée a le focus');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Shift+ArrowDown');
  await jusqua(() => Math.abs(px(zones()[2]).y - neuve.y - 10) < 0.05);
  const bougee = px(zones()[2]);
  ok(
    Math.abs(bougee.x - neuve.x - 1) < 0.05 && Math.abs(bougee.y - neuve.y - 10) < 0.05,
    `clavier : flèches de 1 px et de 10 px, en pixels de la page (${(bougee.x - neuve.x).toFixed(2)}, ${(bougee.y - neuve.y).toFixed(2)})`,
  );
  await p.keyboard.press('Shift+Alt+ArrowRight');
  await jusqua(() => px(zones()[2]).w > 245);
  ok(Math.abs(px(zones()[2]).w - 250) < 0.5, 'clavier : Maj + Alt + flèche redimensionne');
  // Jusqu'au bloc du bas : flèches seulement
  const cible = { x: BLOCS.bas.x - 10, y: BLOCS.bas.y - 10, w: BLOCS.bas.w + 20, h: BLOCS.bas.h + 20 };
  const pas = async (touche, n) => {
    for (let i = 0; i < Math.round(n); i++) await p.keyboard.press(touche);
  };
  const ou = px(zones()[2]);
  await pas(ou.x > cible.x ? 'Shift+ArrowLeft' : 'Shift+ArrowRight', Math.abs(ou.x - cible.x) / 10);
  await pas(ou.y > cible.y ? 'Shift+ArrowUp' : 'Shift+ArrowDown', Math.abs(ou.y - cible.y) / 10);
  await pas('Shift+Alt+ArrowRight', (cible.w - ou.w) / 10 + 1);
  await p.calme();
  await jusqua(() => px(zones()[2]).w > cible.w - 6);
  await image.screenshot({ path: SHOTS ? `${SHOTS}/page-entiere-zones.png` : undefined }).catch(() => {});

  // ===== Réglages, annulation =====
  const effet = dlg.getByRole('radiogroup', { name: 'Effet' });
  await effet.getByRole('radio', { name: 'Aplat' }).click();
  await jusqua(() => zones()[2].style === 'solid');
  ok(zones()[2].style === 'solid', 'réglages : l’effet de la zone choisie');
  ok(
    (await dlg.getByText('Appliquer à toutes les étapes').count()) === 0,
    'réglages : pas de portée sur les étapes',
  );
  await p.keyboard.press('Control+z');
  await jusqua(() => zones()[2].style !== 'solid');
  ok(
    zones().length === 3 && zones()[2].style !== 'solid',
    'Ctrl Z annule le dernier réglage, fenêtre ouverte',
  );
  await dlg.getByRole('button', { name: 'Supprimer la zone' }).click();
  await jusqua(() => zones().length === 2);
  ok(zones().length === 2, 'la zone est supprimée');
  await p.keyboard.press('Control+z');
  await jusqua(() => zones().length === 3);
  ok(zones().length === 3, 'Ctrl Z rend la zone supprimée');
  await dlg.getByRole('radio', { name: /^50/ }).click();
  await p.waitForFunction(
    () => Math.abs(document.querySelector('dialog[open] .cap-page__img').offsetWidth - 640) < 2,
  );
  ok(true, 'zoom 50 % : la page fait 640 px de large');
  await dlg.getByRole('radio', { name: 'Ajuster' }).click();

  for (const theme of ['light', 'dark']) {
    await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await dlg.getByRole('button', { name: /^Zone 2/ }).press('Enter');
    await p.pause(300);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/page-entiere-${theme}.png` });
    const axe = await new AxeBuilder({ page: p }).include('dialog[open]').analyze();
    ok(
      !axe.violations.length,
      `axe, ${theme} (${axe.violations.map((v) => v.id).join(', ') || 'aucun écart'})`,
    );
  }
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));

  // ===== Rendu de la fenêtre, à comparer à la page publiée =====
  // À 100 %, un pixel de l'écran est un pixel de la page ; les contours des zones sont retirés pour la mesure
  await dlg.getByRole('radio', { name: /^100/ }).click();
  await p.waitForFunction((w) => document.querySelector('dialog[open] .cap-page__img').offsetWidth === w, W);
  // Rendu exact, posé une fois les zones immobiles
  await image.locator('canvas.canvas-masks').waitFor();
  await p.addStyleTag({ content: '.cap-pz, .cap-pg__screen { visibility: hidden }' });
  const morceaux = [];
  for (const z of ['haut', 'milieu', 'bas'].map((k) => BLOCS[k])) {
    const [x, y, w, h] = [z.x + 40, z.y + 4, 200, z.h - 8];
    await vue.evaluate((v, [x, y]) => v.scrollTo(x - 40, y - 100), [x, y]);
    await p.pause(150);
    const r = await boite();
    const png = await p.screenshot({
      clip: { x: Math.round(r.x) + x, y: Math.round(r.y) + y, width: w, height: h },
    });
    morceaux.push({ x, y, w, h, png: png.toString('base64') });
  }
  await dlg.getByRole('button', { name: 'Fermer', exact: true }).last().click();

  // ===== Publier =====
  const publie = async () => {
    await p.goto(`${APP}/#/demos/${DEMO}/edit?publier=1`);
    await p.reload();
    const g = p.locator('dialog.gdpr-dialog[open]');
    await g.waitFor();
    await g.getByLabel(/J’ai relu/).check();
    const bilan = plat(await g.innerText());
    // La même fenêtre s'ouvre depuis Publier
    if (!publie.vue) {
      publie.vue = true;
      await g.getByRole('button', { name: 'Voir la page entière de l’étape 1' }).click();
      await dlg.getByRole('button', { name: /^Zone 2/ }).press('Enter');
      await p.pause(400);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/page-entiere-publier.png` });
      const bords = await dlg.locator('.cap-pg').evaluate((e) => {
        const [a, c] = ['.cap-page', '.cap-pg__side'].map((q) => e.querySelector(q).getBoundingClientRect());
        return {
          ecart: Math.round(c.left - a.right),
          haut: Math.round(c.top - a.top),
          dedans: c.right <= e.getBoundingClientRect().right + 1,
        };
      });
      ok(
        bords.ecart === 16 && bords.haut === 0 && bords.dedans,
        `depuis Publier : réglages à côté de la page (${JSON.stringify(bords)})`,
      );
      await dlg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    }
    const n = state.tables.demo_versions.length;
    await g.getByRole('button', { name: /^(Publier|Republier)$/ }).click();
    await jusqua(() => state.tables.demo_versions.length > n);
    await p.waitForFunction(() => /published=1/.test(location.hash));
    const enLigne = JSON.parse(state.storage[`published/${DEMO}/latest.json`].data.toString());
    const v = state.tables.demos.find((d) => d.id === DEMO).current_version_id;
    return { bilan, enLigne, base: state.tables.demo_versions.find((x) => x.id === v).manifest };
  };
  const un = await publie();
  ok(
    /1 étape avec défilement : 3 zones masquées hors de l’écran · Voir/.test(un.bilan),
    `Publier : le bilan compte les zones (${/\d+ étape avec défilement[^·]*/.exec(un.bilan)?.[0]})`,
  );
  const page1 = un.enLigne.steps.find((s) => s.id === 's1').options.fullPage;
  const f1 = state.storage[`published/${DEMO}/${page1.url}`];
  const t1 = await trace(p, f1);
  ok(
    t1.haut < 4 && t1.milieu < 4 && t1.bas < 4,
    `page publiée : aucune trace sous les zones, en haut, au milieu et en bas (${JSON.stringify(t1)})`,
  );
  ok(t1.temoin > 150, `page publiée : la bande témoin est intacte (${t1.temoin})`);
  ok(!('masks' in page1), 'page publiée : la place des zones n’est pas dans le fichier en ligne');
  ok(
    page1.url === un.base.steps.find((s) => s.id === 's1').options.fullPage.url,
    'même adresse dans le fichier en ligne et dans la version gardée',
  );
  const fuites = [];
  for (const [k, f] of Object.entries(state.storage)) {
    if (!k.startsWith(`published/${DEMO}/assets/s1-p`)) continue;
    const t = await trace(p, f);
    if (Math.max(t.haut, t.milieu, t.bas) >= 4) fuites.push(k.split('/').pop());
  }
  ok(!fuites.length, `aucune copie publiée de la page sans ses masques (${fuites.join(', ') || 'aucune'})`);

  // L'aperçu de la fenêtre et la page publiée : même rendu dans les zones
  const ecart = await p.evaluate(
    async ({ b64, type, morceaux }) => {
      const lire = async (b, t) => {
        const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bin], { type: t }));
        const x = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
        x.drawImage(bmp, 0, 0);
        return x;
      };
      const publiee = await lire(b64, type);
      let pire = 0;
      for (const m of morceaux) {
        const d = (await lire(m.png, 'image/png')).getImageData(0, 0, m.w, m.h).data;
        const e = publiee.getImageData(m.x, m.y, m.w, m.h).data;
        let s = 0;
        for (let i = 0; i < d.length; i++) s += Math.abs(d[i] - e[i]);
        pire = Math.max(pire, s / d.length);
      }
      return Math.round(pire * 10) / 10;
    },
    { b64: Buffer.from(f1.data).toString('base64'), type: f1.type, morceaux },
  );
  ok(ecart < 3, `la fenêtre montre le rendu publié (écart moyen ${ecart} sur 255)`);

  // ===== Une zone changée change le fichier ; retirée, la page revient entière =====
  s1.options.fullPage.masks = zones().filter((_, i) => i !== 0);
  const deux = await publie();
  const page2 = deux.enLigne.steps.find((s) => s.id === 's1').options.fullPage;
  const t2 = await trace(p, state.storage[`published/${DEMO}/${page2.url}`]);
  ok(
    page2.url !== page1.url && t2.haut > 150 && t2.milieu < 4,
    `zone retirée puis republiée : nouveau fichier, à jour (${JSON.stringify(t2)})`,
  );

  // ===== Lecture seule : les zones se voient, rien ne se modifie =====
  {
    const moi = state.tables.members.find((m) => m.user_id === state.user.id && m.workspace_id === ws);
    moi.role = 'viewer';
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await sec.scrollIntoViewIfNeeded();
    ok(
      (await sec.getByRole('button', { name: 'Voir et masquer la page entière' }).count()) === 0,
      'lecture seule : le lien ne parle pas de masquer',
    );
    await sec.getByRole('button', { name: 'Voir la page entière' }).click();
    await image.locator('canvas').first().waitFor();
    ok(
      (await dlg.getByRole('button', { name: /^Zone/ }).count()) === 2 &&
        (await dlg.getByRole('button', { name: 'Ajouter une zone' }).count()) === 0 &&
        (await dlg.getByRole('radiogroup', { name: 'Effet' }).count()) === 0,
      'lecture seule : 2 zones visibles, ni ajout ni réglages',
    );
  }

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
