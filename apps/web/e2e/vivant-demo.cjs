/**
 * Démo Sandbox publiée d'essai, rejouée en vivant dans le lecteur (vivant-cadres, vivant-scripts). Données fictives, aucune
 * fonction réelle appelée. `reste` complète l'enregistrement de la première page (réponses, scripts à la demande) ;
 * `suite` celui de la deuxième, `fixe` remplace la copie fixe de la première, `accueil` complète son étape publiée.
 */
const playwright = require('playwright');
const { themedContext } = require('./_theme.cjs');

/** Navigateur : chromium, ou BROWSER=firefox, BROWSER=webkit (tâche « Pages vivantes » de la CI). */
const moteur = playwright[process.env.BROWSER ?? 'chromium'];
/** Relance locale : WIDTH=390, THEME=dark. */
const WIDTH = Number(process.env.WIDTH ?? 1280);
const PLAYER = process.env.PLAYER_URL ?? 'http://localhost:5174';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const DEMO = '0b5c1f0e-0000-4000-8000-0000000004c9';
const S1 = '0b5c1f0e-0000-4000-8000-0000000004c1';
const S2 = '0b5c1f0e-0000-4000-8000-0000000004c2';

async function ouvre(b, SITE, code, reste = {}, suite = {}, fixe = null, guidee = false, accueil = {}) {
  const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 800 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  /** Suivi des demandes vers la carte admise (diagnostic d'un navigateur). */
  p.demandes = [];
  p.on('request', (r) => r.url().includes('openstreetmap') && p.demandes.push(`${r.method()} ${r.url()}`));
  p.on('response', (r) => r.url().includes('openstreetmap') && p.demandes.push(`reçu ${r.status()}`));
  p.on(
    'requestfailed',
    (r) => r.url().includes('openstreetmap') && p.demandes.push(`échec ${r.failure()?.errorText}`),
  );
  const page = (titre, script, url) => ({
    url,
    html: `<!doctype html><html lang="fr"><head><title>${titre}</title></head><body><h1>${titre}</h1><p>Écran capturé de la page</p>${script ? '<script data-fd-script="s1"></script>' : ''}</body></html>`,
    scripts: script ? [{ id: 's1', source: 'page', category: 'page', code: script }] : [],
    responses: [],
    ...(url.endsWith('/suite') ? suite : reste),
  });
  const fichiers = {
    'a.json': JSON.stringify(page('Accueil', code, `${SITE}/accueil`)),
    'b.json': JSON.stringify(page('Suite', '', `${SITE}/suite`)),
    'a.html':
      fixe ??
      '<!doctype html><html><body><h1>Accueil</h1><p>Écran capturé de la page</p><i id="fixe"></i></body></html>',
    'b.html': '<!doctype html><html><body><h1>Suite</h1><p>Écran capturé de la page</p></body></html>',
  };
  const step = (id, title, n, plus = {}) => ({
    id,
    kind: 'html',
    title,
    html: {
      url: `assets/${n}.html`,
      title,
      viewport: { w: 1280, h: 720 },
      ops: [],
      links: [],
      live: { url: `assets/${n}.json`, keep: [] },
      ...plus,
    },
  });
  const manifest = {
    schemaVersion: 1,
    demoId: DEMO,
    versionId: '0b5c1f0e-0000-4000-8000-0000000004cf',
    workspaceId: 'w',
    title: 'Cadres',
    locale: 'fr',
    publishedAt: '2026-12-24T10:00:00Z',
    theme: {},
    variables: [],
    kind: guidee ? 'guided' : 'sandbox',
    sandbox: guidee ? null : { start: S1, autoLink: true, unlinked: 'toast', guide: false, keyPages: [] },
    steps: [step(S1, 'Accueil', 'a', accueil), step(S2, 'Suite', 'b')],
  };
  await p.route('**/functions/v1/open-demo', (r) =>
    r.fulfill({
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ status: 'ok', manifest }),
    }),
  );
  await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
  await p.route('**/assets/*', (r) => {
    const f = r.request().url().split('/').pop();
    const body = fichiers[f];
    return body
      ? r.fulfill({
          contentType: f.endsWith('.json') ? 'application/json' : 'text/html',
          headers: cors,
          body,
        })
      : r.fulfill({ status: 404, headers: cors, body: '' });
  });
  await ctx.route('https://www.openstreetmap.org/**', (r) =>
    r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<p>Carte admise</p>' }),
  );
  await p.goto(`${PLAYER}/#/d/${DEMO}`);
  await p.locator('.p-html-frame iframe').first().waitFor();
  return { p, ctx };
}
/** Attend qu'un texte paraisse dans l'un des cadres de la page, à toute profondeur. */
async function texte(p, t, ms = 5000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    for (const f of p.frames())
      // Un cadre peut ne jamais répondre (Firefox, cadre bloqué puis remplacé) : une seconde au plus
      if (
        await Promise.race([
          f.evaluate((x) => document.body?.innerText.includes(x), t).catch(() => false),
          new Promise((non) => setTimeout(non, 1000)),
        ])
      )
        return true;
    await p.waitForTimeout(100);
  }
  return false;
}

module.exports = { moteur, ouvre, texte, cors };
