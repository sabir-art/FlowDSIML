/**
 * Lot 15 : arrivée dans l'app. Ce que l'extension a envoyé depuis un vrai site (démo HTML guidée ou
 * Sandbox) est rouvert dans la VRAIE application (éditeur, puis aperçu du lecteur), comme le fait
 * `bout-en-bout.cjs` pour les sites fictifs : chaque étape est-elle là, sous son nom, sa page rendue ?
 * Prérequis en plus du banc : serveurs web et lecteur lancés (APP_URL, voir l'étape « L60 lot B » de ci.yml).
 */
const { install, seed } = require('../../../web/e2e/fake-supabase.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

/** `envoi` : { demo, steps, hotspots, pages } tels que l'extension les a écrits (journal du faux Supabase). */
async function ouvrirDansApp(b, envoi, shots) {
  const { demo, steps, hotspots, pages } = envoi;
  const r = { etapes: steps.length };
  if (!demo || !steps.length) return { ...r, erreur: 'rien à ouvrir : ni démo ni étape envoyée' };
  const state = seed();
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const baseHot = state.tables.hotspots.find((h) => h.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  const d = state.tables.demos.find((x) => x.id === DEMO);
  d.title = demo.title;
  d.kind = demo.kind;
  d.sandbox = demo.sandbox;
  state.htmlPages = {};
  state.tables.steps = state.tables.steps.filter((s) => s.demo_id !== DEMO);
  state.tables.hotspots = state.tables.hotspots.filter((h) => h.demo_id !== DEMO);
  steps.forEach((s, i) => {
    const chemin = `${ws}/${DEMO}/${s.id}.html`;
    state.htmlPages[chemin] = pages[i] ?? '';
    state.tables.steps.push({
      ...base,
      id: s.id,
      position: s.position,
      kind: 'html',
      title: s.title,
      page_url: s.page_url,
      image_path: null,
      html_path: chemin,
      html_ops: s.html_ops,
      html_meta: s.html_meta,
      options: { ...base.options, ...s.options },
    });
  });
  hotspots.forEach((h, k) =>
    state.tables.hotspots.push({ ...baseHot, body: '', ...h, id: h.id ?? `hb-${k}`, demo_id: DEMO }),
  );
  r.titres = steps.map((s) => s.title);
  r.bulles = hotspots.map((h) => h.title ?? '');
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  const erreurs = [];
  p.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) erreurs.push(e.message.slice(0, 140));
  });
  try {
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    const cadre = p.frameLocator('.html-stage iframe');
    await cadre.locator('body').waitFor({ timeout: 30000 });
    // La liste de l'éditeur, pas le squelette gris qui s'efface en fondu par-dessus (posé hors de #main)
    const rail = p.locator('#main .rail-list .step');
    await rail.first().waitFor({ timeout: 15000 });
    r.liste = await rail.count();
    // Chaque étape : son nom dans la liste, et du contenu rendu dans le cadre de l'éditeur
    r.rendu = [];
    for (let i = 0; i < steps.length; i++) {
      await rail.nth(i).click();
      await p.waitForTimeout(1500);
      const texte = (
        await cadre
          .locator('body')
          .innerText({ timeout: 10000 })
          .catch(() => '')
      ).trim();
      r.rendu.push({
        nom: (await rail.nth(i).innerText()).replace(/\s+/g, ' ').trim().slice(0, 70),
        caracteres: texte.length,
      });
      if (shots) await p.screenshot({ path: `${shots}-app-etape-${i + 1}.png` });
    }
    // Aperçu : le lecteur affiche la première page
    await rail.first().hover();
    await p.getByRole('button', { name: 'Lire depuis l’étape 1' }).click();
    const lecteur = p
      .frameLocator('iframe.preview-frame')
      .frameLocator('.p-html-frame iframe:not([data-fd-probe])');
    await lecteur.locator('body').waitFor({ timeout: 25000 });
    await p.waitForTimeout(2500);
    r.apercu = (
      await lecteur
        .locator('body')
        .innerText({ timeout: 10000 })
        .catch(() => '')
    ).trim().length;
    r.avertissement = await p
      .frameLocator('iframe.preview-frame')
      .getByText(/Aucune zone cliquable/)
      .count()
      .catch(() => 0);
    if (shots) await p.screenshot({ path: `${shots}-app-apercu.png` });
  } catch (e) {
    r.erreur = String(e.message).split('\n')[0].slice(0, 200);
    if (shots) await p.screenshot({ path: `${shots}-app-erreur.png` }).catch(() => undefined);
  }
  r.erreursApp = erreurs.slice(0, 4);
  await ctx.close();
  return r;
}

module.exports = { ouvrirDansApp };
