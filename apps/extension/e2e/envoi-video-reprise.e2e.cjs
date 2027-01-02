/**
 * Envoi d'une vidéo interrompu puis repris (défaut 1 de docs/tech/capture-en-direct.md, vidéo). Les
 * identifiants de la démo et de l'étape étaient tirés à chaque essai : après une coupure, un second « Envoyer »
 * créait une seconde démo et renvoyait toute la vidéo.
 * Le test joue la base (unicité des identifiants) et coupe le réseau à l'insertion de l'étape.
 *  1. Coupure à la fin de l'envoi : l'écran le dit, « Envoyer » redevient disponible.
 *  2. Second « Envoyer » : une seule démo, une seule étape ; la vidéo et la webcam, déjà déposées, ne sont pas
 *     renvoyées.
 *  3. L'éditeur s'ouvre sur cette démo.
 * Vidéo fictive posée dans le navigateur (aucun enregistrement réel). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const fixture = fs
    .readFileSync(path.resolve(__dirname, '../../web/e2e/fixture-video.webm'))
    .toString('base64');
  // Vidéo fictive gardée dans le navigateur, comme après un enregistrement
  await popup.evaluate(
    async (a) => {
      const bytes = Uint8Array.from(atob(a.fixture), (c) => c.charCodeAt(0));
      const frame = async (hue) => {
        const c = new OffscreenCanvas(640, 400);
        const g = c.getContext('2d');
        g.fillStyle = `hsl(${hue} 50% 80%)`;
        g.fillRect(0, 0, 640, 400);
        return c.convertToBlob({ type: 'image/webp' });
      };
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('fd-video', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('video', { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const v = {
        id: 'current',
        blob: new Blob([bytes], { type: 'video/webm' }),
        mime: 'video/webm',
        durationMs: 8000,
        marks: [{ t: 1200, label: 'Créer un projet', manual: false, zones: [] }],
        frames: [await frame(200)],
        hasVoice: false,
        hasSound: true,
        webcam: new Blob([bytes], { type: 'video/webm' }),
        micDenied: true,
        blurredZones: 0,
        workspaceId: a.WS,
        title: 'Vidéo test',
        device: 'desktop',
        viewport: null,
        url: 'http://localhost:54400/page',
      };
      await new Promise((res, rej) => {
        const t = db.transaction('video', 'readwrite');
        t.objectStore('video').put(v);
        t.oncomplete = res;
        t.onerror = () => rej(t.error);
      });
    },
    { fixture, WS },
  );

  // Base jouée par le test : unicité des identifiants, comme la vraie
  const base = { demos: [], steps: [], videos: 0 };
  let coupure = 1; // la 1re insertion de l'étape tombe pendant une coupure de réseau
  const json = (route, status, body) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  await ctx.route('**/rest/v1/demos**', (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const b = req.postDataJSON();
    const id = b.id ?? require('crypto').randomUUID();
    if (base.demos.some((d) => d.id === id))
      return json(route, 409, { code: '23505', message: 'duplicate key value violates unique constraint' });
    base.demos.push({ ...b, id });
    return json(route, 201, { id });
  });
  await ctx.route('**/rest/v1/steps**', (route) => {
    const req = route.request();
    const un = /[?&]id=eq\.([^&]+)/.exec(req.url())?.[1];
    if (req.method() === 'GET' && un)
      return json(
        route,
        200,
        base.steps.filter((x) => x.id === un).map((x) => ({ id: x.id })),
      );
    if (req.method() !== 'POST') return route.continue();
    if (--coupure === 0) return route.abort('internetdisconnected');
    const b = req.postDataJSON();
    if (base.steps.some((x) => x.id === b.id))
      return json(route, 400, { code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' });
    base.steps.push(b);
    return json(route, 201, null);
  });
  // Dépôts de vidéo par reprise : chaque création de fichier est comptée, puis servie par le faux serveur
  await ctx.route('**/storage/v1/upload/resumable', (route) => {
    if (route.request().method() === 'POST') base.videos++;
    return route.continue();
  });

  const vr = await ctx.newPage();
  await vr.goto(`chrome-extension://${extId}/video-review.html`);
  await vr.locator('#send:not([disabled])').waitFor();

  // 1. Premier envoi : coupure à l'insertion de l'étape
  await vr.click('#send');
  await vr.locator('#send-err:not([hidden])').waitFor({ timeout: 30000 });
  const apres1 = {
    demos: base.demos.length,
    etapes: base.steps.length,
    videos: base.videos,
    texte: (await vr.textContent('#send-err')).replace(/\s+/g, ' ').trim(),
  };
  ok(
    apres1.demos === 1 && apres1.etapes === 0 && apres1.videos === 2,
    `coupure à la fin de l’envoi : démo créée, vidéo et webcam déposées, étape pas encore là (${JSON.stringify({ ...apres1, texte: undefined })})`,
  );
  ok(/Pas de connexion à Internet/.test(apres1.texte), `l’écran dit que rien n’est perdu (${apres1.texte})`);
  // Lot E (E13) : le message est dans la barre du bas, à gauche du bouton ; le bandeau du haut reste caché
  const pied = await vr.evaluate(() => {
    const err = document.getElementById('send-err').getBoundingClientRect();
    const send = document.getElementById('send');
    const bar = document.querySelector('.bar').getBoundingClientRect();
    return {
      dansLaBarre: err.top >= bar.top && err.bottom <= bar.bottom,
      ecart: Math.round(send.getBoundingClientRect().left - err.right),
      enHaut: !document.getElementById('alert').hidden,
      decrit: send.getAttribute('aria-describedby'),
    };
  });
  ok(
    pied.dansLaBarre && pied.ecart >= 0 && pied.ecart < 24 && !pied.enHaut && pied.decrit === 'send-err',
    `lot E : message d’échec dans la barre du bas, à moins de 24 px du bouton, bandeau du haut caché (${JSON.stringify(pied)})`,
  );

  // 2. Second « Envoyer », réseau revenu
  await vr.locator('#send:not([disabled])').waitFor();
  await vr.click('#send');
  const arrive = await vr.waitForURL(/#\/demos\/[^/]+\/edit/, { timeout: 30000 }).then(
    () => true,
    () => false,
  );
  ok(base.demos.length === 1, `une seule démo après la reprise (${base.demos.length})`);
  ok(
    base.steps.length === 1 && base.steps[0].demo_id === base.demos[0]?.id && base.steps[0].kind === 'video',
    `une seule étape vidéo, dans cette démo (${base.steps.length})`,
  );
  ok(base.videos === 2, `la vidéo et la webcam ne sont pas renvoyées (${base.videos} dépôts en tout)`);
  ok(
    arrive && vr.url().includes(`/demos/${base.demos[0]?.id}/edit`),
    `l’éditeur s’ouvre sur cette démo (${vr.url().split('#')[1]})`,
  );
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
