/** Test e2e de l'éditeur (faux Supabase). Usage : app web lancée sur :5173 avec VITE_SUPABASE_ANON_KEY défini. */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { pick, picked } = require('./_select.cjs');
const { openFolds, openHsFolds } = require('./editor-rail.cjs');
const BASE = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  // L48-E : outils du rail (bouton bascule : n'ouvrir que s'il n’est pas déjà ouvert)
  const tool = async (name) => {
    const btn = page.locator(`.ed-rail button[aria-label="${name}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
  };
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const state = await install(page);
  const ok = (cond, label) => {
    console.log(`${cond ? 'ok' : 'NOT OK'} - ${label}`);
    if (!cond) process.exitCode = 1;
  };

  await page.goto(`${BASE}/#/demos/0b5c1f0e-0000-4000-8000-000000000001/edit`);
  await page.waitForSelector('.canvas-frame img');
  ok((await page.locator('.rail-li').count()) === 3, 'liste des 3 étapes');
  ok((await page.locator('.canvas-hotspot').count()) === 1, 'hotspot affiché sur l’étape 1');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor.png` });

  // Sélection du hotspot → panneau
  await page.locator('.canvas-hotspot').first().click();
  await page.waitForSelector('#hs-title');
  await page.fill('#hs-title', 'Créez votre opportunité');
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) =>
        c.method === 'PATCH' && c.path.endsWith('/hotspots') && c.body?.title === 'Créez votre opportunité',
    ),
    'modification du hotspot enregistrée',
  );
  // Panneau « Hotspot et bulle » (maquette EDT-01) : type de guidage et position en grille
  await page.getByRole('radio', { name: 'Zone' }).click();
  // Recette INSPECTOR-01 v1.1 du 01/12 : Position en 5 icônes, dans la Bulle du panneau Étape
  await openHsFolds(page);
  await page.locator('[data-tool-panel="step"]').getByRole('radio', { name: 'Au-dessus' }).click();
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) => c.method === 'PATCH' && c.path.endsWith('/hotspots') && c.body?.style === 'spotlight',
    ),
    'type de guidage « Zone » enregistré (style spotlight)',
  );
  ok(
    state.calls.some(
      (c) => c.method === 'PATCH' && c.path.endsWith('/hotspots') && c.body?.placement === 'top',
    ),
    'position « Au-dessus » enregistrée',
  );
  ok(
    (await page
      .locator('[data-tool-panel="step"]')
      .getByRole('radiogroup', { name: 'Position' })
      .getByRole('radio')
      .count()) === 5,
    'Position en 5 icônes : Automatique, Au-dessus, En dessous, À gauche, À droite (planche v1.1)',
  );
  // Retour au hotspot sélectionné (Guidage)
  await page.locator('.canvas-hotspot').first().click();
  await page.getByRole('radio', { name: 'Hotspot' }).click();

  // Déplacement du hotspot
  const box = await page.locator('.canvas-hotspot').first().boundingBox();
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 110, box.y - 60, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) => c.method === 'PATCH' && c.path.endsWith('/hotspots') && typeof c.body?.x === 'number',
    ),
    'déplacement du hotspot enregistré',
  );

  // Clavier (ED1) : focus, flèche droite ×5 avec Maj, Suppr
  await tool('Étape');
  const hs = page.locator('.canvas-hotspot').first();
  await hs.focus();
  await page.keyboard.press('Enter');
  const before = Number((await hs.getAttribute('style')).match(/left: ([\d.]+)%/)[1]);
  await page.keyboard.press('Shift+ArrowRight');
  const after = Number((await hs.getAttribute('style')).match(/left: ([\d.]+)%/)[1]);
  ok(Math.abs(after - before - 5) < 0.6, 'hotspot déplacé au clavier (Maj+→ = 5 %)');
  ok(
    // Annonce du canevas (la page a d'autres régions polies, dont celle du zoom)
    (await page.textContent('.canvas-frame .sr-only[aria-live="polite"]')).includes('%'),
    'annonce aria-live du déplacement',
  );

  // L48-E : ajout d'un hotspot depuis l'outil « Hotspots » du rail
  await page.keyboard.press('Escape');
  await tool('Hotspots');
  await page.getByRole('button', { name: 'Ajouter un hotspot' }).click();
  const frame = await page.locator('.stage .canvas-frame').boundingBox();
  await page.mouse.click(frame.x + frame.width * 0.8, frame.y + frame.height * 0.2);
  await page.waitForTimeout(300);
  ok((await page.locator('.stage .canvas-hotspot').count()) === 2, 'nouveau hotspot ajouté');

  // r087 : flou dans son panneau d'outil, tracé au canevas, enregistré tout de suite
  await tool('Masquer des zones');
  await page.locator('[data-tool-panel="blur"]').waitFor();
  const bf = await page.locator('.stage .canvas-frame').boundingBox();
  await page.mouse.move(bf.x + 50, bf.y + 50);
  await page.mouse.down();
  await page.mouse.move(bf.x + 250, bf.y + 100, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  // Échap sort du tracé, puis ferme le panneau
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  ok(
    state.calls.some(
      (c) =>
        c.method === 'PATCH' &&
        c.path.endsWith('/steps') &&
        Array.isArray(c.body?.blurs) &&
        c.body.blurs.length === 1,
    ),
    'zone floutée ajoutée',
  );

  // Réordonnancement
  // P1-1 : « Monter » est dans le menu « … » de l'étape
  await page.locator('.rail-li').nth(2).hover();
  await page.locator('.rail-li').nth(2).getByRole('button', { name: 'Actions de l’étape 3' }).click();
  await page.getByRole('menuitem', { name: 'Monter' }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('.rail-list .step .meta b')[1]?.textContent === 'Merci !',
  );
  ok(
    (await page.locator('.rail-list .step .meta b').nth(1).textContent()) === 'Merci !',
    'étape déplacée vers le haut',
  );

  // Onglets thème, formulaire, variables
  await tool('Design');
  await page.getByRole('radio', { name: 'Arrondis' }).click();
  // Recette du lot 6 : « Fond » est une section repliée de Design
  await page.locator('[data-tool-panel="design"] .insp-fold', { hasText: 'Fond' }).click();
  // EDT-10 : fond dégradé (nouvelle option du thème) et alerte de contraste
  await page.getByLabel('Fond dégradé').check();
  await page.locator('#th-primary-hex').fill('#9AD1C8');
  await page.locator('#th-primary-hex').blur();
  await page.waitForTimeout(300);
  ok((await page.locator('.th-warn').count()) === 1, 'alerte de contraste sur une couleur principale claire');
  await page.locator('.th-warn button').click();
  await page.waitForTimeout(300);
  ok((await page.locator('.th-warn').count()) === 0, 'couleur proposée appliquée (contraste ≥ 4,5:1)');
  await tool('Réglages de la démo');
  await openFolds(page);
  await page.getByRole('button', { name: 'Créer le formulaire' }).click();
  await page.waitForSelector('#f-title');
  ok(state.tables.forms.length === 1, 'formulaire de lead créé');
  await page.getByLabel('Formulaire obligatoire').uncheck();
  await page.waitForTimeout(900);
  ok(
    state.calls.some((c) => c.method === 'PATCH' && c.path.endsWith('/forms') && c.body?.skippable === true),
    'EDT-08 : « Formulaire obligatoire » désactivé = formulaire passable',
  );
  // EDT-08 : panneau du formulaire dans l'onglet Étape, aperçu en carte sur le canevas
  ok(
    (await page.locator('.canvas-form-preview .cfp-card').count()) === 1,
    'EDT-08 : aperçu du formulaire sur le canevas',
  );
  ok(
    (await page.locator('.rail-list .step--form[aria-current="step"]').count()) === 1,
    'EDT-08 : formulaire sélectionné dans le rail',
  );
  // Retour client du 23/11 : la carte du formulaire a le même menu ⋯ que les étapes
  await page.locator('.rail-li--form').hover();
  await page.getByRole('button', { name: 'Actions du formulaire' }).click();
  ok(
    (await page.getByRole('menuitem').allInnerTexts()).map((x) => x.trim()).join(' | ') ===
      'Modifier | Monter | Descendre | Supprimer',
    'formulaire : menu ⋯ (Modifier, Monter, Descendre, Supprimer)',
  );
  await page.getByRole('menuitem', { name: 'Descendre' }).click();
  // Attente sur l'état réel : la valeur choisie de « Avant l'étape » (10 s au plus)
  for (const end = Date.now() + 10000; Date.now() < end && (await picked(page.locator('#f-gate'))) !== '2';)
    await new Promise((r) => setTimeout(r, 100));
  ok(
    (await picked(page.locator('#f-gate'))) === '2',
    'EDT-08 : déplacer le formulaire dans le rail change l’étape déclencheuse',
  );
  // « Supprimer ce formulaire ? » : le corps dit ce qui est retiré ; « Annuler » ne supprime rien
  await page.locator('.rail-li--form').hover();
  await page.getByRole('button', { name: 'Actions du formulaire' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  const delForm = page.getByRole('dialog', { name: 'Supprimer ce formulaire ?' });
  await delForm.waitFor();
  ok(
    /Le formulaire et (son champ|ses \d+\schamps) sont retirés de la démo\. Les réponses déjà reçues restent dans Leads\. Vous pourrez annuler avec Ctrl Z\./.test(
      await delForm.innerText(),
    ) &&
      (await delForm.getByRole('button', { name: 'Supprimer le formulaire' }).count()) === 1 &&
      (await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Annuler',
    'formulaire : la fenêtre dit ce qui est retiré, « Supprimer le formulaire », focus sur « Annuler »',
  );
  await delForm.getByRole('button', { name: 'Annuler' }).click();
  ok(state.tables.forms.length === 1, 'formulaire : « Annuler » ne supprime rien');
  // Suppression, puis « Annuler » dans la notification : le formulaire revient à sa place
  await page.locator('.rail-li--form').hover();
  await page.getByRole('button', { name: 'Actions du formulaire' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  await delForm.getByRole('button', { name: 'Supprimer le formulaire' }).click();
  await page.locator('.rail-li--form').waitFor({ state: 'detached' });
  // L'étape en est détachée par la clé étrangère
  ok(
    state.tables.forms.length === 0 &&
      state.tables.steps[1].gate_form_id === null &&
      (await page.locator('.canvas-form-preview').count()) === 0,
    'formulaire supprimé : plus de carte dans la liste ni d’aperçu sur le canevas',
  );
  await page.locator('.toasts .toast').getByRole('button', { name: 'Annuler' }).click();
  await page.locator('.rail-li--form').waitFor();
  // L'étape est rebranchée par la file d'enregistrement de l'éditeur
  await jusqua(() => !!state.tables.steps[1].gate_form_id);
  ok(
    state.tables.forms.length === 1 && state.tables.steps[1].gate_form_id === state.tables.forms[0].id,
    'formulaire : « Annuler » le rétablit avant la même étape',
  );
  await page.locator('.rail-li--form .step--form').click();
  await page.locator('#f-gate').waitFor();
  await tool('Réglages de la démo');
  await openFolds(page);
  // L46 : les variables de l'espace sont listées par leur pastille (nom), jamais par leur clé
  ok(
    (await page.locator('.var-row .var-chip').count()) > 0 &&
      (await page.locator('text={{company}}').count()) === 0,
    'variables du workspace listées, par leur nom',
  );
  await tool('Étape');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-after.png` });
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) => c.method === 'PATCH' && c.path.endsWith('/demos') && c.body?.settings?.theme?.radius === 10,
    ),
    'thème enregistré dans la démo',
  );
  ok(
    state.calls.some(
      (x) =>
        x.method === 'PATCH' &&
        x.path.endsWith('/demos') &&
        x.body?.settings?.theme?.backgroundGradient === true,
    ),
    'EDT-10 : fond dégradé enregistré',
  );
  // F1 : mode de lecture Spotlight (Réglages, section Lecture depuis la recette du lot 6)
  await tool('Réglages de la démo');
  await page.locator('[data-tool-panel="settings"] .insp-fold', { hasText: 'Lecture' }).click();
  await page.getByRole('button', { name: /Spotlight/ }).click();
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) => c.method === 'PATCH' && c.path.endsWith('/demos') && c.body?.settings?.mode === 'spotlight',
    ),
    'F1 : mode Spotlight enregistré pour la démo',
  );
  await tool('Étape');
  await page.locator('.rail-list .step').first().click();
  ok((await page.locator('.canvas-spotlight').count()) >= 1, 'F1 : canevas en mode Spotlight (WYSIWYG)');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/f1-editor-spotlight.png` });

  // F1 : checklist (onglet Réglages)
  await tool('Réglages de la démo');
  await openFolds(page);
  await page.getByLabel('Afficher la checklist dans le player').check();
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) =>
        c.method === 'PATCH' && c.path.endsWith('/demos') && c.body?.settings?.checklist?.enabled === true,
    ),
    'F1 : checklist activée',
  );

  // Barre de progression du lecteur : interrupteur actif (plus de « Bientôt »), aide selon l'état
  {
    const sw = page.getByLabel('Barre de progression');
    ok(
      (await sw.isEnabled()) &&
        (await sw.isChecked()) &&
        (await page.getByText('La barre de progression est affichée dans le lecteur.').count()) === 1,
      'barre de progression : interrupteur actif, coché par défaut, sans « Bientôt »',
    );
    await sw.uncheck();
    await page.getByText(/Le lecteur n’affiche que le compteur d’étapes \(«\s2\s\/\s8\s»\)\./).waitFor();
    await page.waitForFunction(() => true);
    const saved = async () =>
      state.calls.some(
        (c) =>
          c.method === 'PATCH' && c.path.endsWith('/demos') && c.body?.settings?.theme?.progress === false,
      );
    for (let i = 0; i < 40 && !(await saved()); i++) await page.waitForTimeout(100);
    ok(await saved(), 'barre de progression décochée : réglage enregistré dans le thème de la démo');
    await sw.check();
  }

  // Écran de fin (dernière étape de texte) : bouton secondaire « Recommencer », masquable et renommable.
  // Page neuve : dans celle du test, l'écran de fin n'est plus la dernière étape (réordonné plus haut).
  {
    const pe = await b.newPage({ viewport: { width: 1440, height: 900 } });
    pe.on('pageerror', (e) => errors.push(e.message));
    const st = await install(pe);
    await pe.goto(page.url());
    await pe.locator('.rail-list .step').last().waitFor();
    await pe.locator('.rail-list .step').last().click();
    await pe.locator(`.ed-rail button[aria-label="Bouton d’action"]`).click();
    const sec = pe.locator('.sec', { hasText: 'Bouton secondaire' });
    await sec.waitFor();
    const on = sec.locator('#st-sec-on');
    const label = sec.locator('#st-sec');
    ok(
      (await on.isChecked()) &&
        (await sec.locator('.soon-text').count()) === 0 &&
        (await label.getAttribute('aria-placeholder')) === 'Recommencer',
      'écran de fin : bouton secondaire actif, « Recommencer » en exemple, sans « Bientôt »',
    );
    await label.fill('Revoir la démo');
    const patched = (test) =>
      st.calls.some((c) => c.method === 'PATCH' && c.path.endsWith('/steps') && test(c.body?.options ?? {}));
    for (let i = 0; i < 40 && !patched((o) => o.restartLabel === 'Revoir la démo'); i++)
      await pe.waitForTimeout(100);
    ok(
      patched((o) => o.restartLabel === 'Revoir la démo'),
      'écran de fin : libellé du bouton secondaire enregistré',
    );
    await on.uncheck();
    for (let i = 0; i < 40 && !patched((o) => o.restartShow === false); i++) await pe.waitForTimeout(100);
    ok(
      patched((o) => o.restartShow === false) && (await sec.locator('#st-sec').count()) === 0,
      'écran de fin : bouton secondaire masqué, son libellé n’est plus demandé',
    );
    // Le bouton principal de cette étape est absent : l'avertissement prévient, sans bloquer
    ok(
      (await sec
        .getByText('L’écran de fin n’aura aucun bouton. Le visiteur pourra seulement fermer la démo.')
        .count()) === ((await pe.locator('#st-cta-on').isChecked()) ? 0 : 1),
      'écran de fin sans aucun bouton : avertissement sous l’interrupteur',
    );
    await pe.close();
  }

  // F1 : menu de choix ajouté depuis le rail
  await tool('Étape');
  await page.locator('.rail-foot').getByRole('button', { name: 'Ajouter une étape' }).click();
  await page.getByRole('menuitem', { name: 'Menu de choix' }).click();
  await page.waitForSelector('.canvas-popup');
  ok((await page.locator('.canvas-choices li').count()) === 2, 'F1 : étape menu de choix (2 choix) créée');
  // L22-09 : réponses une par ligne, règles de suite (index 0 = « Étape suivante », 1 = première étape)
  await pick(page.getByLabel('Destination de la règle 1'), { index: 1 });
  const answers = page.getByLabel('Réponses (une par ligne, 6 au plus)');
  const lines = (await answers.inputValue()).split('\n');
  await answers.fill(['Je suis conseiller', ...lines.slice(1)].join('\n'));
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) =>
        c.method === 'PATCH' &&
        c.path.endsWith('/steps') &&
        c.body?.options?.choices?.[0]?.label === 'Je suis conseiller' &&
        c.body.options.choices[0].action.type === 'goto',
    ),
    'F1 : choix et destination enregistrés',
  );
  ok(
    (await page.locator('.rail-list .icons [aria-label="2 règles"]').count()) === 1,
    'L22-09 : badge « 2 règles » dans le rail',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/f1-editor-choix.png` });

  // Aperçu intégré (ED12)
  await page.getByRole('radio', { name: 'Aperçu' }).click();
  const pf = page.frameLocator('iframe.preview-frame');
  await pf.locator('.p-tip, .p-text-step').first().waitFor({ timeout: 10000 });
  ok(true, 'aperçu intégré : le player affiche la démo brouillon');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-preview.png` });
  await page.locator('dialog.preview-dialog').getByRole('button', { name: 'Fermer' }).click();

  // Formulaire déplacé puis supprimé aussitôt : le déplacement, encore en route, passe avant la suppression
  {
    const s2 = seed();
    const f = {
      id: 'f-vite',
      workspace_id: s2.tables.demos[0].workspace_id,
      demo_id: s2.tables.demos[0].id,
      title: 'Vos coordonnées',
      description: '',
      fields: [{ key: 'email', label: 'E-mail', type: 'email', required: true }],
      consent_text: '',
      skippable: false,
    };
    s2.tables.forms.push(f);
    s2.tables.steps[0].gate_form_id = f.id;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s2);
    let laisse;
    const porte = new Promise((r) => (laisse = r));
    let retenu = false;
    // L'écriture du déplacement reste en route tant que le test ne la laisse pas passer
    await p.route('**/rest/v1/steps?*', async (r) => {
      if (r.request().method() === 'PATCH' && r.request().postDataJSON()?.gate_form_id === f.id) {
        retenu = true;
        await porte;
      }
      await r.fallback();
    });
    await p.goto(`${BASE}/#/demos/${f.demo_id}/edit`);
    const carte = p.locator('.rail-li--form');
    await carte.waitFor();
    const choisir = async (nom) => {
      await carte.hover();
      await p.getByRole('button', { name: 'Actions du formulaire' }).click();
      await p.getByRole('menuitem', { name: nom }).click();
    };
    await choisir('Descendre');
    await jusqua(() => retenu);
    await choisir('Supprimer');
    await p
      .getByRole('dialog', { name: 'Supprimer ce formulaire ?' })
      .getByRole('button', { name: 'Supprimer le formulaire' })
      .click();
    await p.pause(400);
    const efface = () => s2.calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/forms'));
    ok(retenu && !efface(), 'formulaire déplacé puis supprimé : la suppression attend l’écriture en cours');
    laisse();
    await carte.waitFor({ state: 'detached' });
    await p.calme();
    ok(
      efface() && !s2.tables.forms.length && s2.tables.steps.every((x) => !x.gate_form_id),
      'formulaire déplacé puis supprimé : aucune étape ne reste reliée au formulaire supprimé',
    );
    await p.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
