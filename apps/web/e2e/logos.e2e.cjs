/**
 * Logos de l'espace et du Centre de formation : ce que devient le fichier quand on le change, qu'on publie ou qu'on
 * enregistre les réglages. Données fictives, faux Supabase. Usage : node e2e/logos.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const svg = (couleur) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${couleur}"/></svg>`,
  );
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

(async () => {
  const b = await chromium.launch();
  await centreEnLigne(b);
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
