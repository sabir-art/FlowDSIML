/**
 * Page HTML : les masquages de l'éditeur (flouter, masquer, supprimer, image masquée) et les textes remplacés sont
 * appliqués au fichier publié, pas seulement à l'affichage. De bout en bout : publication dans l'app, lecture des
 * fichiers déposés, puis le lecteur. Une démo publiée avant ce changement ne montre que sa copie fixe.
 * Données fictives. Serveurs attendus : app 5173, lecteur 5174 (e2e/README.md).
 */
const { chromium } = require('playwright');
const { sfx, themedContext } = require('./_theme.cjs');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const FICHE = '0b5c1f0e-0000-4000-8000-0000000008a1';
const LISTE = '0b5c1f0e-0000-4000-8000-0000000008a2';
const AUTRE = '0b5c1f0e-0000-4000-8000-0000000008a3';
const TEXTE = '0b5c1f0e-0000-4000-8000-0000000008a4';
const SECRETS = /Camille|Durand|4 200|Ancien titre|Note interne/;

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` ${JSON.stringify(extra)}` : ''}`);
  if (!c) process.exitCode = 1;
};

const op = (id, sel, o, more = {}) => ({ id, sel, op: o, scope: 'step', ...more });
const OPS = [
  op('o1', '#nom', 'blur', { before: 'Camille Durand' }),
  op('o2', '#salaire', 'hide', { before: '4 200' }),
  op('o3', '#note', 'remove', { before: 'Note interne' }),
  op('o4', '#photo', 'mask'),
  op('o5', 'h1', 'text', { value: 'Fiche salarié', before: 'Ancien titre' }),
];
const fiche = (pix) => `<!doctype html><html><head><title>Fiche</title></head><body><h1>Ancien titre</h1>
  <div id="nom" title="Camille Durand">Camille Durand <img id="portrait" alt="Camille" width="64" height="64" src="${pix}"></div>
  <p id="salaire">4 200 €</p><p id="note">Note interne</p><img id="photo" alt="Durand" src="${pix}"><p id="ville">Ville : Lyon</p></body></html>`;
const vivant = (texte) => ({
  url: 'https://rh.exemple.test/fiche',
  html: '<!doctype html><html><body><div id="r"></div><script data-fd-script="s1"></script></body></html>',
  scripts: [
    {
      id: 's1',
      keep: true,
      category: 'page',
      source: 'page',
      code: `document.getElementById('r').textContent = '${texte}';`,
    },
  ],
  responses: [],
});

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1280, height: 860 }, locale: 'fr-FR' });
  const state = seed();
  const t = state.tables;
  const errors = [];
  const app = await ctx.newPage();
  app.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(`app: ${e.message}`);
  });
  await install(app, state);
  await app.goto(`${APP}/#/demos`);
  // Damier de 2 px : une image réellement floutée devient unie
  const pix = await app.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 32; j++) {
        x.fillStyle = (i + j) % 2 ? '#000' : '#fff';
        x.fillRect(i * 2, j * 2, 2, 2);
      }
    return c.toDataURL('image/png');
  });

  // ───────────────────────── Deux pages : une masquée, une sans modification ─────────────────────────
  const ws = t.workspaces[0].id;
  const base = t.steps.find((s) => s.demo_id === DEMO);
  const demo = t.demos.find((d) => d.id === DEMO);
  demo.kind = 'sandbox';
  demo.sandbox = { start: FICHE, autoLink: true, unlinked: 'toast', guide: false, keyPages: [] };
  t.steps = t.steps.filter((s) => s.demo_id !== DEMO);
  t.hotspots = t.hotspots.filter((h) => !['s1', 's2', 's3'].includes(h.step_id));
  const page = (id, position, title, ops) => ({
    ...base,
    id,
    position,
    title,
    kind: 'html',
    image_path: null,
    html_path: `${ws}/${DEMO}/${id}.html`,
    html_live_path: `${ws}/${DEMO}/${id}.json`,
    html_ops: ops,
    html_meta: { title, url: `https://rh.exemple.test/${title}`, viewport: { w: 1280, h: 720 }, links: [] },
  });
  t.steps.push(
    page(FICHE, 0, 'fiche', OPS),
    page(LISTE, 1, 'liste', []),
    page(AUTRE, 2, 'autre', []),
    page(TEXTE, 3, 'texte', [op('o6', 'h1', 'text', { value: 'Effectif' })]),
  );
  const liste = '<!doctype html><html><head></head><body><h1>Liste</h1><p>Deux salariés</p></body></html>';
  state.htmlPages = {
    [`${ws}/${DEMO}/${FICHE}.html`]: fiche(pix),
    [`${ws}/${DEMO}/${LISTE}.html`]: liste,
    [`${ws}/${DEMO}/${AUTRE}.html`]: liste,
    [`${ws}/${DEMO}/${TEXTE}.html`]: liste.replace('Liste', 'Personnel'),
  };
  state.livePages = {
    [`${ws}/${DEMO}/${FICHE}.json`]: vivant('Camille Durand en direct'),
    [`${ws}/${DEMO}/${LISTE}.json`]: vivant('Liste Deux salariés'),
    // Valeur masquée sur la fiche, écrite autrement dans le code d'une autre page
    [`${ws}/${DEMO}/${AUTRE}.json`]: vivant('Liste Deux salariés, dont Camille\\u0020Durand'),
    [`${ws}/${DEMO}/${TEXTE}.json`]: vivant('Effectif Deux salariés'),
  };

  // ───────────────────────── Éditeur ─────────────────────────
  await app.goto(`${APP}/#/demos/${DEMO}/edit`);
  const bande = app.locator('.html-fixed-band');
  await bande.waitFor();
  ok(
    (await bande.locator('p').allInnerTexts()).join('|') ===
      'Un élément de cette page est flouté, masqué, remplacé ou supprimé\u00a0: la page s’affiche en copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose.',
    'éditeur : une seule bande, « Un élément de cette page est flouté, masqué, remplacé ou supprimé… »',
    await bande.locator('p').allInnerTexts(),
  );
  await bande.getByRole('button', { name: 'Pourquoi\u202f?' }).click();
  ok(
    /contient encore le contenu d’origine/.test(
      await app.getByRole('dialog', { name: 'Pourquoi la copie fixe\u202f?' }).innerText(),
    ),
    'éditeur : « Pourquoi ? » l’explique',
  );
  if (process.env.SHOTS_DIR) {
    // Info-bulle entièrement apparue
    await app
      .getByRole('dialog', { name: 'Pourquoi la copie fixe\u202f?' })
      .evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((x) => x.finished)));
    await app.screenshot({ path: `${process.env.SHOTS_DIR}/masque-editeur${sfx}.png` });
  }
  await app.keyboard.press('Escape');
  // Page sans modification, dont le code contient un texte masqué sur la fiche (spec §9)
  await app.locator('[data-step-index="2"]').click();
  const bandeAutre = bande.filter({ hasText: 'Le code de cette page' });
  await bandeAutre.waitFor();
  ok(
    (await bande.count()) === 1 &&
      (await bandeAutre.locator('p').innerText()) ===
        'Le code de cette page contient encore un texte masqué ou remplacé sur la page «\u202ffiche\u202f»\u00a0: la page s’affiche en copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose.',
    'éditeur : page touchée par une autre, sa bande nomme la page d’origine, pas le texte',
    await bande.allInnerTexts(),
  );
  await bandeAutre.getByRole('button', { name: 'fiche' }).click();
  await bande.filter({ hasText: 'Un élément de cette page' }).waitFor();
  ok(true, 'éditeur : le nom de la page l’ouvre');

  // ───────────────────────── Publication ─────────────────────────
  await app
    .locator('.ed-bar')
    .getByRole('button', { name: /^Publier/ })
    .first()
    .click();
  const dlg = app.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  const avis = dlg.locator('.publish-fixed');
  await avis.getByText('3 pages s’afficheront en copie fixe, sans menus ni onglets animés.').waitFor();
  const hauteur = await avis.evaluate((e) => [e.offsetHeight, parseFloat(getComputedStyle(e).minHeight)]);
  ok(hauteur[0] === hauteur[1], 'fenêtre Publier : la place de l’avis est tenue dès l’ouverture', hauteur);
  await avis.getByRole('button', { name: 'Voir les pages' }).click();
  const pages = (await avis.locator('li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  ok(
    (await avis.getAttribute('role')) === 'status' &&
      pages.join('|') ===
        [
          'fiche Un élément de cette page est flouté, masqué, remplacé ou supprimé.',
          'autre Son code contient encore un texte masqué ou remplacé sur la page « fiche ».',
          'texte Un élément de cette page est flouté, masqué, remplacé ou supprimé.',
        ].join('|'),
    'fenêtre Publier : 3 pages en copie fixe, chacune avec sa raison',
    pages,
  );
  ok(
    (await dlg.getByText(/^\d+ zones? floutées?$/).innerText()) === '1 zone floutée',
    'fenêtre Publier : l’élément flouté de la page HTML est compté, pas les éléments masqués ou supprimés',
  );
  if (process.env.SHOTS_DIR)
    await app.screenshot({ path: `${process.env.SHOTS_DIR}/publier-copie-fixe${sfx}.png` });
  await avis.getByRole('button', { name: 'Masquer les pages' }).click();
  await dlg.getByLabel(/J’ai relu|J'ai relu/).check();
  await dlg.getByLabel(/fictives ou floutées/).check();
  await dlg.getByRole('button', { name: 'Publier en public' }).click();
  await app.waitForFunction(() => /share=lien&published=1/.test(location.hash), null, { timeout: 20000 });

  // ───────────────────────── Fichiers publiés ─────────────────────────
  const publies = Object.entries(state.storage).filter(([k]) => k.startsWith(`published/${DEMO}/`));
  const texteDe = ([, f]) => f.data.toString('utf8');
  const html = publies.find(([k]) => k.includes(`${FICHE}-h-`));
  ok(!!html, 'page masquée : fichier publié');
  const contenu = html ? texteDe(html) : '';
  ok(
    !SECRETS.test(contenu),
    'page masquée : aucun texte d’origine dans le fichier publié',
    contenu.match(SECRETS),
  );
  ok(!contenu.includes(pix.slice(0, 200)), 'page masquée : aucune image d’origine dans le fichier publié');
  ok(contenu.includes('Ville : Lyon') && contenu.includes('Fiche salarié'), 'le reste de la page est intact');
  const fuites = publies.filter((f) => SECRETS.test(texteDe(f))).map(([k]) => k);
  ok(fuites.length === 0, 'aucun fichier publié ne porte un texte d’origine, manifeste compris', fuites);
  ok(!publies.some(([k]) => k.includes(`${FICHE}-l-`)), 'page masquée : enregistrement vivant non publié');
  ok(
    publies.some(([k]) => k.includes(`${LISTE}-l-`)),
    'page sans masquage : enregistrement vivant publié',
  );
  ok(!publies.some(([k]) => k.includes(`${TEXTE}-l-`)), 'texte remplacé : enregistrement vivant non publié');
  ok(
    !publies.some(([k]) => k.includes(`${AUTRE}-l-`)),
    'valeur masquée retrouvée dans l’enregistrement d’une autre page : non publié',
  );
  const enLigne = JSON.parse(state.storage[`published/${DEMO}/latest.json`].data.toString()).steps;
  ok(
    JSON.stringify(enLigne.map((s) => [!!s.html.live, s.html.fixed])) ===
      '[[false,true],[true,false],[false,true],[false,true]]',
    'manifeste : une seule page vivante, les autres en copie fixe',
    enLigne.map((s) => [!!s.html.live, s.html.fixed]),
  );
  const autre = publies.find(([k]) => k.includes(`${LISTE}-h-`));
  ok(!!autre && texteDe(autre) === liste, 'page sans modification : fichier publié à l’identique');
  const img = await app.evaluate(async (h) => {
    const src = new DOMParser()
      .parseFromString(h, 'text/html')
      .querySelector('#portrait')
      ?.getAttribute('src');
    const i = new Image();
    i.src = src;
    await i.decode();
    const c = document.createElement('canvas');
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    const x = c.getContext('2d');
    x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let min = 255;
    let max = 0;
    for (let k = 0; k < d.length; k += 4) {
      min = Math.min(min, d[k]);
      max = Math.max(max, d[k]);
    }
    return { w: c.width, h: c.height, ecart: max - min };
  }, contenu);
  ok(img.w === 64 && img.h === 64 && img.ecart < 60, 'image floutée : même taille, damier illisible', img);

  // ───────────────────────── Lecteur ─────────────────────────
  const ouvre = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => {
      if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(`lecteur: ${e.message}`);
    });
    const vus = [];
    p.on('request', (r) => vus.push(r.url()));
    await install(p, state);
    await p.goto(`${PLAYER}/#/d/${DEMO}`);
    const f = p.frameLocator('.p-html-frame iframe:not([data-fd-probe])').first();
    await f.locator('#ville').waitFor();
    return { p, f, vus };
  };
  {
    const { p, f } = await ouvre();
    const vu = await f.locator('body').evaluate(() => {
      const st = (s) => getComputedStyle(document.querySelector(s));
      return {
        nom: document.querySelector('#nom').textContent.trim(),
        flou: st('#nom').filter,
        salaire: st('#salaire').display,
        note: st('#note').display,
        titre: document.querySelector('h1').textContent,
        photo: document.querySelector('#photo').getBoundingClientRect().width,
      };
    });
    ok(
      vu.nom === 'Xxxxxxx Xxxxxx' &&
        vu.flou === 'blur(6px)' &&
        vu.salaire === 'none' &&
        vu.note === 'none' &&
        vu.titre === 'Fiche salarié' &&
        vu.photo === 64,
      'lecteur : même affichage qu’avant (flou, masqués, titre, place de l’image)',
      vu,
    );
    const ligne = p.locator('.p-html-asis');
    ok(
      (await ligne.innerText()) ===
        'Cette page s’affiche telle qu’à la capture\u00a0: certains éléments ne réagissent pas.' &&
        (await ligne.locator('[title]').getAttribute('title')) ===
          'La version interactive de cette page n’est pas disponible dans cette démo.',
      'lecteur : ligne neutre, qui ne dit pas qu’un contenu est masqué',
    );
    if (process.env.SHOTS_DIR) {
      await p.setViewportSize({ width: 390, height: 800 });
      await p.waitForTimeout(500);
      await p.screenshot({ path: `${process.env.SHOTS_DIR}/lecteur-copie-fixe-390${sfx}.png` });
    }
    await p.close();
  }

  // ───────────────────────── Démo publiée avant ce changement ─────────────────────────
  const cle = `published/${DEMO}/latest.json`;
  const m = JSON.parse(state.storage[cle].data.toString());
  m.steps[0].html.live = { url: `assets/${FICHE}-l-ancien.json` };
  state.storage[cle].data = Buffer.from(JSON.stringify(m));
  state.storage[`published/${DEMO}/assets/${FICHE}-l-ancien.json`] = {
    data: Buffer.from(JSON.stringify(vivant('Camille Durand en direct'))),
    type: 'application/json',
  };
  {
    const { p, vus } = await ouvre();
    await p.waitForTimeout(3000);
    ok(
      !vus.some((u) => u.includes('-l-ancien')) && (await p.locator('iframe[data-fd-probe]').count()) === 0,
      'ancienne publication : la page masquée reste en copie fixe, son enregistrement n’est pas lu',
    );
    await p.close();
  }
  ok(errors.length === 0, 'aucune erreur de page', errors);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
