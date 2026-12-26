/**
 * ED-01 (docs/ux/audit/passage-auteur-regulier-2026-12-25) : donnée personnelle repérée à la capture et encore lisible.
 * Données fictives.
 *  - contour et étiquette sur le canevas, alerte sur la vignette ;
 *  - « Flouter » pose une zone, Ctrl Z la retire et la donnée est de nouveau signalée ;
 *  - « Ignorer » : plus signalée, dite dans le bilan de Publier ;
 *  - zone posée à la main sur la donnée : plus en attente ; au-delà de 3 données, étiquettes au survol et au focus.
 *  - démo enregistrée avant le 25/12 : un nom à accent que la capture ne voyait pas est signalé dans Publier (bouton relevé,
 *    bulle, page HTML), et ne l'est plus une fois masqué.
 *  - ED-07, page HTML : « Masquer » et « Ignorer » sur le nom, Ctrl Z, « Ne plus ignorer », texte modifié, bilan de Publier ;
 *    « Masquer » remplace le nom seul ; « Voir » et « Revoir l'étape » mènent à l'étiquette ou à « Ne plus ignorer ».
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/donnees-reperees.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  // « alice@acme.example », en haut à droite de la capture fictive (fixture.png)
  const mail = {
    type: 'email',
    rect: { x: 0.83, y: 0.024, w: 0.15, h: 0.03 },
    blurred: false,
    manual: false,
  };
  const ouvre = async (pii1, pii2 = [], prepare = () => {}) => {
    const s = seed();
    const [e1, e2] = s.tables.steps;
    e1.element_meta = { pii: pii1 };
    e2.element_meta = { pii: pii2 };
    prepare(s, e1, e2);
    const page = await (
      await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
    ).newPage();
    // Aperçu d'une page HTML : cadre isolé, où le script de thème du test ne peut pas lire le stockage
    page.on('pageerror', (e) => /document is sandboxed/.test(e.message) || errors.push(e.message));
    await install(page, s);
    await page.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
    await page.getByRole('button', { name: 'Actions de l’étape 1' }).waitFor();
    return { page, e1, e2, s };
  };
  const shot = async (page, nom) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/donnees-${nom}${sfx}.png` });
  };
  const bilan = async (page) => {
    await page.locator('[data-ed-publish], .publish-wrap button').first().click();
    const d = page.locator('dialog.gdpr-dialog[open]');
    await d.waitFor();
    const detail = d.locator('.gdpr-summary');
    if (!(await detail.count())) await d.locator('.gdpr-sum__line button').click();
    const texte = await detail.innerText();
    await d.getByRole('button', { name: 'Annuler' }).click();
    await d.waitFor({ state: 'detached' });
    return texte;
  };

  // ───────────────────────── 1. Signalée, floutée, annulée ─────────────────────────
  {
    const { page, e1 } = await ouvre([mail], [mail]);
    const label = page.getByRole('group', { name: 'Donnée non floutée : Adresse e‑mail' });
    await label.waitFor();
    ok(true, 'canevas : la donnée est entourée et nommée');
    const badge = page.getByRole('img', { name: '1 donnée à flouter' });
    ok((await badge.count()) === 2, 'vignettes : alerte sur les deux étapes concernées');
    const dedans = await label.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const c = e.closest('.canvas-detect').parentElement.getBoundingClientRect();
      return r.left >= c.left && r.right <= c.right + 4;
    });
    ok(dedans, 'étiquette dans la capture, même au bord droit');
    await shot(page, 'signalee');
    const axe = await new AxeBuilder({ page })
      .include('.canvas-detect')
      .include('.th-alert')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);

    // Les contours et les étiquettes n'existent que dans l'éditeur
    await page.getByRole('radio', { name: 'Aperçu' }).click();
    const lecteur = page.frameLocator('dialog[open] iframe');
    await lecteur.locator('img').first().waitFor();
    ok(
      (await lecteur.locator('[class*=detect], [class*=alert]').count()) === 0 &&
        !/Flouter|Donnée non floutée/.test(await lecteur.locator('body').innerText()),
      'Aperçu : ni contour ni étiquette',
    );
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'detached' });

    await label.getByRole('button', { name: 'Flouter' }).click();
    await label.waitFor({ state: 'detached' });
    await jusqua(() => e1.blurs.length === 1);
    ok(e1.blurs.length === 1, '« Flouter » : une zone de flou enregistrée');
    ok((await badge.count()) === 1, 'vignette de l’étape 1 : plus d’alerte');
    await jusqua(() => page.evaluate(() => document.activeElement?.classList.contains('canvas-blur')));
    ok(
      await page.evaluate(() => document.activeElement?.classList.contains('canvas-blur')),
      'le focus va à la zone posée',
    );
    await shot(page, 'floutee');
    ok(/1 détection non floutée/.test(await bilan(page)), 'Publier : il ne reste que l’étape 2');

    await page.keyboard.press('Control+z');
    await label.waitFor();
    ok(
      (await page.locator('.canvas-blur').count()) === 0,
      'Ctrl Z : zone retirée, donnée signalée de nouveau',
    );
    await page.context().close();
  }

  // ───────────────────────── 2. Ignorée ─────────────────────────
  {
    const { page, e1 } = await ouvre([mail]);
    const label = page.getByRole('group', { name: 'Donnée non floutée : Adresse e‑mail' });
    await label.getByRole('button', { name: 'Ignorer' }).click();
    await label.waitFor({ state: 'detached' });
    await jusqua(() => e1.element_meta.pii[0].ignored === true);
    ok(
      e1.element_meta.pii[0].ignored === true && e1.blurs.length === 0,
      '« Ignorer » : enregistré, rien n’est flouté',
    );
    const texte = await bilan(page);
    ok(
      /1 détection ignorée/.test(texte) && /Aucune détection non floutée/.test(texte),
      'Publier : la détection ignorée est dite, et n’est plus en attente',
    );
    await page.keyboard.press('Control+z');
    await label.waitFor();
    ok(true, 'Ctrl Z : la donnée ignorée est signalée de nouveau');
    await page.context().close();
  }

  // ───────────────────────── 3. Beaucoup de données ─────────────────────────
  {
    const cinq = [0.2, 0.4, 0.5, 0.6, 0.7].map((y) => ({
      ...mail,
      type: 'name',
      rect: { x: 0.3, y, w: 0.1, h: 0.03 },
    }));
    const { page } = await ouvre(cinq);
    const labels = page.locator('.canvas-detect__label');
    await labels.first().waitFor({ state: 'attached' });
    const visibles = () =>
      labels.evaluateAll((l) => l.filter((e) => getComputedStyle(e).opacity === '1').length);
    await page.mouse.move(5, 5);
    ok((await labels.count()) === 5 && (await visibles()) === 0, '5 données : contours seuls');
    await labels.nth(1).getByRole('button', { name: 'Flouter' }).focus();
    ok((await visibles()) === 1, 'au focus : l’étiquette de cette donnée s’affiche');
    ok(
      (await page.getByRole('img', { name: '5 données à flouter' }).count()) === 1,
      'vignette : nombre de données au pluriel',
    );
    await shot(page, 'cinq');
    await page.context().close();
  }

  // ───────────────────────── 4. Démo enregistrée avant le 25/12 ─────────────────────────
  {
    const NOM = 'Élodie LEFÈVRE';
    const { page, e1, e2 } = await ouvre([], [], (s, e1, e2) => {
      const rect = { x: 0.3, y: 0.4, w: 0.2, h: 0.05 };
      e1.element_meta = { pii: [], targets: [{ id: 't1', role: 'link', label: NOM, rect }] };
      const path = `${s.tables.workspaces[0].id}/${e2.demo_id}/fiche.html`;
      s.htmlPages = {
        [path]: `<!doctype html><html><body><h1>Fiche</h1><p id="nom">Suivi par ${NOM}</p></body></html>`,
      };
      Object.assign(e2, {
        kind: 'html',
        image_path: null,
        html_path: path,
        html_ops: [],
        html_meta: { title: 'Fiche', viewport: { w: 1280, h: 720 } },
      });
    });
    const label = page.getByRole('group', { name: 'Donnée non floutée : Nom' });
    await label.waitFor();
    ok(true, 'ancienne démo : le lien au nom de la personne est entouré');
    let texte = await bilan(page);
    ok(
      /2 détections non floutées \(étapes 1, 2\)/.test(texte),
      `Publier signale l’image et la page HTML : ${texte}`,
    );
    await label.getByRole('button', { name: 'Flouter' }).click();
    await label.waitFor({ state: 'detached' });
    texte = await bilan(page);
    ok(
      /1 détection non floutée/.test(texte) && /Revoir l’étape 2/.test(texte),
      'image floutée : il reste la page',
    );
    e2.html_ops = [{ id: 'o-1', sel: '#nom', op: 'blur', scope: 'step' }];
    await jusqua(() => e1.blurs.length === 1);
    await page.reload();
    await page.getByRole('button', { name: 'Actions de l’étape 1' }).waitFor();
    ok(
      /Aucune détection non floutée/.test(await bilan(page)),
      'page masquée dans l’éditeur : plus rien à signaler',
    );
    await page.context().close();
  }

  // ───────────────────────── 5. Le bilan gardé à la publication suit la fenêtre ─────────────────────────
  {
    const { page, s } = await ouvre([], [], (s, e1, e2) => {
      e2.title = 'Fiche de Zoé D’ALMEIDA';
    });
    await page.locator('[data-ed-publish], .publish-wrap button').first().click();
    const d = page.locator('dialog.gdpr-dialog[open]');
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Publier', exact: true }).click();
    await jusqua(() => s.lastAck);
    ok(
      JSON.stringify(s.lastAck?.pendingSteps) === '[2]' && !JSON.stringify(s.lastAck).includes('ALMEIDA'),
      `journal : le numéro de l’étape, jamais le nom (${JSON.stringify(s.lastAck)})`,
    );
    await page.context().close();
  }

  // ───────────────────────── 6. ED-07 : « Ignorer » un nom d'une page HTML ─────────────────────────
  {
    const { page, e1 } = await ouvre([], [], (s, e1) => {
      const path = `${s.tables.workspaces[0].id}/${e1.demo_id}/fiche.html`;
      s.htmlPages = {
        [path]:
          '<!doctype html><html><body style="margin:0"><h1>Fiche</h1><p id="nom">Suivi par Élodie LEFÈVRE</p><p id="bas" style="margin-top:900px">Vu par Marie ANDRÉ</p></body></html>',
      };
      Object.assign(e1, {
        kind: 'html',
        image_path: null,
        html_path: path,
        html_ops: [],
        html_meta: { title: 'Fiche', viewport: { w: 1280, h: 720 } },
      });
    });
    const label = page.getByRole('group', { name: 'Donnée non floutée : Nom' });
    await label.waitFor();
    ok(
      (await label.count()) === 1,
      'page HTML : le nom visible est entouré, pas celui plus bas dans la page',
    );
    const cadre = page.frameLocator('.html-stage iframe');
    const place = await page.evaluate(() => {
      const r = document.querySelector('.canvas-detect').getBoundingClientRect();
      const f = document.querySelector('.html-stage iframe').getBoundingClientRect();
      return { x: r.left - f.left, y: r.top - f.top, w: r.width, k: f.width / 1280 };
    });
    const vrai = await cadre.locator('#nom').evaluate((p) => {
      const r = document.createRange();
      r.setStart(p.firstChild, 'Suivi par '.length);
      r.setEnd(p.firstChild, p.firstChild.length);
      const b = r.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width };
    });
    ok(
      ['x', 'y', 'w'].every((c) => Math.abs(place[c] - vrai[c] * place.k) < 1.5),
      `contour sur le nom seul (${JSON.stringify({ place, vrai })})`,
    );
    await shot(page, 'html-nom');
    const axe = await new AxeBuilder({ page })
      .include('.canvas-detect')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);

    await label.getByRole('button', { name: 'Ignorer' }).click();
    await page.getByText('Détection ignorée : Nom').waitFor();
    await label.waitFor({ state: 'detached' });
    await jusqua(() => e1.element_meta.pii.length === 1);
    ok(
      e1.element_meta.pii[0].ignored === true && !JSON.stringify(e1.element_meta).includes('LEFÈVRE'),
      '« Ignorer » : enregistré, sans écrire le nom',
    );
    let texte = await bilan(page);
    ok(
      /1 détection non floutée/.test(texte) && /1 détection ignorée · Voir/.test(texte),
      `Publier : l’autre nom reste à vérifier, celui-ci est dit ignoré : ${texte}`,
    );
    await page.keyboard.press('Control+z');
    await label.waitFor();
    ok(true, 'Ctrl Z : le nom est signalé de nouveau');
    await label.getByRole('button', { name: 'Ignorer' }).click();
    await label.waitFor({ state: 'detached' });
    await jusqua(() => e1.element_meta.pii.length === 1);
    await page.reload();
    await page.getByRole('button', { name: 'Actions de l’étape 1' }).waitFor();
    await cadre.locator('#nom').waitFor();
    await page.waitForTimeout(500);
    ok((await label.count()) === 0, 'rechargée : toujours ignoré');

    // Panneau « Flou ou masque » : « Ne plus ignorer »
    await page.keyboard.press('b');
    const retablir = page.getByRole('button', { name: /^Ne plus ignorer/ });
    await retablir.waitFor();
    await shot(page, 'html-ignores');
    await retablir.click();
    await label.waitFor();
    await jusqua(() => e1.element_meta.pii.length === 0);
    ok((await retablir.count()) === 0, '« Ne plus ignorer » : signalé de nouveau, sorti de la liste');

    // « Masquer » : l'élément qui porte le nom ; Ctrl Z le rend
    await label.getByRole('button', { name: 'Masquer' }).click();
    await label.waitFor({ state: 'detached' });
    await jusqua(() => e1.html_ops.length === 1);
    ok(
      e1.html_ops[0].op === 'text' &&
        e1.html_ops[0].sel === '#nom' &&
        /^Suivi par \S+ Exemple$/.test(e1.html_ops[0].value),
      `« Masquer » : un nom fictif à la place du nom, la phrase reste (${e1.html_ops[0].value})`,
    );
    ok(
      (await cadre.locator('#nom').innerText()) === e1.html_ops[0].value,
      'la page montre la phrase avec le nom fictif',
    );
    await page.keyboard.press('Control+z');
    await label.waitFor();
    await jusqua(() => e1.html_ops.length === 0);

    // Le contour suit le défilement de la page
    await cadre.locator('body').evaluate(() => window.scrollTo(0, 10000));
    await jusqua(async () => (await label.count()) === 1);
    const suit = await cadre.locator('#bas').evaluate((p) => p.getBoundingClientRect().top);
    await page.waitForTimeout(300);
    const y = await page.evaluate(
      () =>
        document.querySelector('.canvas-detect').getBoundingClientRect().top -
        document.querySelector('.html-stage iframe').getBoundingClientRect().top,
    );
    ok(
      Math.abs(y - suit * place.k) < 4,
      `défilement : le contour est sur l’autre nom (${y} pour ${suit * place.k})`,
    );
    await page.context().close();
  }

  // ───────────────────────── 6 bis. Depuis Publier : l'étiquette, même plus bas dans la page ; élément composé ─────────────────────────
  {
    const { page, e1, e2 } = await ouvre([mail], [], (s, e1, e2) => {
      const path = `${s.tables.workspaces[0].id}/${e2.demo_id}/bas.html`;
      s.htmlPages = {
        [path]:
          '<!doctype html><html><body><h1>Fiche</h1><p id="bas" style="margin-top:1500px">Vu par Marie ANDRÉ <b>hier</b></p></body></html>',
      };
      Object.assign(e2, {
        kind: 'html',
        image_path: null,
        html_path: path,
        html_ops: [],
        html_meta: { title: 'Fiche', viewport: { w: 1280, h: 720 } },
      });
    });
    const publier = async (nom) => {
      await page.locator('[data-ed-publish], .publish-wrap button').first().click();
      const d = page.locator('dialog.gdpr-dialog[open]');
      await d.waitFor();
      await d.locator('.gdpr-summary').waitFor();
      await d.locator('.gdpr-summary').getByRole('button', { name: nom }).first().click();
      await d.waitFor({ state: 'detached' });
    };
    const focus = () => page.evaluate(() => document.activeElement?.textContent?.trim());
    await publier('Revoir l’étape 1');
    ok(await jusqua(async () => (await focus()) === 'Flouter'), 'capture : le focus va à « Flouter »');
    await page.locator('.canvas-detect').getByRole('button', { name: 'Ignorer' }).click();
    await jusqua(() => e1.element_meta.pii[0].ignored === true);

    // Page HTML : le nom est sous la ligne de flottaison, la page défile jusqu'à lui
    await publier('Revoir l’étape 2');
    ok(
      await jusqua(async () => (await focus()) === 'Masquer'),
      'page HTML : la page défile, le focus va à « Masquer »',
    );
    await page.locator('.canvas-detect').getByRole('button', { name: 'Masquer' }).click();
    await jusqua(() => e2.html_ops.length === 1);
    ok(e2.html_ops[0].op === 'hide', 'élément qui contient autre chose que du texte : masqué en entier');

    // ED-07-c : capture image, « Ne plus ignorer »
    await publier(/Voir l’étape 1/);
    ok(
      await jusqua(async () => (await focus()) === 'Ne plus ignorer'),
      '« Voir » une détection ignorée : le focus va à « Ne plus ignorer »',
    );
    await shot(page, 'capture-ignoree');
    await page.keyboard.press('Enter');
    await page.getByRole('group', { name: 'Donnée non floutée : Adresse e‑mail' }).waitFor();
    ok(
      (await jusqua(() => e1.element_meta.pii[0].ignored !== true)) &&
        (await page.getByRole('button', { name: /^Ne plus ignorer/ }).count()) === 0,
      'capture : « Ne plus ignorer » la signale de nouveau',
    );
    await page.keyboard.press('Control+z');
    await page.getByRole('button', { name: /^Ne plus ignorer/ }).waitFor();
    ok(true, 'Ctrl Z : de nouveau ignorée');
    await page.context().close();
  }

  // ───────────────────────── 7. ED-07 : données de forme sûre ignorées ─────────────────────────
  {
    const { page } = await ouvre([{ ...mail, ignored: true }], [{ ...mail, type: 'name', ignored: true }]);
    await page.locator('[data-ed-publish], .publish-wrap button').first().click();
    const d = page.locator('dialog.gdpr-dialog[open]');
    await d.locator('.gdpr-sure').waitFor();
    const lignes = await d.locator('.gdpr-sure li').allInnerTexts();
    ok(
      lignes.length === 1 && lignes[0].startsWith('Adresse e‑mail · Revoir l’étape 1'),
      `« Données ignorées à vérifier » dépliées d’office, sans les noms (${lignes.join(' | ')})`,
    );
    ok((await d.getByText('Données ignorées à vérifier').count()) === 1, 'titre de la liste');
    await shot(page, 'ignorees-a-verifier');
    await page.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
