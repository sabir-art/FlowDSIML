/**
 * Ce que la publication met en ligne : la démo, et rien de plus. Images réduites à leurs pixels (importées, et déjà dans
 * l'espace), bulle webcam seulement si elle est affichée, variables utilisées seulement. Republier met à jour une ancienne
 * publication. Données fictives, faux Supabase. Usage : node e2e/publication-reduite.e2e.cjs
 */
require('./_delai.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const REPERE = 'REPERE-FICTIF';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const contient = (f, texte) => !!f && Buffer.from(f.data).includes(texte);

/** JPEG avec un bloc de description : appareil fictif, et image à tourner d'un quart de tour (sens 6). */
function avecDescription(jpeg) {
  const nom = Buffer.from(`${REPERE}\0`);
  const tiff = Buffer.alloc(8 + 2 + 24 + 4);
  tiff.write('MM', 0, 'latin1');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(2, 8);
  // 0x010F : fabricant (texte, à la suite)
  tiff.writeUInt16BE(0x010f, 10);
  tiff.writeUInt16BE(2, 12);
  tiff.writeUInt32BE(nom.length, 14);
  tiff.writeUInt32BE(tiff.length, 18);
  // 0x0112 : sens d'affichage
  tiff.writeUInt16BE(0x0112, 22);
  tiff.writeUInt16BE(3, 24);
  tiff.writeUInt32BE(1, 26);
  tiff.writeUInt16BE(6, 30);
  const corps = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, nom]);
  const tete = Buffer.from([0xff, 0xe1, 0, 0]);
  tete.writeUInt16BE(corps.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), tete, corps, jpeg.subarray(2)]);
}

