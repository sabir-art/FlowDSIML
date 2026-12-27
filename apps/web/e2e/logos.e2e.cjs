/**
 * Logos de l'espace et du Centre de formation : ce que devient le fichier quand on le change, qu'on publie ou qu'on
 * enregistre les réglages. Données fictives, faux Supabase. Usage : node e2e/logos.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { jusqua } = require('./_calme.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const svg = (couleur) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${couleur}"/></svg>`,
  );
/** Dessin ordinaire d'un logiciel (cadrage, feuille de style, DOCTYPE), avec en plus ce qui ne doit jamais rester. */
const PIEGE = Buffer.from(
  `<?xml version="1.0"?><!-- Logiciel fictif --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 20 10" width="80" height="40" onload="window.x=1">
<style type="text/css"><![CDATA[.fond{fill:#1D4ED8}]]></style><script>window.x=1</script>
<rect class="fond" width="20" height="10" onclick="window.x=1"/><a xlink:href="javascript:window.x=1"><circle cx="5" cy="5" r="3" fill="#fff"/></a>
<foreignObject width="0" height="0"><p xmlns="http://www.w3.org/1999/xhtml">x</p></foreignObject><use xlink:href="https://autre.example/s.svg#x"/></svg>`,
);
const RESTES = /script|onload|onclick|foreignObject|autre\.example|Logiciel|DOCTYPE/i;
const texte = (f) => (f ? Buffer.from(f.data).toString() : '');

/** Couleurs de quelques points d'un SVG tel qu'une page l'affiche. */
const dessin = (p, source) =>
  p.evaluate(async (s) => {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 80;
    c.height = 40;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, 80, 40);
    return [`${img.naturalWidth} × ${img.naturalHeight}`]
      .concat([2, 20, 78].map((i) => [...x.getImageData(i, 20, 1, 1).data].join(',')))
      .join(' | ');
  }, source);
const DESSIN = '80 × 40 | 29,78,216,255 | 255,255,255,255 | 29,78,216,255';
const propre = async (p, f, quoi) => {
  ok(!!f && /<svg/.test(texte(f)) && !RESTES.test(texte(f)), `${quoi} : seul le dessin est gardé`);
  const vu = f ? await dessin(p, texte(f)).catch(() => 'illisible') : 'absent';
  ok(vu === DESSIN, `${quoi} : affichage identique (${vu})`);
};
const errors = [];

/** Page de l'app avec ses propres données. `prepare(state, ws)` les complète avant l'ouverture. */
async function ouvre(b, adresse, prepare) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  const ws = state.tables.workspaces[0].id;
  prepare(state, ws);
  await install(p, state);
  await p.goto(`${APP}/#${adresse}`);
  return { p, ctx, state, ws };
}

// ===== Centre : le logo en ligne reste affiché jusqu'à la publication suivante =====
async function centreEnLigne(b) {
  const { p, ctx, state, ws } = await ouvre(b, '/center', (s, id) => {
    seedCenterTables(s, { published: true });
    const c = s.tables.training_centers[0];
    c.draft.logoPath = c.published.logoPath = `${id}/center-logo-enligne1.svg`;
    s.storage[`branding/${id}/center-logo-enligne1.svg`] = { data: svg('#A3195B'), type: 'image/svg+xml' };
  });
  const centre = () => state.tables.training_centers[0];
  const la = (chemin) => !!state.storage[`branding/${chemin}`];
  const enLigne = `${ws}/center-logo-enligne1.svg`;
  const change = async (couleur) => {
    const avant = centre().draft.logoPath;
    await p.locator('#c-logo-file').setInputFiles({
      name: 'logo.svg',
      mimeType: 'image/svg+xml',
      buffer: svg(couleur),
    });
    await jusqua(() => centre().draft.logoPath !== avant);
    await p.calme();
    return centre().draft.logoPath;
  };
  const publie = async () => {
    const avant = centre().published_at;
    await p.getByRole('button', { name: 'Publier les modifications' }).click();
    await jusqua(() => centre().published_at !== avant);
    await p.calme();
  };
  await p.locator('#c-logo-file').waitFor({ state: 'attached' });

  const un = await change('#1D4ED8');
  ok(un !== enLigne && la(un), 'Centre : le nouveau logo est déposé et dans le brouillon');
  ok(centre().published.logoPath === enLigne && la(enLigne), 'Centre : le logo en ligne garde son fichier');
  const deux = await change('#15803D');
  ok(la(deux) && !la(un), 'Centre : un logo jamais publié, remplacé, est supprimé');
  ok(la(enLigne), 'Centre : le logo en ligne garde son fichier après un second changement');
  await publie();
  ok(centre().published.logoPath === deux && la(deux), 'Centre publié : le nouveau logo est en ligne');
  await jusqua(() => !la(enLigne)).catch(() => {});
  ok(!la(enLigne), 'Centre publié : l’ancien fichier est supprimé');

  await p.getByRole('button', { name: 'Options pour le logo du centre' }).click();
  await p.getByRole('menuitem', { name: /Retirer/ }).click();
  await jusqua(() => !centre().draft.logoPath);
  ok(la(deux), 'Centre : logo retiré du brouillon, celui en ligne garde son fichier');
  await publie();
  await jusqua(() => !la(deux)).catch(() => {});
  ok(!centre().published.logoPath && !la(deux), 'Centre publié sans logo : le fichier est supprimé');
  await ctx.close();
}

