/**
 * Passage « premier visiteur sur téléphone » (docs/ux/audit/passage-visiteur-telephone-2026-12-26), 390 px, données fictives.
 *  VT-03 : formulaire, quiz et fin suivent le thème sombre ; la bulle garde les couleurs de l'auteur ;
 *  VT-04 : pas d'appel à l'action en icône seule dans l'en-tête ; il est sur l'écran de fin ; un Sandbox garde le sien ;
 *  VT-05 : quiz : le repère passe sous le libellé ;   VT-07 : la carte de pause est sous la vidéo ;
 *  VT-08 : formulaire : nos messages sous chaque champ ;   VT-09 : « Entrée » et autocomplétion.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/visiteur-surfaces.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const fs = require('node:fs');
const path = require('node:path');
const { THEME, themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const PLAYER = process.env.PLAYER_URL ?? 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const ID = '0b5c1f0e-0000-4000-8000-0000000000c3';
const sombre = THEME === 'dark';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** Espaces insécables et trait d'union insécable ramenés aux signes ordinaires. */
const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .replace(/‑/g, '-')
    .trim();

const image = (id, reste = {}) => ({
  id,
  kind: 'image',
  image: { url: 'assets/a.webp', width: 1100, height: 750 },
  title: `Étape ${id}`,
  hotspots: [
    {
      id: `h${id}`,
      x: 0.4,
      y: 0.4,
      w: 0.1,
      h: 0.06,
      title: 'Touchez ici',
      body: 'Pour continuer.',
      placement: 'auto',
      action: { type: 'next' },
    },
  ],
  ...reste,
});
const FORM = {
  id: 'f1',
  title: 'Recevez la suite',
  description: 'Laissez vos coordonnées pour continuer.',
  submitLabel: 'Continuer',
  consentText: 'J’accepte d’être recontacté.',
  skippable: true,
  fields: [
    { key: 'prenom', label: 'Prénom', type: 'text', required: true },
    { key: 'email', label: 'Email', type: 'email', required: true },
    { key: 'poste', label: 'Poste', type: 'text', required: false },
    { key: 'company', label: 'Entreprise', type: 'text', required: true },
  ],
};
const QUIZ = {
  threshold: 70,
  attempts: 3,
  feedback: 'each',
  shuffle: false,
  questions: [
    {
      id: 'q1',
      type: 'single',
      prompt: 'Comment créer une fiche ?',
      explanation: 'Le bouton est en haut de la liste.',
      answers: [
        { id: 'a', label: 'Avec le bouton « + Ajouter »', correct: true },
        { id: 'b', label: 'Avec le menu des paramètres', correct: false },
      ],
    },
  ],
};
const VIDEO = {
  id: 'v1',
  kind: 'video',
  title: 'Le formulaire en vidéo',
  video: {
    url: 'assets/v.webm',
    durationMs: 6000,
    autoplayMuted: true,
    cuts: [],
    pauses: [
      { id: 'p1', t: 800, title: 'Le formulaire', body: 'Trois champs suffisent pour créer la fiche.' },
    ],
    captions: [],
  },
};
const base = {
  schemaVersion: 1,
  demoId: ID,
  versionId: '0b5c1f0e-0000-4000-8000-0000000000c4',
  workspaceId: 'w',
  workspaceName: 'Acme',
  title: 'Créer une fiche',
  locale: 'fr',
  publishedAt: '2026-12-26T10:00:00Z',
  theme: {},
  variables: [],
  forms: [],
  cta: { label: 'Demander une démonstration', url: 'https://acme.example' },
  steps: [image('1'), image('2')],
};

