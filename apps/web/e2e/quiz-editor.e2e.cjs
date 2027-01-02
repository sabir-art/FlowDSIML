/** Test e2e F2 (éditeur) : onglet Quiz — questions, validation, réglages, publication bloquée, statistiques. */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SHOTS = process.env.SHOTS_DIR;
const { sfx, themedContext } = require('./_theme.cjs');
const { pick } = require('./_select.cjs');
const { slide } = require('./_slider.cjs');
const { jusqua } = require('./_calme.cjs');

(async () => {
  const b = await chromium.launch();
  const page = await (await themedContext(b, { viewport: { width: 1440, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  state.quizStats = { attempts: 0, visitors: 0, passRate: 0, avgScore: 0, questions: [] };
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  // Le lien Quiz est dans le menu « … » de la barre de l'éditeur (maquette EDT-01)
  await page.locator('.ed-bar').getByRole('button', { name: 'Plus d’options' }).click();
  await page.getByRole('menuitem', { name: /Quiz/ }).click();
  await page.waitForSelector('.quiz-page');
  ok((await page.locator('h1').textContent()) === 'Quiz de la démo', 'PA-04 : page « Quiz de la démo »');
  await page.locator('.quiz-empty').waitFor();
  // « Module » est le mot du Centre : il ne reste que dans le bloc « Validation du module »
  const hors = await page.locator('.quiz-page').evaluate((el) => {
    const copie = el.cloneNode(true);
    copie.querySelector('#qz-val').closest('.fd-card').remove();
    return (copie.textContent.match(/[^.]*module[^.]*/gi) ?? []).join(' | ');
  });
  ok(hors === '', `PA-04 : « module » seulement dans « Validation du module » (${hors})`);

  // Revue L3-04 : sans question, l'état vide porte seul l'action ; la colonne la reprend ensuite
  const ajouter = page.getByRole('button', { name: 'Ajouter une question' });
  await page.locator('.quiz-empty').waitFor();
  ok(
    (await ajouter.count()) === 1 && (await page.locator('.quiz-empty').locator(ajouter).count()) === 1,
    'L3-04 : sans question, un seul bouton « Ajouter une question »',
  );
  // Ajouter une question : invalide tant qu'elle est vide
  await ajouter.click();
  await page.waitForTimeout(1500);
  await page.waitForSelector('#qz-prompt');
  ok(state.tables.quiz_questions.length === 1, 'question créée');
  ok(
    (await ajouter.count()) === 1 && (await page.locator('.quiz-empty').count()) === 0,
    'L3-04 : après l’ajout, le bouton est dans la colonne',
  );
  ok((await page.locator('.quiz-list__dot').count()) === 1, 'question incomplète signalée dans la liste');
  // QZ-02 : aucun champ en erreur à l'ajout ; l'erreur vient à la sortie d'un champ resté vide
  const erreurs = () => page.locator('.quiz-question .field-error').allTextContents();
  /** Messages affichés, une fois leur nombre atteint (10 s au plus) ; en trop ou en moins, la comparaison échoue. */
  const attendues = async (n) => {
    const fin = Date.now() + 10000;
    while ((await erreurs()).length !== n && Date.now() < fin) await page.waitForTimeout(50);
    return erreurs();
  };
  ok(
    (await erreurs()).length === 0 &&
      (await page.locator('.quiz-question [aria-invalid="true"]').count()) === 0,
    'QZ-02 : question ajoutée, champs neutres',
  );
  const answers = page.locator('.quiz-answer > .fd-input');
  await answers.nth(0).click();
  ok(
    (await attendues(1)).join() === 'La question est vide.' &&
      (await page.locator('#qz-prompt').getAttribute('aria-invalid')) === 'true',
    'QZ-02 : question quittée vide, « La question est vide. » seulement',
  );
  await page.keyboard.press('Tab');
  ok(
    (await attendues(2)).join('|') === 'La question est vide.|Une réponse est vide.',
    'QZ-02 : réponse quittée vide au clavier, « Une réponse est vide. »',
  );
  await page.fill('#qz-prompt', 'Où créer un rendez-vous ?');
  await answers.nth(0).fill('Dans l’agenda');
  await answers.nth(1).fill('Dans les paramètres');
  await page.waitForTimeout(900);
  ok((await page.locator('.quiz-list__dot').count()) === 0, 'question complète');
  ok(
    state.calls.some(
      (c) =>
        c.method === 'PATCH' &&
        c.path.endsWith('/quiz_questions') &&
        c.body?.prompt === 'Où créer un rendez-vous ?',
    ),
    'énoncé enregistré',
  );
  // Réponse ajoutée : neutre, et le clic qui quitte le champ vide atteint son bouton malgré le message qui apparaît
  await page.getByRole('button', { name: 'Ajouter une réponse' }).click();
  ok((await erreurs()).length === 0, 'QZ-02 : réponse ajoutée, aucun message');
  await answers.nth(2).click();
  await page.getByRole('button', { name: 'Supprimer la réponse 3' }).click();
  ok(
    (await answers.count()) === 2 && (await erreurs()).length === 0,
    'QZ-02 : le clic qui quitte le champ vide supprime bien la réponse',
  );
  // Choix multiples puis retour en choix unique : la première bonne réponse est gardée
  await page.getByRole('button', { name: 'Choix multiples' }).click();
  await page
    .getByRole('checkbox', { name: /Bonne réponse/ })
    .nth(1)
    .check();
  await page.getByRole('button', { name: 'Choix unique' }).click();
  ok(
    (await page.getByRole('status').filter({ hasText: 'première bonne réponse' }).count()) === 1,
    'message : seule la première bonne réponse est gardée',
  );
  ok(
    (await page.locator('.quiz-answer.is-correct').count()) === 1,
    'une seule bonne réponse en choix unique',
  );
  // Étape liée
  await pick(page.locator('#qz-step'), { index: 1 });
  // Seuil et tentatives
  await slide(page.locator('#qz-th'), 80);
  await pick(page.locator('#qz-att'), '2');
  await page.waitForTimeout(900);
  ok(
    state.calls.some(
      (c) =>
        c.method === 'PATCH' &&
        c.path.endsWith('/demos') &&
        c.body?.settings?.quiz?.threshold === 80 &&
        c.body.settings.quiz.attempts === 2,
    ),
    'réglages du quiz enregistrés (seuil 80 %, 2 tentatives)',
  );
  ok(
    (await page.locator('.quiz-list__caption').first().textContent()).includes('lié à l’étape 1'),
    'liste : « lié à l’étape 1 »',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/f2-editeur${sfx}.png` });

  // « Tester le quiz » : aperçu ouvert directement sur le quiz
  await page.getByRole('button', { name: 'Tester le quiz' }).click();
  const pf = page.frameLocator('iframe.preview-frame');
  await pf.locator('.p-quiz-card').waitFor({ timeout: 10000 });
  ok(
    (await pf.locator('legend').textContent()) === 'Où créer un rendez-vous ?',
    'aperçu : le quiz s’ouvre directement',
  );
  await page.locator('dialog[open]').getByRole('button', { name: 'Fermer' }).click();

  // Seconde question incomplète → publication bloquée avec le numéro
  await page.getByRole('button', { name: 'Ajouter une question' }).first().click();
  // La question 2 créée et ouverte : sinon « Vrai / Faux » s'appliquerait à la question 1
  await page.locator('.quiz-list li:nth-child(2) [aria-current="true"]').waitFor();
  // Question sans texte : « Tester le quiz » est grisé et cite la question à compléter
  {
    const test = page.getByRole('button', { name: 'Tester le quiz' });
    const why = 'Ajoutez le texte de la question 2 pour tester le quiz.';
    await jusqua(async () => (await test.getAttribute('aria-disabled')) === 'true');
    const said = await test.evaluate(
      (el) => document.getElementById(el.getAttribute('aria-describedby'))?.textContent,
    );
    ok(said === why, `question vide : « Tester le quiz » grisé, avec la raison (${said})`);
    await test.click({ force: true });
    await page.waitForTimeout(300);
    ok((await page.locator('iframe.preview-frame').count()) === 0, 'question vide : aucun aperçu ne s’ouvre');
  }
  await page.getByRole('button', { name: 'Vrai / Faux' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('link', { name: 'Retour à l’éditeur' }).click();
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Publier' }).click();
  ok(
    (await page.locator('.publish-error').textContent()).includes('La question 2 du quiz est incomplète'),
    'publication bloquée : question 2',
  );
  // Retour sur le quiz : la question laissée incomplète montre son erreur tout de suite
  await page.goto(`${APP}/#/demos/${DEMO}/quiz`);
  await page.locator('.quiz-list__item').nth(1).click();
  ok(
    (await attendues(1)).join() === 'La question est vide.',
    'QZ-02 : question enregistrée incomplète, erreur visible à l’ouverture',
  );
  await page.locator('.quiz-list__item').nth(0).click();

  // ===== QZ-01 : réponses à 390 px (Choix unique, puis Vrai / Faux sans poignée) =====
  await page.setViewportSize({ width: 390, height: 844 });
  const lignes = () =>
    page.locator('.quiz-answer').evaluateAll((els) =>
      els.map((el) => {
        const r = (q) => el.querySelector(q)?.getBoundingClientRect();
        const champ = r(':scope > .fd-input');
        const bonne = r('.quiz-answer__correct');
        const corbeille = r(':scope > .fd-btn');
        const droite = el.getBoundingClientRect().right - (corbeille ?? bonne).right;
        return {
          champ: Math.round(champ.width),
          cibles: [champ, bonne, corbeille].filter(Boolean).map((x) => Math.round(x.height)),
          dessous: bonne.top >= champ.bottom && (!corbeille || corbeille.top >= champ.bottom),
          droite: Math.round(droite),
        };
      }),
    );
  for (const [nom, i] of [
    ['Choix unique', 0],
    ['Vrai / Faux', 1],
  ]) {
    await page.locator('.quiz-list__item').nth(i).click();
    const l = await lignes();
    ok(
      l.length === 2 &&
        l.every((x) => x.champ >= 240 && x.dessous && x.droite <= 16 && x.cibles.every((h) => h >= 44)),
      `QZ-01 390 px, ${nom} : champ de 240 px au moins, le reste dessous à droite, cibles de 44 px (${JSON.stringify(l)})`,
    );
    if (SHOTS) await page.locator('.quiz-answers').screenshot({ path: `${SHOTS}/qz-01${sfx}-${i}.png` });
  }
  ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'QZ-01 : aucun débordement horizontal à 390 px',
  );
  // ===== Clic dès l'arrivée sur la page : le focus reste dans la question (routeFocus ne le reprend pas) =====
  {
    const p2 = await (await themedContext(b, { viewport: { width: 1440, height: 900 } })).newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    await install(p2, seed());
    await p2.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p2.waitForSelector('.canvas-frame img');
    await p2.locator('.ed-bar').getByRole('button', { name: 'Plus d’options' }).click();
    await p2.evaluate(() => {
      const mo = new MutationObserver(() => {
        const btn = [...document.querySelectorAll('.quiz-page button')].find((x) =>
          /Ajouter une question/.test(x.textContent),
        );
        if (!btn) return;
        mo.disconnect();
        for (const t of ['pointerdown', 'pointerup'])
          btn.dispatchEvent(new PointerEvent(t, { bubbles: true }));
        btn.click();
      });
      mo.observe(document.body, { childList: true, subtree: true });
    });
    await p2.getByRole('menuitem', { name: /Quiz/ }).click();
    await p2.locator('#qz-prompt').waitFor();
    await p2.waitForTimeout(600);
    ok(
      (await p2.evaluate(() => document.activeElement?.id)) === 'qz-prompt' &&
        (await p2.locator('.quiz-question .field-error').count()) === 0,
      'clic dès l’arrivée : le focus reste dans la question, aucune erreur affichée',
    );
    await p2.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