// ===== SVG : nettoyé au dépôt, dans les trois écrans, et à l'enregistrement des réglages =====
const fichier = { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: PIEGE };
const deposes = (state, motif) => Object.keys(state.storage).filter((k) => motif.test(k));

async function svgAuDepot(b) {
  {
    const { p, ctx, state } = await ouvre(b, '/settings/brand', () => {});
    await p.locator('#br-logo-file').waitFor({ state: 'attached' });
    ok((await dessin(p, PIEGE.toString())) === DESSIN, 'le contrôle lit le dessin d’origine');
    await p.locator('#br-logo-file').setInputFiles(fichier);
    await jusqua(() => !!state.tables.workspaces[0].logo_path);
    await propre(p, state.storage[`branding/${state.tables.workspaces[0].logo_path}`], 'Espace, dépôt');
    await ctx.close();
  }
  {
    const { p, ctx, state } = await ouvre(b, '/center', (s) => seedCenterTables(s, { published: true }));
    await p.locator('#c-logo-file').waitFor({ state: 'attached' });
    await p.locator('#c-logo-file').setInputFiles(fichier);
    await jusqua(() => !!state.tables.training_centers[0].draft.logoPath);
    await propre(
      p,
      state.storage[`branding/${state.tables.training_centers[0].draft.logoPath}`],
      'Centre, dépôt',
    );
    await ctx.close();
  }
  {
    const { p, ctx, state } = await ouvre(b, `/demos/${DEMO}/edit`, () => {});
    await openTool(p, 'design');
    const champ = p.locator('input[type=file][accept*="svg"]').first();
    await champ.waitFor({ state: 'attached' });
    await champ.setInputFiles(fichier);
    await jusqua(() => deposes(state, /^branding\/.+\/logo-/).length > 0);
    await propre(p, state.storage[deposes(state, /^branding\/.+\/logo-/)[0]], 'Démo, dépôt');
    await ctx.close();
  }
}

const pose = (state, chemin, data, type) => (state.storage[`branding/${chemin}`] = { data, type });
const change = (state, chemin, avant) =>
  jusqua(() => !Buffer.from(state.storage[`branding/${chemin}`].data).equals(avant), 4000);

async function svgALEnregistrement(b) {
  for (const [nom, adresse, enregistre] of [
    [
      'Thème et couleurs',
      '/settings/brand',
      async (p) => {
        const couleur = p.getByRole('textbox', { name: 'Couleur principale', exact: true });
        await couleur.fill('#1D4ED8');
        await couleur.blur();
        await p.locator('.stg-page').getByRole('button', { name: 'Enregistrer' }).click();
      },
    ],
    [
      'Général',
      '/settings/workspace',
      async (p) => {
        await p.locator('#ws-name').fill('Espace fictif');
        await p.locator('.stg-page').getByRole('button', { name: 'Enregistrer' }).click();
      },
    ],
  ]) {
    let chemin;
    const { p, ctx, state } = await ouvre(b, adresse, (s, ws) => {
      chemin = s.tables.workspaces[0].logo_path = `${ws}/logo-ancien.svg`;
      pose(s, chemin, PIEGE, 'image/svg+xml');
    });
    await enregistre(p);
    await change(state, chemin, PIEGE);
    await propre(p, state.storage[`branding/${chemin}`], `${nom}, enregistrer`);
    ok(state.tables.workspaces[0].logo_path === chemin, `${nom} : le logo garde son adresse`);
    await ctx.close();
  }
  // Un SVG que le nettoyage changerait à l'écran (police fournie par une règle « @ », par exemple) reste tel quel
  {
    const autre = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><style>@media all{rect{fill:#1D4ED8}}</style><rect width="40" height="40"/></svg>',
    );
    let chemin;
    const { p, ctx, state } = await ouvre(b, '/center', (s, ws) => {
      seedCenterTables(s, { published: true });
      const c = s.tables.training_centers[0];
      c.published.logoPath = `${ws}/center-logo-enligne1.svg`;
      c.draft.logoPath = `${ws}/center-logo-autre001.svg`;
      chemin = [c.published.logoPath, c.draft.logoPath];
      pose(s, chemin[0], PIEGE, 'image/svg+xml');
      pose(s, chemin[1], autre, 'image/svg+xml');
    });
    const brouillon = state.tables.training_centers[0].updated_at;
    await p.locator('#c-brand').fill('#1D4ED8');
    await jusqua(() => state.tables.training_centers[0].updated_at !== brouillon);
    await change(state, chemin[0], PIEGE);
    await propre(p, state.storage[`branding/${chemin[0]}`], 'Centre en ligne, brouillon enregistré');
    await p.calme();
    ok(
      autre.equals(Buffer.from(state.storage[`branding/${chemin[1]}`].data)),
      'un logo dont l’affichage changerait reste tel quel',
    );
    await ctx.close();
  }
}

(async () => {
  const b = await chromium.launch();
  await centreEnLigne(b);
  await svgAuDepot(b);
  await svgALEnregistrement(b);
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