/** Luminosité (0 à 255) du premier fond peint d'un élément. */
const fond = (loc) =>
  loc.evaluate((el) => {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    c.fillStyle = getComputedStyle(el).backgroundColor;
    c.fillRect(0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
    return Math.round((r + g + b) / 3);
  });

(async () => {
  const b = await chromium.launch();
  const errors = [];
  async function ouvre(m, viewport = { width: 390, height: 844 }) {
    const ctx = await themedContext(b, { viewport, locale: 'fr-FR', hasTouch: viewport.width < 768 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest: { ...base, ...m } }),
      }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.route('**/rest/v1/rpc/submit_lead', (r) => {
      p.lead = r.request().postData();
      return r.fulfill({ contentType: 'application/json', headers: cors, body: '"l1"' });
    });
    await p.route('**/assets/a.webp', (r) =>
      r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(__dirname, 'fixture.png')) }),
    );
    await p.route('**/assets/v.webm', (r) =>
      r.fulfill({
        contentType: 'video/webm',
        body: fs.readFileSync(path.join(__dirname, 'fixture-video.webm')),
      }),
    );
    await p.route('**/assets/p.html', (r) =>
      r.fulfill({
        contentType: 'text/html',
        headers: cors,
        body: '<!doctype html><html lang="fr"><title>A</title><body><h1>Accueil</h1></body></html>',
      }),
    );
    await p.goto(`${PLAYER}/#/d/${ID}`);
    return p;
  }
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/surfaces-${nom}${sfx}.png` });
  };
  const axe = async (p, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(
      r.violations.length === 0,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).slice(0, 3)}`).join(' ; ')})`,
    );
  };
  const theme = async (loc, quoi) => {
    const n = await fond(loc);
    ok(sombre ? n < 60 : n > 230, `${quoi} : ${sombre ? 'fond sombre' : 'fond clair'} (${n})`);
  };

  // ───────────────────────── VT-08, VT-09 et VT-03 : formulaire ─────────────────────────
  {
    const p = await ouvre({ forms: [FORM], steps: [image('1', { gateFormId: 'f1' }), image('2')] });
    const form = p.locator('.p-form');
    await form.waitFor();
    const champ = (n) => form.getByLabel(n, { exact: false });
    const faute = async (n) => {
      const el = champ(n);
      const id = await el.getAttribute('aria-describedby');
      return {
        invalide: await el.getAttribute('aria-invalid'),
        texte: id ? plat(await p.locator(`#${id}`).innerText()) : '',
      };
    };
    const attributs = await form
      .locator('input:not([type=checkbox])')
      .evaluateAll((l) => l.map((e) => `${e.name} ${e.autocomplete} ${e.enterKeyHint}`));
    ok(
      attributs.join(' | ') ===
        'prenom given-name next | email email next | poste organization-title next | company organization send',
      `VT-09 : autocomplétion et touche du clavier (${attributs.join(' | ')})`,
    );
    await form.getByRole('button', { name: 'Continuer' }).click();
    await form.locator('.p-error').first().waitFor();
    const vides = [await faute('Prénom'), await faute('E\u2011mail'), await faute('Entreprise')];
    ok(
      vides.map((v) => `${v.invalide} ${v.texte}`).join(' | ') ===
        'true Indiquez votre prénom. | true Indiquez votre e-mail professionnel. | true Indiquez votre entreprise.',
      `VT-08 : un message sous chaque champ vide (${vides.map((v) => v.texte).join(' | ')})`,
    );
    ok((await faute('Poste')).invalide === null, 'VT-08 : un champ facultatif vide n’est pas en faute');
    ok(
      plat(await form.locator('[role=alert]').innerText()) === '4 champs à compléter',
      'VT-08 : nombre annoncé (consentement compris)',
    );
    const actif = () => p.evaluate(() => document.activeElement.name);
    ok((await actif()) === 'prenom', 'VT-08 : le focus va au premier champ en faute');
    ok(
      (await champ('Prénom').evaluate((e) => e.labels[0].textContent)).trim() === 'Prénom *',
      'VT-08 : le message ne fait pas partie du nom du champ',
    );
    const place = await form.evaluate((f) => {
      const i = f.elements.namedItem('prenom').getBoundingClientRect();
      const m = document
        .getElementById(f.elements.namedItem('prenom').getAttribute('aria-describedby'))
        .getBoundingClientRect();
      return Math.round(m.top - i.bottom);
    });
    ok(place >= 4 && place <= 8, `VT-08 : le message est collé sous son champ (${place} px)`);
    await photo(p, 'formulaire-vide');
    await axe(p, 'formulaire en faute');
    await theme(form, 'VT-03 : formulaire');
    await champ('Prénom').fill('Camille');
    ok((await faute('Prénom')).invalide === null, 'VT-08 : le message s’efface dès que le champ est rempli');
    await champ('Prénom').press('Enter');
    ok((await actif()) === 'email', 'VT-09 : « Entrée » passe au champ suivant');
    await champ('E\u2011mail').fill('camille@');
    await champ('E\u2011mail').press('Enter');
    await champ('Poste').press('Enter');
    await champ('Entreprise').fill('Acme');
    await form.getByRole('checkbox').check();
    await champ('Entreprise').press('Enter');
    ok(
      (await faute('E\u2011mail')).texte === 'Cette adresse e-mail n’est pas valide.' &&
        (await actif()) === 'email',
      `VT-08 : adresse mal formée, focus sur elle (${(await faute('E\u2011mail')).texte})`,
    );
    ok(
      plat(await form.locator('[role=alert]').innerText()) === '1 champ à compléter',
      'VT-08 : « 1 champ », au singulier',
    );
    ok(!p.lead, 'VT-08 : rien n’est envoyé tant qu’il reste une faute');
    await photo(p, 'formulaire-adresse');
    await champ('E\u2011mail').fill('camille@acme.example');
    ok((await faute('E\u2011mail')).invalide === null, 'VT-08 : adresse corrigée, message effacé');
    await champ('Entreprise').press('Enter');
    await form.waitFor({ state: 'detached' });
    ok(/camille@acme\.example/.test(p.lead ?? ''), 'VT-09 : « Entrée » sur le dernier champ envoie');
    // Bulle de l'étape : couleurs de l'auteur
    ok(
      (await fond(p.locator('.p-sheet'))) > 230,
      'VT-03 : la bulle de l’étape garde les couleurs de l’auteur',
    );
    await p.context().close();
  }

  // ───────────────────────── VT-04, VT-05 et VT-03 : en-tête, quiz, fin ─────────────────────────
  {
    const p = await ouvre({});
    await p.locator('.p-sheet').waitFor();
    ok(
      !(await p.locator('.p-top-cta').isVisible()),
      'VT-04 : pas d’appel à l’action dans l’en-tête pendant les étapes',
    );
    const muets = await p
      .locator('.p-top button:not(.p-info-btn):visible')
      .evaluateAll((l) =>
        l.filter((x) => !x.innerText.trim()).map((x) => x.getAttribute('aria-label') ?? x.className),
      );
    ok(muets.length === 0, `VT-04 : aucun bouton d’en-tête sans texte, à part (i) (${muets.join(', ')})`);
    await p.keyboard.press('ArrowRight');
    await p.getByRole('button', { name: 'Terminer' }).click();
    const fin = p.locator('.p-end');
    await fin.waitFor();
    ok(
      await fin.getByRole('button', { name: 'Demander une démonstration' }).isVisible(),
      'VT-04 : l’appel est sur l’écran de fin',
    );
    await theme(fin, 'VT-03 : écran de fin');
    // VT-06 : l'espace fine des guillemets se voit (0,087 em dans la police du lecteur, soit 1 px)
    const fine = await fin.locator('.p-sub').evaluate((el) => {
      const n = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (n.nextNode() && !n.currentNode.data.includes('«\u202f'));
      const i = n.currentNode.data.indexOf('\u202f');
      const r = document.createRange();
      r.setStart(n.currentNode, i);
      r.setEnd(n.currentNode, i + 1);
      return r.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize);
    });
    ok(fine > 0.14 && fine < 0.3, `VT-06 : espace des guillemets visible (${fine.toFixed(3)} em)`);
    await photo(p, 'fin');
    await axe(p, 'écran de fin');
    await p.context().close();
  }
  {
    const p = await ouvre({
      kind: 'sandbox',
      sandbox: { start: 's1', autoLink: true, unlinked: 'toast', guide: false, keyPages: [] },
      steps: [
        {
          id: 's1',
          kind: 'html',
          title: 'Accueil',
          html: { url: 'assets/p.html', title: 'Accueil', viewport: { w: 1280, h: 720 }, ops: [], links: [] },
        },
      ],
    });
    const cta = p.locator('.p-top-cta');
    await cta.waitFor();
    const l = await cta
      .locator('.p-top-cta-label')
      .evaluate((e) => ({ w: e.clientWidth, h: e.clientHeight, x: getComputedStyle(e).textOverflow }));
    const titre = await p
      .locator('.p-top h1')
      .evaluate((e) => ({ w: e.clientWidth, coupe: e.scrollWidth > e.clientWidth + 1 }));
    ok(titre.w > 80 && !titre.coupe, `VT-04 : le titre reste lisible à côté (${JSON.stringify(titre)})`);
    ok(
      l.w > 60 && l.h < 24 && l.x === 'ellipsis',
      `VT-04 : un Sandbox, sans écran de fin, garde l’appel avec son texte sur une ligne (${JSON.stringify(l)})`,
    );
    await photo(p, 'sandbox');
    await p.context().close();
  }
  {
    const p = await ouvre({ steps: [image('1')], quiz: QUIZ });
    await p.locator('.p-sheet').waitFor();
    await p.locator('.p-controls').getByRole('button', { name: 'Étape suivante' }).click();
    const carte = p.locator('.p-quiz-card');
    await carte.waitFor();
    await theme(carte, 'VT-03 : quiz');
    await carte.getByText('Avec le menu des paramètres').click();
    await photo(p, 'quiz-choix');
    await axe(p, 'quiz, réponse choisie');
    await carte.getByRole('button', { name: 'Valider ma réponse' }).click();
    await carte.locator('.p-quiz-mark').first().waitFor();
    const places = await carte.locator('.p-quiz-option').evaluateAll((l) =>
      l.map((o) => {
        const t = o.querySelector('.p-quiz-option__label').getBoundingClientRect();
        const m = o.querySelector('.p-quiz-mark')?.getBoundingClientRect();
        return (
          m && {
            sous: m.top >= t.bottom - 1,
            gauche: Math.abs(m.left - t.left) <= 1,
            lignes: Math.round(t.height / 24),
          }
        );
      }),
    );
    ok(
      places.length === 2 && places.every((x) => x?.sous && x.gauche),
      `VT-05 : repère sous le libellé, aligné à gauche (${JSON.stringify(places)})`,
    );
    await photo(p, 'quiz-corrige');
    await axe(p, 'quiz corrigé');
    await carte.getByRole('button', { name: 'Voir mon résultat' }).click();
    await p.locator('.p-quiz-result').waitFor();
    await photo(p, 'quiz-resultat');
    await axe(p, 'résultat du quiz');
    await p.context().close();
  }

  // ───────────────────────── VT-07 : pause d'une vidéo ─────────────────────────
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    const p = await ouvre({ steps: [VIDEO, image('2')] }, viewport);
    const carte = p.locator('.p-video__bubble');
    await carte.waitFor({ timeout: 15000 });
    const boites = () =>
      p.evaluate(() => {
        const r = (s) => {
          const b = document.querySelector(s)?.getBoundingClientRect();
          return b && { haut: Math.round(b.top), bas: Math.round(b.bottom), h: Math.round(b.height) };
        };
        return {
          video: r('.p-video__stage video'),
          barre: r('.p-video__bar'),
          carte: r('.p-video__bubble'),
          nav: r('.p-controls'),
        };
      });
    if (viewport.width < 768) {
      await jusqua(async () => ((x) => x.carte.haut >= x.barre.bas)(await boites()));
      const x = await boites();
      ok(
        x.video.h > 120 &&
          x.carte.haut >= x.barre.bas &&
          x.barre.haut >= x.video.bas &&
          x.carte.bas <= x.nav.haut,
        `VT-07 : vidéo, barre puis carte, sans se chevaucher (${JSON.stringify(x)})`,
      );
      await photo(p, 'video-pause');
      await theme(p.locator('.p-video__bar'), 'VT-03 : barre de la vidéo');
      await axe(p, 'pause de la vidéo');
    } else {
      const x = await boites();
      ok(
        x.carte.haut > x.video.haut && x.carte.bas < x.video.bas,
        'VT-07 : à 1280 px, la carte reste sur la vidéo',
      );
    }
    await carte.getByRole('button', { name: 'Continuer' }).click();
    await carte.waitFor({ state: 'detached' });
    ok(
      await jusqua(() =>
        p.evaluate(() => document.querySelector('.p-video__stage video').currentTime > 0.9),
      ).then(() => p.evaluate(() => document.querySelector('.p-video__stage video').currentTime > 0.9)),
      `VT-07 : « Continuer » reprend la lecture (${viewport.width} px)`,
    );
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
