/**
 * Test e2e A8 (L20-01) : étape HTML dans l'éditeur (page en iframe sandbox, sélection à la souris
 * et au clavier, fil du sélecteur, barre d'actions, texte sur une étape puis sur toutes, masquage,
 * flou, lien vers une étape, annulation, élément introuvable, graphique non modifiable).
 * Données fictives (faux Supabase). Usage : SHOTS_DIR=… [THEME=dark] node e2e/html-editor.e2e.cjs
 */
const { chromium } = require('playwright');
const { jusqua } = require('./_calme.cjs');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const S = [
  '0b5c1f0e-0000-4000-8000-0000000000e1',
  '0b5c1f0e-0000-4000-8000-0000000000e2',
  '0b5c1f0e-0000-4000-8000-0000000000e3',
];
const page = (h1) => `<!doctype html><html><head><meta charset="utf-8"><title>${h1}</title><style>
  body{margin:0;font:16px system-ui,sans-serif;color:#1c1917;background:#fafaf9}
  nav{display:flex;gap:18px;padding:14px 24px;background:#fff;border-bottom:1px solid #e7e5e4}
  main{padding:24px}.kpi{display:inline-block;margin:0 16px 16px 0;padding:16px 20px;border-radius:12px;background:#fff;border:1px solid #e7e5e4}
  .value{display:block;font-size:28px}</style></head><body>
  <nav id="menu"><b>Acme Analytics</b><a href="https://app.acme.example/">Accueil</a><a href="https://app.acme.example/rapports">Rapports</a><a href="https://app.acme.example/facturation">Facturation</a></nav>
  <main><h1>${h1}</h1>
  <div class="kpi"><span>Rapports publiés</span><b class="value">312</b></div><div class="kpi"><span>Vues cette semaine</span><b class="value">86</b></div>
  <dl><dt>Responsable</dt><dd class="resp">Camille Fictive</dd></dl>
  <img data-fd-canvas alt="Graphique" width="300" height="120" src="data:image/webp;base64,UklGRhYAAABXRUJQVlA4TAoAAAAvAAAAAAfQ//73v/+BiOh/AAA=">
  </main></body></html>`;

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    // Script de thème du harnais (addInitScript) injecté aussi dans la page sandbox : sans objet
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
    if (process.env.DEBUG) console.log('# stack', e.stack);
  });
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const ws = state.tables.workspaces[0].id;
  state.htmlPages = {};
  const titles = ['Tableau de bord', 'Rapports', 'Équipe'];
  S.forEach((id, i) => {
    const path = `${ws}/${DEMO}/${id}.html`;
    state.htmlPages[path] = page(titles[i]);
    state.tables.steps.unshift({
      ...base,
      id,
      position: -3 + i,
      kind: 'html',
      title: titles[i],
      image_path: null,
      html_path: path,
      html_ops:
        i === 0
          ? [{ id: 'nf1', sel: 'a.export-disparu', op: 'hide', before: 'Exporter', scope: 'step' }]
          : [],
      html_meta: { title: titles[i], url: `https://app.acme.example/${i}`, viewport: { w: 1280, h: 720 } },
    });
  });
  state.tables.steps.sort((a, b) => a.position - b.position);
  await install(p, state);
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  const frame = p.frameLocator('.html-stage iframe');
  await frame.locator('h1').waitFor();
  await p.waitForTimeout(500);
  const ops = (i = 0) => state.tables.steps.find((s) => s.id === S[i]).html_ops;

  ok(
    (await p.locator('.html-stage iframe').getAttribute('sandbox')) === 'allow-scripts',
    'iframe sandbox="allow-scripts"',
  );
  ok(
    (await p
      .locator(
        '.ed-rail [data-tool="hotspots"][aria-disabled="true"], .ed-rail [data-tool="zoom"][aria-disabled="true"]',
      )
      .count()) === 2,
    'L48-E : points et zoom désactivés dans le rail',
  );
  // r087 (b) : le Flou est actif sur une étape HTML (mode éléments)
  ok(
    (await p.locator('.ed-rail [data-tool="blur"]').getAttribute('aria-disabled')) !== 'true',
    'r087 (b) : Flou actif sur une étape HTML',
  );
  ok(
    (await p.getByText(/^Élément introuvable\s:\slien\s«\sExporter\s»$/).count()) === 1,
    'r109 B1 : élément introuvable signalé en mots (« Élément introuvable : lien « Exporter » »)',
  );
  ok(
    (await p.getByRole('button', { name: /^Supprimer la modification de lien\s«\sExporter\s»$/ }).count()) ===
      1,
    'élément introuvable : bouton « Supprimer » nommé',
  );

  // Sélection à la souris
  await frame.locator('div.kpi').first().locator('b.value').click();
  const bar = p.getByRole('toolbar', { name: 'Actions sur l’élément sélectionné' });
  await bar.waitFor();
  // r109 B1 : niveaux nommés pour un humain, le sélecteur en info-bulle du dernier niveau et de la pastille
  const trailGroup = p.getByRole('group', { name: 'Fil d’éléments' });
  const crumbs = (await trailGroup.innerText()).replace(/\s+/g, ' ');
  ok(
    /Page capturée/.test(crumbs) && /Page › Zone principale › Bloc › Texte « 312 »/.test(crumbs),
    `r109 B1 : fil d’éléments en mots (${crumbs})`,
  );
  ok(
    (await trailGroup.getByRole('button').last().getAttribute('title')) === 'b.value' &&
      (await p.locator('.eltb-tag').getAttribute('title')) === 'b.value' &&
      (await p.locator('.eltb-tag').innerText()).replace(/\s+/g, ' ') === 'Texte « 312 »',
    'r109 B1 : pastille « Texte « 312 » », sélecteur en info-bulle',
  );
  ok(
    (await p.getByText(/^Élément · Texte\s«\s312\s»$/).count()) === 1,
    'panneau « Élément · Texte « 312 » »',
  );
  ok(
    (await p
      .locator('.html-crumbs, .eltb-tag, .sec-title, .mods')
      .evaluateAll((els) => els.some((e) => /\bb\.value\b|div\.kpi|a\.export/.test(e.innerText)))) === false,
    'r109 B1 : aucun sélecteur visible hors info-bulle',
  );
  ok(
    (await p
      .locator('.sec')
      .filter({ has: p.locator('#html-text') })
      .getByRole('button', { name: 'Insérer une variable' })
      .count()) === 1 && (await p.getByText('{{company}}').count()) === 0,
    'r109 B1 (Z2-04) : « + Variable » sur le champ Texte, plus d’aide {{company}}',
  );
  // Recette du lot B : le champ Texte n'est jamais écrasé (160 px au moins), libellé au-dessus, pleine largeur,
  // « + Variable » en haut à droite ; le fil est dans la police du texte, le dernier niveau en gras
  const field = await p
    .locator('.sec')
    .filter({ has: p.locator('#html-text') })
    .evaluate((sec) => {
      const box = sec.querySelector('.var-rte').getBoundingClientRect();
      const area = sec.querySelector('#html-text').getBoundingClientRect();
      const label = sec.querySelector('.var-field > .label').getBoundingClientRect();
      const add = sec.querySelector('.var-rte__add').getBoundingClientRect();
      const inner = sec.getBoundingClientRect();
      const pad =
        parseFloat(getComputedStyle(sec).paddingLeft) + parseFloat(getComputedStyle(sec).paddingRight);
      return {
        w: Math.round(box.width),
        area: Math.round(area.width),
        full: box.width >= inner.width - pad - 2,
        labelAbove: label.bottom <= box.top + 1,
        addTopRight: add.right >= box.right - 12 && add.top <= box.top + 12,
      };
    });
  ok(
    field.w >= 160 && field.area >= 100 && field.full && field.labelAbove && field.addTopRight,
    `recette lot B : champ Texte de 160 px au moins, libellé au-dessus, pleine largeur, « + Variable » en haut à droite (${JSON.stringify(field)})`,
  );
  const trailFont = await trailGroup.evaluate((g) => ({
    font: getComputedStyle(g).fontFamily,
    sans: getComputedStyle(document.documentElement).getPropertyValue('--fd-font-sans').trim(),
    last: getComputedStyle(g.querySelector('[aria-current="true"] b')).fontWeight,
  }));
  ok(
    trailFont.font.split(',')[0].replace(/["']/g, '') === trailFont.sans.split(',')[0].replace(/["']/g, '') &&
      Number(trailFont.last) >= 600,
    `recette lot B : fil dans la police du texte, dernier niveau en gras (${JSON.stringify(trailFont)})`,
  );
  // La barre ne couvre pas l'élément
  const elBox = await frame.locator('div.kpi').first().locator('b.value').boundingBox();
  const barBox = await bar.boundingBox();
  ok(
    barBox && elBox && (barBox.y >= elBox.y + elBox.height - 1 || barBox.y + barBox.height <= elBox.y + 1),
    'barre d’actions sous ou au-dessus de l’élément, sans le couvrir',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/l20-01-editeur-html${sfx}.png` });

  // Texte : cette étape
  await p.getByLabel('Texte', { exact: true }).fill('1 248');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1300);
  ok(
    ops(0).some((o) => o.op === 'text' && o.value === '1 248' && o.before === '312' && o.scope === 'step'),
    'texte modifié sur l’étape',
  );
  ok((await frame.locator('div.kpi').first().locator('b.value').innerText()) === '1 248', 'page mise à jour');
  ok((await p.getByText('« 312 » → « 1 248 »').count()) === 1, 'modification listée « avant → après »');

  // Toutes les étapes
  await p.getByRole('radio', { name: 'Toutes les étapes (3)' }).click();
  await p.getByLabel('Texte', { exact: true }).fill('2 000');
  await p.keyboard.press('Enter');
  // Enregistré étape par étape : les trois sont attendues
  const groupe = () => ops(0).find((o) => o.op === 'text')?.group;
  await jusqua(() => !!groupe() && [1, 2].every((n) => ops(n).some((o) => o.group === groupe())));
  await p.calme();
  const g = groupe();
  ok(
    !!g && ops(1).some((o) => o.group === g && o.value === '2 000') && ops(2).some((o) => o.group === g),
    'texte appliqué sur toutes les étapes (même groupe)',
  );
  await p.getByRole('button', { name: /^Annuler la modification du texte de texte\s«\s312\s»$/ }).click();
  // Écrite étape par étape, elle aussi : la dernière est attendue, la première ne suffit pas
  const sansTexte = () => ![0, 1, 2].some((i) => ops(i).some((o) => o.op === 'text'));
  ok(await jusqua(sansTexte), 'une seule annulation retire le groupe partout');
  await p.calme();

  // Annulée pendant que le groupe s'écrit encore (première étape retenue) : rien ne reste, sur aucune étape
  {
    const ecrites = [];
    let laisse;
    const porte = new Promise((r) => (laisse = r));
    const retenue = async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      ecrites.push(JSON.stringify(route.request().postDataJSON()));
      if (ecrites.length === 1) await porte;
      return route.fallback();
    };
    await p.route(/\/rest\/v1\/steps\?/, retenue);
    await p.getByLabel('Texte', { exact: true }).fill('3 000');
    await p.keyboard.press('Enter');
    ok(await jusqua(() => ecrites.length === 1), 'groupe : première écriture retenue');
    await p.getByRole('button', { name: /^Annuler la modification du texte de texte\s«\s312\s»$/ }).click();
    ok(
      (await p.getByRole('button', { name: /^Annuler la modification du texte/ }).count()) === 0,
      'annulée pendant l’écriture : retirée de la liste',
    );
    laisse();
    // Trois écritures du groupe, puis trois de l'annulation, dans cet ordre
    await jusqua(() => ecrites.length === 6);
    await p.calme();
    ok(
      ecrites.length === 6 &&
        ecrites.slice(0, 3).every((e) => e.includes('3 000')) &&
        !ecrites.slice(3).some((e) => e.includes('3 000')) &&
        sansTexte(),
      `annulée pendant l’écriture : rien ne reste, sur aucune étape (${ecrites.length} écritures)`,
    );
    await p.unroute(/\/rest\/v1\/steps\?/, retenue);
  }
  await p.getByRole('radio', { name: 'Cette étape' }).click();

  // Masquer au clavier (Suppr) puis flou et lien
  await frame.locator('#menu a').nth(2).click();
  await bar.waitFor();
  await frame.locator('body').press('Delete');
  await p.waitForTimeout(1300);
  ok(
    ops(0).some((o) => o.op === 'hide' && /Facturation/.test(o.before ?? '')),
    'Suppr : élément masqué',
  );
  ok(
    (await frame.locator('#menu a').nth(2).getAttribute('data-fd-hidden')) === '',
    'masqué : barré et estompé dans l’éditeur',
  );
  await frame.locator('dd.resp').click();
  await bar.getByRole('button', { name: 'Flouter' }).click();
  await p.waitForTimeout(1300);
  ok(
    ops(0).some((o) => o.op === 'blur'),
    'élément flouté',
  );
  ok((await frame.locator('dd.resp').innerText()) === 'Xxxxxxx Xxxxxxx', 'flou : texte remplacé');
  await frame.locator('#menu a').nth(1).click();
  await bar.getByRole('button', { name: 'Lier à une étape' }).click();
  await p.getByRole('menuitemradio', { name: /Lier à l’étape 2/ }).click();
  await p.waitForTimeout(1300);
  ok(
    ops(0).some((o) => o.op === 'link' && o.value === S[1]),
    'lien vers l’étape 2',
  );

  // Clavier : Tab (élément suivant), Échap (parent)
  // Coin gauche du titre : la barre d'actions de l'élément précédent peut en recouvrir le centre
  await frame.locator('h1').click({ position: { x: 6, y: 6 } });
  await p
    .waitForFunction(() => /^Titre/.test(document.querySelector('.eltb-tag')?.textContent ?? ''), null, {
      timeout: 5000,
    })
    .catch(() => {});
  const h1Text = (await frame.locator('h1').innerText()).replace(/\s+/g, ' ').trim();
  const h1Pill = (await p.locator('.eltb-tag').innerText()).replace(/\s+/g, ' ');
  ok(
    h1Pill === `Titre « ${h1Text.length > 24 ? `${h1Text.slice(0, 23).trimEnd()}…` : h1Text} »`,
    `r109 B1 : titre nommé avec son texte, espaces gardés (${h1Pill})`,
  );
  await frame.locator('body').press('Escape');
  await p.waitForTimeout(200);
  ok((await p.getByText('Élément · Zone principale').count()) === 1, 'Échap : élément parent');
  await frame.locator('body').press('Tab');
  await p.waitForTimeout(200);
  ok((await p.getByText(/^Élément · /).innerText()) !== 'Élément · Zone principale', 'Tab : élément suivant');
  // Fil : retour au parent par bouton (depuis la sélection courante)
  const trail = p.getByRole('group', { name: 'Fil d’éléments' });
  const parentBtn = trail.getByRole('button').nth(-2);
  const parentLabel = ((await parentBtn.getAttribute('aria-label')) ?? '').replace('Sélectionner ', '');
  await parentBtn.click();
  await p.waitForTimeout(300);
  ok(
    (await p.getByText(`Élément · ${parentLabel}`).count()) === 1,
    `fil du sélecteur : parent sélectionné (${parentLabel})`,
  );

  // Graphique en canvas : texte non modifiable
  await frame.locator('h1').click();
  await p.waitForTimeout(200);
  await frame.locator('img[data-fd-canvas]').click();
  await p.getByText(/^Élément · Image/).waitFor();
  // Graphique capturé en image : il se remplace (L28-05), il ne se réécrit pas
  ok(
    (await bar.getByRole('button', { name: 'Modifier le texte', exact: true }).count()) === 0 &&
      (await bar.getByRole('button', { name: 'Remplacer l’image', exact: true }).count()) === 1 &&
      (await p.getByRole('group', { name: 'Image' }).count()) === 1,
    'graphique (image) : « Remplacer l’image » dans la barre et section « Image »',
  );
  // Introuvable : suppression
  await p.getByRole('button', { name: /^Supprimer la modification de lien\s«\sExporter\s»$/ }).click();
  await p.waitForTimeout(1300);
  ok(!ops(0).some((o) => o.id === 'nf1'), 'modification introuvable supprimée');
  // L20-01 : capture avec de vraies modifications (texte avant → après, élément masqué, flou, lien)
  await frame.locator('div.kpi').first().locator('b.value').click();
  await p.getByLabel('Texte', { exact: true }).fill('1 248');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(1300);
  ok(
    (await p.getByRole('button', { name: /Annuler la modification du texte/ }).count()) >= 1,
    'modification de texte annulable (bouton nommé)',
  );
  // Capture seulement : le titre du bloc a pu changer, la capture est alors sautée
  if (
    SHOTS &&
    (await p
      .locator('.panel')
      .getByText(/Modifications de l’étape/)
      .count())
  ) {
    await p
      .locator('.panel')
      .getByText(/Modifications de l’étape/)
      .evaluate((el) => {
        let q = el.parentElement;
        while (q && q.scrollHeight <= q.clientHeight) q = q.parentElement;
        if (q) q.scrollTop += el.getBoundingClientRect().top - q.getBoundingClientRect().top - 120;
      });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${SHOTS}/l20-01-modifications${sfx}.png` });
  }
  // EXT-02 §3.3 : dans l'aperçu, une page sans zone cliquable le dit et propose d'en ajouter une
  await p.locator('.rail-list .step').nth(2).hover();
  await p.getByRole('button', { name: 'Lire depuis l’étape 3' }).click();
  const pv = p.frameLocator('iframe.preview-frame');
  const nozone = pv.locator('.p-html-nozone');
  await nozone.waitFor({ timeout: 15000 });
  ok(
    (await nozone.locator('b').innerText()) === 'Aucune zone cliquable sur cette étape' &&
      (await nozone.getAttribute('role')) === 'status' &&
      // Démo guidée : la page se lit comme une capture, sans la rangée du Sandbox (bascule des zones)
      (await pv.locator('.p-html-bar, .p-html-zones').count()) === 0,
    'aperçu : encart « Aucune zone cliquable sur cette étape », sans la rangée du Sandbox',
  );
  ok(
    (await nozone.getByRole('button').allInnerTexts()).map((x) => x.trim()).join(' | ') ===
      'Ajouter une zone | Continuer sans zone',
    'aperçu : « Ajouter une zone » et « Continuer sans zone »',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/ext02-aucune-zone${sfx}.png` });
  await nozone.getByRole('button', { name: 'Continuer sans zone' }).click();
  ok((await nozone.count()) === 0, 'aperçu : « Continuer sans zone » referme l’encart');
  // « Ajouter une zone » : l'aperçu se ferme sur l'étape, prête à recevoir un lien
  await p.locator('dialog.preview-dialog').getByRole('button', { name: 'Fermer' }).click();
  await p.locator('.rail-list .step').nth(2).hover();
  await p.getByRole('button', { name: 'Lire depuis l’étape 3' }).click();
  await pv.locator('.p-html-nozone').getByRole('button', { name: 'Ajouter une zone' }).click();
  await p.locator('dialog.preview-dialog').waitFor({ state: 'hidden' });
  ok(
    (await p.locator('.rail-list .step[aria-current="step"]').innerText()).includes('Équipe') &&
      (await p.getByText('Sélectionnez un élément de la page, puis « Lier à une étape ».').count()) === 1,
    'aperçu : « Ajouter une zone » ferme l’aperçu sur l’étape, avec l’indication',
  );
  // Gêne lot B : la dernière étape d'une démo guidée est la fin, pas une impasse (pas d'encart)
  state.tables.steps = state.tables.steps.filter((s) => s.demo_id !== DEMO || s.kind === 'html');
  await p.reload();
  await p.locator('.rail-list .step').nth(2).hover();
  await p.getByRole('button', { name: 'Lire depuis l’étape 3' }).click();
  await pv.locator('.p-html-page, iframe').first().waitFor({ timeout: 15000 });
  await p.waitForTimeout(1500);
  ok(
    (await p.locator('.rail-list .step').count()) === 3 && (await pv.locator('.p-html-nozone').count()) === 0,
    'aperçu : pas d’encart « Aucune zone cliquable » sur la dernière étape d’une démo guidée',
  );
  ok(errors.length === 0, `aucune erreur (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
