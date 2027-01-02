/**
 * L48-C : assistant de démarrage en 5 étapes (progression, prénom prérempli, espace créé à l'étape 2,
 * usages et reprise après rechargement, détection de l'extension, première capture) et import d'images (Nouvelle démo, une étape
 * par image dans l'ordre des fichiers ; outil « Remplacer l'image » de l'éditeur). Données fictives.
 * Usage : SHOTS_DIR=… [THEME=dark] node e2e/onboarding-import.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
// Lot B (25/12) : sans lien d'installation, même phrase pour tous
const SANS_LIEN =
  'L’extension TutoClick n’est pas encore disponible pour votre espace. En attendant, importez vos captures d’écran.';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch({
    args: ['--lang=fr-FR'],
    env: { ...process.env, LANG: 'fr_FR.UTF-8', LANGUAGE: 'fr_FR:fr', LC_ALL: 'fr_FR.UTF-8' },
  });
  const ctx = await themedContext(b, {
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    for (const x of await page.locator('.toast-close').all()) await x.click().catch(() => {});
    await page.mouse.move(0, 0);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}${sfx}.png` });
  };
  const state = seed();
  const t = state.tables;
  await install(page, state);
  // Deux images de tailles différentes, nommées dans le désordre
  await page.goto(`${APP}/#/`);
  await page.waitForTimeout(300);
  const img = async (w, h) => page.screenshot({ clip: { x: 0, y: 0, width: w, height: h } });
  const files = [
    { name: 'ecran-10.png', mimeType: 'image/png', buffer: await img(400, 250) },
    { name: 'ecran-2.png', mimeType: 'image/png', buffer: await img(300, 200) },
  ];

  // ===== L48-C : assistant en 5 étapes =====
  await page.goto(`${APP}/#/onboarding`);
  const bar = page.getByRole('progressbar', { name: 'Progression' });
  await bar.waitFor();
  ok(
    (await bar.getAttribute('aria-valuetext')) === 'Étape 1 sur\u00a05' &&
      (await bar.getAttribute('aria-valuemax')) === '5',
    'étape 1 sur 5 (progressbar)',
  );
  const precedente = page.getByRole('button', { name: 'Étape précédente' });
  ok((await precedente.count()) === 0, 'pas de « Étape précédente » à l’étape 1');
  // C4 : à l'ouverture, focus sur le titre, sans anneau (même hors clavier)
  // Le focus est posé après le rendu : on attend qu'il soit sur le titre avant de mesurer
  await page
    .waitForFunction(() => document.activeElement === document.querySelector('h1.obx-h1'))
    .catch(() => {});
  const ring1 = await page.locator('h1.obx-h1').evaluate((el) => {
    const cs = getComputedStyle(el);
    return document.activeElement === el && `${cs.outlineStyle}|${cs.boxShadow}`;
  });
  ok(ring1 === 'none|none', `ouverture : titre focalisé sans anneau (${ring1})`);
  ok((await page.getByLabel('Prénom').inputValue()) === 'Alice', 'prénom prérempli depuis le profil');
  await pick(page.getByLabel('Fonction (facultatif)'), 'trainer');
  ok(/Formateur ou formatrice/.test(await page.locator('.obx-preview').innerText()), 'aperçu : fonction');
  await shot('l48c-1-profil');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // Étape 2 : espace (titre focalisé sans anneau)
  const h2 = page.getByRole('heading', { name: 'Nommez votre espace' });
  await h2.waitFor();
  await page
    .waitForFunction(() => document.activeElement === document.querySelector('h1.obx-h1'))
    .catch(() => {});
  const ring = await h2.evaluate((el) => {
    const cs = getComputedStyle(el);
    return document.activeElement === el && `${cs.outlineStyle}|${cs.boxShadow}`;
  });
  ok(ring === 'none|none', `titre focalisé sans anneau de focus (${ring})`);
  // N-06 : un nom est proposé d'après l'adresse ; vidé, il redevient obligatoire
  await page.getByLabel('Nom de l’espace').fill('');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  ok((await page.locator('#obx-name-err').count()) === 1, 'nom obligatoire : message sous le champ');
  await page.getByLabel('Nom de l’espace').fill('Service RH Acme');
  ok(
    /Service RH Acme/.test(await page.locator('.obx-preview').innerText()),
    'aperçu : nom dans la barre latérale',
  );
  await page.keyboard.press('Enter');

  // Étape 3 : usages (plusieurs réponses) ; rechargement : reprise à la même étape
  await page.getByRole('heading', { name: 'À quoi servira TutoClick ?' }).waitFor();
  ok(
    t.workspaces.some((w) => w.name === 'Service RH Acme'),
    'espace créé à la sortie de l’étape 2',
  );
  await page.getByRole('checkbox', { name: /Former les conseillers/ }).check();
  ok(
    (await page.locator('.obx-tpl').first().textContent()) === 'Accueil',
    'aperçu : « Accueil » en premier pour « Former les conseillers »',
  );
  await page.reload();
  await page.getByRole('heading', { name: 'À quoi servira TutoClick ?' }).waitFor();
  ok(
    (await page.getByRole('checkbox', { name: /Former les conseillers/ }).isChecked()) &&
      (await bar.getAttribute('aria-valuetext')) === 'Étape 3 sur\u00a05',
    'rechargement : même étape, réponses gardées',
  );
  await shot('l48c-3-usage');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // Étape 4 : extension disponible (VITE_EXTENSION_URL, cas du site en ligne) ou non (ONB-02 §1 : l'étape
  // s'ouvre alors directement sur l'import)
  const h4 = page.getByRole('heading', { name: /^(Installez l’extension|Importez vos captures)$/ });
  await h4.waitFor();
  const published = (await h4.textContent()) === 'Installez l’extension';
  ok((await page.getByText('Extension détectée').count()) === 0, 'extension pas encore détectée');
  if (published) {
    ok(
      /^https:\/\//.test(
        (await page.getByRole('link', { name: /Ajouter à Chrome/ }).getAttribute('href')) ?? '',
      ) && (await page.getByText('Chrome, Edge, Brave et Arc').count()) === 1,
      'extension publiée : lien vers la fiche et navigateurs, sans « Bientôt disponible »',
    );
  } else {
    // ONB-02 §1 : import d'emblée, sans « Bientôt disponible », sans lien vers l'extension ni « Continuer »
    ok(
      (await page.getByRole('group', { name: 'Importer des images' }).count()) === 1 &&
        (await page.getByRole('button', { name: 'Importer des images' }).count()) === 1 &&
        (await page.getByText('Bientôt disponible').count()) === 0 &&
        (await page.getByRole('button', { name: 'Capturer avec l’extension à la place' }).count()) === 0 &&
        (await page.getByRole('button', { name: 'Continuer', exact: true }).count()) === 0,
      'ONB-02 §1 : extension pas encore disponible, l’étape s’ouvre sur l’import',
    );
    ok(
      (await page.getByText(SANS_LIEN, { exact: true }).count()) === 1 &&
        (await page.getByRole('button', { name: 'Continuer sans importer' }).count()) === 1,
      'ONB-02 §1 (r110, r122) : phrase « L’extension TutoClick n’est pas encore disponible… » et « Continuer sans importer »',
    );
    ok(
      (await page.getByText('Chrome, Edge, Brave et Arc').count()) === 0,
      'extension pas disponible : pas de liste de navigateurs',
    );
  }
  t.profiles[0].extension_seen_at = new Date().toISOString();
  // Sans fiche, l'extension qui répond (installée hors store) devient disponible : l'étape bascule seule
  await page.getByText('Extension détectée').waitFor({ timeout: 4000 });
  ok(true, 'extension détectée en 2 s, sans recharger');
  ok(
    (await page.getByText('Chrome, Edge, Brave et Arc').count()) === 1,
    'extension détectée : navigateurs affichés',
  );
  ok(
    (await page.getByRole('button', { name: 'Ajouter à Chrome' }).count()) === 0 &&
      (await page.getByRole('link', { name: /Ajouter à Chrome/ }).count()) === 0,
    'C3 : extension détectée, « Ajouter à Chrome » masqué',
  );
  await shot('l48c-4-extension');
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();

  // Étape 5 : première capture
  await page.getByRole('heading', { name: 'Lancez votre première capture' }).waitFor();
  ok((await page.locator('.obx-lines li').count()) === 3, 'trois lignes numérotées');
  // ONB-02 §2 A : pas de lien vers une démo d'exemple tant qu'elle n'existe pas
  ok(
    (await page.getByText(/Voir une démo d’exemple/).count()) === 0,
    'étape 5 A : pas de « Voir une démo d’exemple »',
  );
  await page.getByRole('button', { name: 'Ouvrir mon espace' }).click();
  await page.waitForURL(/#\/$/);
  ok(true, '« Ouvrir mon espace » mène à Démos');

  // Nouvelle démo > Modèles : « Accueil » en premier
  await page.getByRole('button', { name: 'Nouvelle démo' }).first().click();
  const nd = page.getByRole('dialog', { name: 'Nouvelle démo' });
  await nd.waitFor();
  // L48-G : étape 1 (type de contenu), puis la source
  await nd.getByRole('button', { name: 'Continuer', exact: true }).click();

  // ===== Nouvelle démo > Importer des images =====
  // MEDIA-01 §18.3 : zone large dans la carte de choix, compteur après dépôt, puis « Créer la démo »
  const zone = nd.getByRole('group', { name: 'Importer des images' });
  const imp = zone.getByRole('button', { name: 'Choisir des images…' });
  ok((await imp.isEnabled()) && !/Bientôt/.test(await zone.innerText()), 'import actif');
  ok(
    /Importer des images/.test(await zone.innerText()) &&
      /Une étape par image, dans l’ordre des noms de fichiers\. PNG, JPEG ou WebP\./.test(
        await zone.innerText(),
      ),
    'zone large : titre, aide (formats)',
  );
  ok(
    (await nd.getByRole('button', { name: 'Créer la démo' }).count()) === 0,
    'pas de « Créer la démo » sans image',
  );
  if (SHOTS) {
    await page.mouse.move(0, 0);
    await nd.screenshot({ path: `${SHOTS}/rev-06-nouvelle-demo${sfx}.png` });
  }
  const before = t.demos.length;
  await nd.locator('#newdemodialog-file').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('x'),
  });
  ok(
    (await zone.getByRole('alert').textContent()) === 'Format non accepté\u00a0: PNG, JPEG ou WebP.',
    'fichier refusé : erreur dans la zone',
  );
  await nd.locator('#newdemodialog-file').setInputFiles(files);
  await zone.getByText('2 images', { exact: true }).waitFor();
  ok(t.demos.length === before, 'compteur « 2 images » : rien n’est créé avant « Créer la démo »');
  ok(
    (await nd.getByRole('button', { name: /démo vide/ }).count()) === 0,
    'images choisies : plus de « démo vide »',
  );
  // Lot F : la source est décidée, il ne reste que la zone et un seul bouton principal
  ok(
    (await nd.locator('.nd-sources > li').count()) === 1 && (await nd.locator('.nd-src').count()) === 0,
    'images choisies : plus de modèle, d’IA ni d’extension',
  );
  ok(
    (await nd.locator('.fd-btn--primary:visible').count()) === 1,
    'images choisies : un seul bouton principal',
  );
  {
    const taille = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    const pied = await nd.locator('.fd-modal__foot').evaluate((el) => {
      const s = getComputedStyle(el);
      const dedans = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      return [...el.querySelectorAll('button')]
        .map((x) => ({ r: x.getBoundingClientRect(), nom: x.textContent.trim() }))
        .sort((x, y) => x.r.top - y.r.top)
        .map(({ r, nom }) => ({ nom, plein: Math.abs(r.width - dedans) <= 1, h: r.height, y: r.top }));
    });
    ok(
      pied.length === 3 &&
        pied.map((x) => x.nom).join() === 'Créer la démo,Retour,Annuler' &&
        pied.every((x) => x.plein && x.h >= 44) &&
        new Set(pied.map((x) => x.y)).size === 3,
      `390 px : boutons empilés en pleine largeur, le principal en premier (${JSON.stringify(pied)})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/lot-f-import-390${sfx}.png` });
    await page.setViewportSize(taille);
  }
  if (SHOTS) await nd.screenshot({ path: `${SHOTS}/rev-06-nouvelle-demo-images${sfx}.png` });
  await nd.getByRole('button', { name: 'Créer la démo' }).click();
  await page.waitForURL(/\/edit\?guide=1$/);
  ok(t.demos.length === before + 1, 'démo créée');
  const id = page.url().match(/demos\/([^/]+)\/edit/)[1];
  const steps = t.steps.filter((s) => s.demo_id === id).sort((a, b) => a.position - b.position);
  ok(
    steps.length === 2 && steps[0].image_width === 300 && steps[1].image_width === 400,
    'une étape par image, dans l’ordre des fichiers (ecran-2 puis ecran-10)',
  );
  ok(
    steps.every((s) => s.element_meta?.imported),
    'étapes marquées importées (bilan RGPD)',
  );
  // Lot C (25/12) : le nom du fichier sert de titre, jamais de texte alternatif
  ok(
    steps.map((s) => s.title).join('|') === 'ecran 2|ecran 10' && steps.every((s) => !s.alt_text),
    `titres tirés des noms de fichiers (${steps.map((s) => s.title).join('|')}), texte alternatif vide`,
  );
  // L'avis est dans le flux, au-dessus de la liste des étapes : il ne couvre rien (un toast couvrait les commentaires)
  const avis = page.locator('.rail .rail-import__box.fd-alert--warning');
  await avis.getByText(/2 images importées, sans détection automatique/).waitFor();
  const [bAvis, bListe] = [await avis.boundingBox(), await page.locator('.rail-list').boundingBox()];
  ok(
    (await page.locator('.toast').count()) === 0 && bAvis.y + bAvis.height <= bListe.y,
    `avertissement dans le flux, au-dessus de la liste des étapes (${JSON.stringify([bAvis, bListe])})`,
  );
  await page.waitForSelector('.canvas-frame img');
  await shot('import-avis');
  // Une image vérifiée : l'avis ne compte plus que l'autre
  await avis.getByRole('button', { name: 'Voir l’étape 1' }).click();
  await page.getByRole('checkbox', { name: 'J’ai vérifié cette image' }).check();
  await avis.getByText(/^Image importée, sans détection automatique\. Vérifiez-la\./).waitFor();
  ok(true, 'première image vérifiée : l’avis ne compte plus que l’autre');
  // La dernière aussi : l'avis n'a plus rien à dire. Décochée, il revient
  await avis.getByRole('button', { name: 'Voir l’étape 2' }).click();
  const verifiee = page.getByRole('checkbox', { name: 'J’ai vérifié cette image' });
  await page.locator('.step[aria-current="step"][data-step-index="1"]').waitFor();
  await verifiee.check();
  await avis.waitFor({ state: 'detached' });
  ok(true, 'toutes les images vérifiées : l’avis disparaît');
  await verifiee.uncheck();
  await avis.waitFor();
  await avis.getByRole('button', { name: 'Fermer' }).click();
  await avis.waitFor({ state: 'detached' });
  ok(true, 'avertissement fermé par sa croix');

  // ===== Nouvelle démo > Modèles : catégorie de l'usage déclaré en premier =====
  // Sous charge (CI), ne pas quitter l'éditeur pendant qu'il se charge encore après l'import :
  // attendre l'état réel (image de l'étape affichée), puis que Démos ait lu ?new=1 (adresse nettoyée)
  await page.waitForSelector('.canvas-frame img');
  await page.goto(`${APP}/#/?new=1`);
  await page.waitForURL((u) => u.hash === '#/');
  const nd2 = page.getByRole('dialog', { name: 'Nouvelle démo' });
  await nd2.waitFor();
  await nd2.getByRole('button', { name: 'Continuer', exact: true }).click();
  await nd2
    .getByRole('button', { name: /Partir d’un modèle/ })
    .first()
    .click();
  const cats = page.getByRole('navigation', { name: 'Catégories de modèles' });
  await cats.waitFor();
  const names = (await cats.getByRole('button').allTextContents()).map((x) =>
    x.replace(/\s*\d+$/, '').trim(),
  );
  ok(
    names[1] === 'Accueil' && names.length === 6,
    `Modèles : « Accueil » en premier, aucune masquée (${names.join(', ')})`,
  );
  await page.keyboard.press('Escape');

  // ===== Onboarding > Importer des captures à la place =====
  await page.goto(`${APP}/#/onboarding`);
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByLabel('Nom de l’espace').fill('Agence Exemple');
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'À quoi servira TutoClick ?' }).waitFor();
  await page.getByRole('button', { name: 'Continuer', exact: true }).click();
  await page.getByRole('heading', { name: 'Installez l’extension' }).waitFor();
  const n = t.demos.length;
  // MEDIA-01 §18.3 : zone large à la place du bloc extension, même aide que « Nouvelle démo »
  ok(
    (await page.getByRole('group', { name: 'Importer des images' }).count()) === 0,
    'onboarding : pas de zone avant le choix',
  );
  await page.getByRole('button', { name: 'Importer des captures à la place' }).click();
  const oz = page.getByRole('group', { name: 'Importer des images' });
  await oz.waitFor();
  ok(
    /Dans l’ordre des noms de fichiers\. PNG, JPEG ou WebP\./.test(await oz.innerText()) &&
      !/Une étape par image/.test(await oz.innerText()) &&
      // Lot B : l'import est l'action principale de l'écran
      (await oz.getByRole('button', { name: 'Importer des images' }).count()) === 1,
    'onboarding : zone large, l’aide ne répète pas la phrase du titre',
  );
  ok((await page.locator('.obx-lines').count()) === 0, 'onboarding : la zone remplace le bloc extension');
  // COMP-01 §18.3 : le titre et la phrase suivent le mode ; ni navigateurs ni illustration de l'extension
  ok(
    (await page.getByRole('heading', { level: 1 }).textContent()) === 'Importez vos captures' &&
      (await page.locator('.obx-sub').textContent()) ===
        'Une étape par image. Rien n’est publié avant que vous le décidiez.',
    'onboarding : titre et phrase du mode import',
  );
  ok(
    (await page.getByText('Chrome, Edge, Brave et Arc').count()) === 0 &&
      (await page.locator('.obx-browser').count()) === 0,
    'onboarding : ligne des navigateurs et illustration masquées en mode import',
  );
  ok(
    (await page.locator('.obx-preview .obx-file').allInnerTexts())
      .map((x) => x.replace(/\s+/g, ' '))
      .join('|') === '1 ecran-1.png|2 ecran-2.png|3 ecran-10.png',
    'onboarding : illustration des trois captures, dans l’ordre des noms',
  );
  ok(
    (await page.getByRole('button', { name: 'Capturer avec l’extension à la place' }).count()) === 1,
    'onboarding\u00a0: lien de retour vers l’extension',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/onboarding-import-zone${sfx}.png` });
  await page
    .locator('#onboarding-file')
    .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  ok(
    (await oz.getByRole('alert').textContent()) === 'Format non accepté\u00a0: PNG, JPEG ou WebP.',
    'onboarding : fichier refusé, erreur dans la zone',
  );
  // PA-02 : titre facultatif, comme dans « Nouvelle démo » ; Entrée ne quitte pas l'écran
  const titre = page.getByLabel('Titre de la démo (facultatif)');
  ok(
    (await titre.getAttribute('placeholder')) === 'Créer un contact' &&
      (await page.locator('#obx-demo-name-help').textContent()) ===
        'Le titre que verront vos visiteurs. Vous pourrez le changer.',
    'PA-02 : champ du titre, exemple et aide',
  );
  await titre.fill('Créer un contact');
  await titre.press('Enter');
  ok(
    (await page.getByRole('heading', { level: 1 }).textContent()) === 'Importez vos captures' &&
      (await titre.inputValue()) === 'Créer un contact',
    'PA-02 : Entrée dans le titre garde l’écran d’import',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/onboarding-import-titre${sfx}.png` });
  await page.locator('#onboarding-file').setInputFiles(files);
  await page.waitForURL(/\/edit\?guide=1$/);
  ok(t.demos.length === n + 1, 'onboarding : « Importer des captures à la place » crée une démo');
  ok(t.demos.at(-1).title === 'Créer un contact', 'PA-02 : la démo porte le titre saisi');

  // ===== PA-01 et PA-03 : éditeur guidé, un seul mot (« bulle ») et une seule consigne =====
  const cadre = page.locator('.stage .canvas-frame:not(.canvas-frame--sk)');
  const guide = page.locator('.guide-bar');
  const sousCapture = page.locator('.canvas-hint');
  await cadre.waitFor();
  await guide.getByText('Cliquez sur la capture, à l’endroit où le visiteur doit cliquer').waitFor();
  await page.locator('.ed-tool').getByRole('button', { name: 'Ajouter une bulle' }).waitFor();
  ok((await sousCapture.count()) === 0, 'PA-03 : pas de seconde consigne sous la capture');
  ok(!/apprenant/i.test(await guide.innerText()), 'PA-03 : la consigne ne dit pas « apprenant »');
  const boite = await cadre.boundingBox();
  await page.mouse.click(boite.x + boite.width * 0.5, boite.y + boite.height * 0.4);
  await page.locator('#hs-title').waitFor();
  await page.fill('#hs-title', 'Ouvrez la fiche');
  await guide.getByRole('button', { name: 'Étape suivante sans bulle' }).click();
  const outil = page.locator('.ed-tool');
  await outil.getByRole('button', { name: 'Ajouter une bulle' }).waitFor();
  ok(
    (await page.locator('#ed-tool-title').innerText()).trim() === 'Étape 2',
    `PA-01 : le panneau est celui de l’étape 2 (${await page.locator('#ed-tool-title').innerText()})`,
  );
  ok(
    (await page.getByRole('button', { name: 'Ajouter un hotspot' }).count()) === 0 &&
      (await page.locator('.canvas-frame.tool-hotspot').count()) === 1,
    'PA-01 : pas de « Ajouter un hotspot », le clic pose toujours la bulle',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editeur-guide-etape-2${sfx}.png` });
  await page.locator('.publish-wrap').getByRole('button', { name: 'Publier' }).click();
  const publier = page.locator('dialog.gdpr-dialog[open]');
  await publier.locator('.publish-todo').waitFor();
  const reste = await publier.locator('.publish-todo li > span').allTextContents();
  ok(reste.includes('Étape 2\u00a0: aucune bulle.'), `PA-01 : Publier (${reste.join(' | ')})`);
  ok(!reste.some((x) => x.startsWith('Le titre de la démo')), 'PA-02 : Publier ne demande plus de renommer');
  if (SHOTS) await publier.screenshot({ path: `${SHOTS}/publier-aucune-bulle${sfx}.png` });
  await page.keyboard.press('Escape');
  await publier.waitFor({ state: 'detached' }).catch(() => {});
  await guide.getByRole('button', { name: 'Masquer l’aide' }).click();
  await sousCapture.getByText('Cliquez sur l’image pour placer un hotspot.').waitFor();
  ok((await guide.count()) === 0, 'PA-03 : aide fermée, la consigne sous la capture revient');

  // ===== Éditeur : « Remplacer l'image » =====
  // Par la liste des Démos : d'un éditeur à l'autre sans elle, l'étape 2 resterait choisie
  await page.goto(`${APP}/#/`);
  await page.getByRole('button', { name: 'Nouvelle démo' }).first().waitFor();
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  // L48-E : outil « Image » du rail
  await page.locator('.ed-rail [data-tool="image"][aria-pressed="false"]').click();
  // INSPECTOR-01 v1.1 (planche Image) : « Remplacer la capture » ouvre un menu (Importer…, médiathèque, Recadrer)
  const rep = page.getByRole('button', { name: 'Remplacer la capture', exact: true });
  ok((await rep.getAttribute('aria-disabled')) === null && (await rep.isEnabled()), 'outil image actif');
  const sel = t.steps
    .filter((s) => s.demo_id === DEMO && s.kind === 'image')
    .sort((a, b) => a.position - b.position)[0];
  await page.locator('input[type=file][aria-label="Remplacer l’image"]').setInputFiles(files[0]);
  let changed = [];
  for (let i = 0; i < 40 && !changed.length; i++) {
    await page.waitForTimeout(150);
    changed = t.steps.filter((s) => s.demo_id === DEMO && s.element_meta?.imported);
  }
  ok(
    changed.length === 1 && changed[0].id === sel.id && changed[0].image_width === 400,
    'image de l’étape remplacée et marquée importée',
  );
  // L'avis suit l'enregistrement de l'image : on l'attend, on ne le lit pas à la volée
  const warned = await page
    .locator('.rail-import__box')
    .filter({ hasText: /^Image importée/ })
    .first()
    .waitFor({ timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  ok(warned, 'avertissement d’import après remplacement');

  // ===== L48-C : 390 px (sans aperçu ni défilement horizontal), « Nouvel espace » =====
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${APP}/#/onboarding`);
  await page.getByRole('progressbar').waitFor();
  ok(
    (await page.locator('.obx-preview').count()) === 0 &&
      !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)),
    '390 px : pas d’aperçu, pas de défilement horizontal',
  );
  await page.evaluate(() => sessionStorage.clear());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${APP}/#/onboarding?nouvel=1`);
  await page.getByRole('heading', { name: 'Nommez votre espace' }).waitFor();
  ok(
    (await page.getByRole('progressbar').count()) === 0,
    'Nouvel espace : une seule étape, sans progression',
  );
  await page.getByLabel('Nom de l’espace').fill('Globex formation');
  await page.getByRole('button', { name: 'Ouvrir mon espace' }).click();
  await page.waitForURL(/#\/$/);
  ok(
    t.workspaces.some((w) => w.name === 'Globex formation'),
    'Nouvel espace : espace créé, retour à Démos',
  );

  // ===== MEDIA-01 §18.3 : images glissées sur la liste des Démos =====
  await page.goto(`${APP}/#/`);
  // Contenu chargé (le squelette n'accepte pas de dépôt)
  await page.locator('.demos-main .demos-row').waitFor();
  await page
    .locator('dialog.new-demo-dialog[open]')
    .waitFor({ state: 'detached' })
    .catch(() => undefined);
  const drag = (type) =>
    page.evaluate(
      ({ type, b64 }) => {
        const el = document.querySelector('.demos-main');
        const dt = new DataTransfer();
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        for (const n of ['ecran-10.png', 'ecran-2.png', 'ecran-1.png'])
          dt.items.add(new File([bytes], n, { type: 'image/png' }));
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      },
      { type, b64: files[0].buffer.toString('base64') },
    );
  ok((await page.locator('.demos-drop').count()) === 0, 'liste des Démos : pas de zone visible au repos');
  await drag('dragenter');
  const veil = page.locator('.demos-drop');
  await veil.waitFor();
  ok(
    (await veil.textContent()) === 'Déposer pour créer une démo à partir des images',
    'fichier glissé sur la page : voile « Déposer pour créer une démo à partir des images »',
  );
  ok(
    await veil.evaluate((el) => {
      const c = getComputedStyle(el);
      return c.borderTopStyle === 'dashed' && c.borderTopWidth === '2px' && c.pointerEvents === 'none';
    }),
    'voile : pointillé de 2 px, il ne gêne pas le dépôt',
  );
  await drag('drop');
  const filled = page.locator('dialog.new-demo-dialog[open]');
  await filled.getByRole('heading', { name: 'Nouvelle démo par captures' }).waitFor();
  ok((await veil.count()) === 0, 'au dépôt : le voile disparaît');
  ok(
    (await filled
      .getByRole('group', { name: 'Importer des images' })
      .getByText('3 images', { exact: true })
      .count()) === 1,
    'au dépôt : « Nouvelle démo » s’ouvre à l’étape 2, déjà remplie (3 images)',
  );
  ok(
    /ecran-1\.png, ecran-2\.png, ecran-10\.png/.test(await filled.locator('.nd-zone').innerText()),
    'images rangées dans l’ordre des noms (1, 2, 10)',
  );
  await filled.getByRole('button', { name: 'Retirer les images' }).click();
  ok(
    (await filled.getByRole('button', { name: 'Choisir des images…' }).count()) === 1 &&
      (await filled.getByRole('button', { name: 'Créer la démo' }).count()) === 0,
    '« Retirer les images » : la zone revient à vide',
  );
  await filled.getByRole('button', { name: 'Annuler' }).click();

  // ===== r109 C2 : étape de l'extension reprise dans un espace existant, selon le rôle et le lien de support =====
  for (const [role, contact, text, href] of [
    ['owner', 'support@acme.example', SANS_LIEN, /^mailto:support@acme\.example\?subject=/],
    ['admin', 'https://aide.acme.example/', SANS_LIEN, /^https:\/\/aide\.acme\.example\/$/],
    ['owner', null, SANS_LIEN, null],
    ['editor', 'support@acme.example', SANS_LIEN, null],
  ]) {
    const p = await (await themedContext(b, { viewport: { width: 1440, height: 900 } })).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    const w = s.tables.workspaces[0];
    w.settings = { ...w.settings, helpContact: contact };
    for (const m of s.tables.members) m.role = role;
    await install(p, s);
    await p.addInitScript(
      (id) => sessionStorage.setItem('fd.onb.step', JSON.stringify({ step: 3, name: 'Acme', wsId: id })),
      w.id,
    );
    await p.goto(`${APP}/#/onboarding`);
    await p.locator('.obx-links').waitFor();
    // Extension publiée (adresse du store réglée) : la ligne n'existe pas
    if (await p.getByRole('link', { name: /Ajouter à Chrome/ }).count()) {
      ok((await p.getByText(text).count()) === 0, `${role} : lien configuré, pas de ligne`);
    } else {
      await p.locator('.obx-sub', { hasText: text }).waitFor();
      const link = p.locator('.obx-links').getByRole('link', { name: 'Demander l’extension' });
      const got = (await link.count()) ? await link.getAttribute('href') : null;
      ok(href ? href.test(got ?? '') : got === null, `${role}, support ${contact} : ${text} (${got})`);
    }
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