(async () => {
  // Un site fictif intègre le lecteur local : le navigateur le bloquerait sinon (accès à la machine)
  const b = await chromium.launch({
    args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'],
  });
  const errors = [];
  const state = seed();
  const t = state.tables;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  // Le faux Supabase écrit sa session dans chaque cadre : refusé dans une page HTML isolée, sans rapport avec l'app
  p.on('pageerror', (e) => /document is sandboxed/.test(e.message) || errors.push(e.message));
  await install(p, state);
  const ouvre = async (etape) => {
    await p.goto(`${APP}/#/demos/${DEMO}/edit${etape ? `?step=${etape}` : ''}`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img, .vd-stage');
  };
  await ouvre();
  const photo = avecDescription(
    Buffer.from(
      await p.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 200;
        const x = c.getContext('2d');
        x.fillStyle = '#2040a0';
        x.fillRect(0, 0, 320, 200);
        x.fillStyle = '#ff0000';
        x.fillRect(0, 0, 80, 200);
        return c.toDataURL('image/jpeg', 0.95).split(',')[1];
      }),
      'base64',
    ),
  );
  const taille = (f) =>
    p.evaluate(
      async ({ b64, type }) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([bin], { type }));
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        const x = c.getContext('2d');
        x.drawImage(bmp, 0, 0);
        const haut = x.getImageData(bmp.width / 2, 10, 1, 1).data;
        return `${bmp.width} × ${bmp.height}, haut ${haut[0] > 200 && haut[2] < 80 ? 'rouge' : 'autre'}`;
      },
      { b64: Buffer.from(f.data).toString('base64'), type: f.type },
    );
  ok(contient({ data: photo }, REPERE), 'le contrôle voit le bloc de description dans le fichier d’origine');

  // ===== Import =====
  const avant = t.steps.length;
  await p
    .locator('.rail-foot input[type=file]')
    .first()
    .setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  await jusqua(() => t.steps.length === avant + 1);
  const importee = t.steps.find((s) => s.element_meta?.imported);
  const stockee = state.storage[`captures/${importee.image_path}`];
  ok(
    !contient(stockee, REPERE),
    `import : le fichier gardé n’a que l’image (${importee.image_path.slice(-5)})`,
  );
  ok(
    (await taille(stockee)) === '200 × 320, haut rouge' &&
      importee.image_width === 200 &&
      importee.image_height === 320,
    `import : l’image garde son sens et sa taille (${await taille(stockee)})`,
  );

  // ===== Démo d'avant : le fichier de l'espace a encore son bloc, la webcam est masquée, une variable ne sert pas =====
  const [s1, s2] = t.steps.filter((s) => s.demo_id === DEMO && s.kind === 'image' && s !== importee);
  const ws = t.demos.find((d) => d.id === DEMO).workspace_id;
  const png = state.storage[`captures/${s2.image_path}`] ?? {
    data: fs.readFileSync(path.join(__dirname, 'fixture.png')),
    type: 'image/png',
  };
  Object.assign(s1, {
    image_path: `${ws}/${DEMO}/ancienne.jpg`,
    element_meta: { imported: true },
    blurs: [],
    options: {},
  });
  state.storage[`captures/${s1.image_path}`] = { data: photo, type: 'image/jpeg' };
  Object.assign(s2, { blurs: [], options: {}, title: 'Bienvenue {{prenom|ici}}' });
  state.storage[`captures/${s2.image_path}`] = png;
  const video = {
    ...s1,
    id: 'vid-1',
    position: 90,
    kind: 'video',
    image_path: null,
    element_meta: { imported: true },
    video_path: `${ws}/${DEMO}/ecran.webm`,
    webcam_path: `${ws}/${DEMO}/webcam.webm`,
    video_duration_ms: 3000,
    video: { pauses: [], captions: [], cuts: [], webcam: { show: false, pos: 'br', size: 'm' } },
  };
  t.steps.push(video);
  state.storage[`videos/${video.video_path}`] = {
    data: fs.readFileSync(path.join(__dirname, 'fixture-video-1440x900.webm')),
    type: 'video/webm',
  };
  state.storage[`videos/${video.webcam_path}`] = {
    data: fs.readFileSync(path.join(__dirname, 'fixture-webcam.webm')),
    type: 'video/webm',
  };
  const variable = (key, default_value) =>
    t.variables.push({ id: `var-${key}`, workspace_id: ws, key, label: key, default_value });
  variable('prenom', 'Camille');
  variable('client_secret', 'Société Fictive');

  // Logo de la démo, déposé avant
  const adresse = await p.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((r) => r.name)
      .find((n) => n.includes('/rest/v1/')),
  );
  const racine = `${new URL(adresse).origin}/storage/v1/object/public/`;
  state.storage['branding/ws-1/logo-ancien.jpg'] = { data: photo, type: 'image/jpeg' };
  const demo = t.demos.find((d) => d.id === DEMO);
  demo.settings = {
    ...demo.settings,
    theme: { ...demo.settings.theme, logoUrl: `${racine}branding/ws-1/logo-ancien.jpg` },
  };

  // Page HTML avec le titre et les descriptions de la page d'origine ; onglets de capture ; sites autorisés
  t.steps.push({
    ...s1,
    id: 'page-1',
    position: 91,
    kind: 'html',
    title: 'Fiche',
    image_path: null,
    element_meta: {},
    options: { tab: { n: 1, title: 'Onglet jamais montré' }, showTabs: false },
    html_path: `${ws}/${DEMO}/page.html`,
    html_ops: [],
    html_meta: { title: 'Dossier fictif', url: 'https://app.example.com/', links: [] },
  });
  state.storage[`html/${ws}/${DEMO}/page.html`] = {
    data: Buffer.from(
      '<!doctype html><html><head><meta charset="utf-8"><title>Dossier fictif</title><meta name="description" content="Dossier fictif"></head><body><!-- Dossier fictif --><h1>Fiche</h1></body></html>',
    ),
    type: 'text/html',
  };
  s2.options = { tab: { n: 1, title: 'Onglet montré' }, tabCaptured: { n: 2, title: 'Onglet d’origine' } };
  demo.settings = {
    ...demo.settings,
    allowedEmbedOrigins: ['intranet.acme.example', '*.partenaire.example'],
  };

  const publie = async () => {
    await ouvre();
    await p
      .locator('.ed-bar')
      .getByRole('button', { name: /^Publier/ })
      .first()
      .click();
    const dlg = p.locator('dialog.gdpr-dialog[open]');
    await dlg.waitFor();
    await dlg.getByLabel(/J’ai relu/).check();
    const n = t.demo_versions.length;
    await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
    await jusqua(() => t.demo_versions.length > n);
    await jusqua(() => t.demos.find((d) => d.id === DEMO).current_version_id === t.demo_versions.at(-1).id);
    // L'app ouvre ensuite Partager : attendue, pour ne pas la trouver ouverte au passage suivant
    await p.waitForFunction(() => /published=1/.test(location.hash));
    const enLigne = JSON.parse(Buffer.from(state.storage[`published/${DEMO}/latest.json`].data).toString());
    return { enLigne, base: t.demo_versions.at(-1).manifest };
  };
  const fichiers = () => Object.entries(state.storage).filter(([k]) => k.startsWith(`published/${DEMO}/`));
  const etape = (m, id) => m.steps.find((s) => s.id === id);

  // Fichier déjà en ligne sous son nom d'avant
  const avantUrl = `published/${DEMO}/assets/${s1.id}.webp`;
  state.storage[avantUrl] = { data: photo, type: 'image/jpeg' };
  const un = await publie();
  const restes = fichiers()
    .filter(([, f]) => contient(f, REPERE))
    .map(([k]) => k.split('/').pop());
  ok(!restes.length, `images publiées : que des pixels (${restes.join(', ') || 'aucun reste'})`);
  const url = etape(un.enLigne, s1.id).image.url;
  const image = state.storage[`published/${DEMO}/${url}`];
  ok(
    /-c1\.webp$/.test(url) && !!image && url === etape(un.base, s1.id).image.url,
    `image publiée sous son nom à jour, en ligne et dans la version gardée (${url})`,
  );
  ok(
    !contient(state.storage[avantUrl], REPERE) &&
      !state.storage[`published/${DEMO}/${etape(un.enLigne, s2.id).image.url.replace('-c1', '')}`],
    'nom d’avant : remplacé s’il était en ligne, jamais ajouté',
  );
  ok(!!image && (await taille(image)) === '200 × 320, haut rouge', 'image publiée : même sens, même taille');
  const capture = state.storage[`published/${DEMO}/${etape(un.enLigne, s2.id).image.url}`];
  ok(
    !!capture && Buffer.from(capture.data).equals(Buffer.from(png.data)) && capture.type === png.type,
    'capture qui n’a que son image : publiée telle quelle, sans perte',
  );
  ok(
    !fichiers().some(([k]) => /-w-c1\.webm$/.test(k)) && fichiers().some(([k]) => /-v-c1\.webm$/.test(k)),
    'webcam masquée : son fichier n’est pas publié, la vidéo de l’écran l’est',
  );
  ok(etape(un.enLigne, 'vid-1').video.webcam === null, 'webcam masquée : absente du fichier de la démo');
  ok(
    un.enLigne.variables.some((v) => v.key === 'prenom') &&
      !JSON.stringify(un.enLigne).includes('Société Fictive') &&
      !JSON.stringify(un.enLigne).includes('client_secret'),
    `variables : celles que la démo utilise (${un.enLigne.variables.map((v) => v.key)})`,
  );

  const logo = un.enLigne.theme.logoUrl;
  const copie = state.storage[logo.slice(racine.length)];
  ok(
    /\/published\/.*-c1\.webp$/.test(logo) &&
      !!copie &&
      !contient(copie, REPERE) &&
      un.base.theme.logoUrl === logo,
    `logo déjà déposé : une copie qui n’a que l’image (${logo.split('/').pop()})`,
  );

  // ===== Page HTML, onglets, sites autorisés =====
  const texte = JSON.stringify(un.enLigne);
  const page = etape(un.enLigne, 'page-1').html;
  const publiee = state.storage[`published/${DEMO}/${page.url}`];
  ok(
    /-c1\.html$/.test(page.url) &&
      !fichiers().some(([k, f]) => /\.html$/.test(k) && contient(f, 'Dossier fictif')) &&
      contient(publiee, '<h1>Fiche</h1>'),
    `page HTML publiée : sans le titre ni les descriptions d’origine (${page.url.split('/').pop()})`,
  );
  ok(
    !/Dossier fictif|jamais montré|Onglet d’origine/.test(texte) && texte.includes('Onglet montré'),
    'fichier de la démo : ni titre d’origine, ni onglet que le visiteur ne voit pas',
  );
  ok(
    !/acme\.example|partenaire/.test(JSON.stringify(un.enLigne.allowedEmbedOrigins)) &&
      un.enLigne.allowedEmbedOrigins.length === 2,
    'sites autorisés : illisibles dans le fichier de la démo',
  );
  for (const [site, permis] of [
    ['https://intranet.acme.example', true],
    ['https://www.partenaire.example', true],
    ['https://autre.example', false],
  ]) {
    const v = await ctx.newPage();
    await install(v, state);
    await v.route(`${site}/**`, (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><body style="margin:0"><iframe src="${PLAYER}/#/d/${DEMO}" style="border:0;width:100vw;height:100vh"></iframe></body>`,
      }),
    );
    await v.goto(`${site}/`);
    const cadre = v.frameLocator('iframe');
    const vue = permis
      ? cadre.getByText('Créez une opportunité').first()
      : cadre.getByText('Intégration non autorisée').first();
    const lu = await vue.waitFor({ timeout: 15000 }).then(
      () => true,
      () => false,
    );
    ok(lu, `intégrée sur ${site} : ${permis ? 'la démo s’ouvre' : 'refusée'}`);
    if (!lu) console.log((await cadre.locator('body').innerText()).slice(0, 200));
    await v.close();
  }

  // ===== Webcam affichée : publiée =====
  video.video = { ...video.video, webcam: { show: true, pos: 'br', size: 'm' } };
  const deux = await publie();
  ok(
    fichiers().some(([k]) => /-w-c1\.webm$/.test(k)) && !!etape(deux.enLigne, 'vid-1').video.webcam?.url,
    'webcam affichée : son fichier est publié',
  );

  // ===== Image masquée : un seul nom à jour, celui du masque =====
  s1.blurs = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }];
  const trois = await publie();
  ok(
    /-m3\.webp$/.test(etape(trois.enLigne, s1.id).image.url) &&
      etape(trois.base, s1.id).image.url === etape(trois.enLigne, s1.id).image.url,
    `image masquée : son nom de masque (${etape(trois.enLigne, s1.id).image.url})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
