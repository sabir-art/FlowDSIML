/**
 * Finitions P3 du parcours d'un auteur régulier (docs/ux/audit/passage-auteur-regulier-2026-12-25) :
 *  - 390 px : un choix segmenté est une liste déroulante du même nom ; un seul titre dans les Paramètres ; l'Aperçu
 *    s'ouvre sur « Mobile », avec la forme du lecteur pendant son chargement ;
 *  - 1440 px : trois icônes par étape puis « +2 », barres pleine largeur du parcours étape par étape, section
 *    « Affichage », une seule action pleine quand l'état vide est affiché ;
 *  - écran tactile : aucun raccourci affiché ; ailleurs « Ctrl D ».
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/finitions-p3.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { optionsOf, pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ouvre = async (width, prepare = () => {}, extra = {}) => {
    const s = seed();
    prepare(s);
    const page = await (
      await themedContext(b, {
        viewport: { width, height: width < 768 ? 844 : 900 },
        locale: 'fr-FR',
        ...extra,
      })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    return { page, s, va: (r) => page.goto(`${APP}/#${r}`) };
  };
  const photo = (page, n) => SHOTS && page.screenshot({ path: `${SHOTS}/p3-${n}${sfx}.png` });
  const h1 = (page) => page.locator('h1:visible').allInnerTexts();

  // ───────────────────────── 390 px ─────────────────────────
  {
    const { page, s, va } = await ouvre(390);
    await va('/');
    const statut = page.getByRole('combobox', { name: 'Statut' });
    await statut.waitFor();
    const choix = await optionsOf(statut);
    ok(
      choix.length === 3 && /^Toutes/.test(choix[0]),
      `Démos : le statut est une liste (${choix.join(', ')})`,
    );
    await pick(statut, choix[1]);
    ok((await statut.innerText()).includes('Publiées'), 'le choix s’applique');
    await photo(page, 'demos-390');

    for (const [r, titre] of [
      ['/settings/privacy', 'Confidentialité'],
      ['/settings/workspace', 'Général'],
      ['/settings/keys', 'Clés d’accès'],
    ]) {
      await page.calme();
      await va(r);
      await page.locator('h1', { hasText: titre }).waitFor();
      const vus = await page
        .getByText(titre, { exact: true })
        .evaluateAll(
          (l) => l.filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden').length,
        );
      ok(vus === 1 && (await h1(page)).length === 1, `${titre} : le titre une seule fois (${vus})`);
      await photo(page, `${r.split('/').pop()}-390`);
    }
    await page.calme();
    await va('/settings/privacy');
    const phrase = 'Ce que l’espace mesure chez les visiteurs de vos démos.';
    await page.getByText(phrase).waitFor();
    ok((await page.getByText(phrase).count()) === 1, 'Confidentialité : la phrase une seule fois');

    await page.calme();
    // Lecteur retardé : ce qu'on voit en attendant
    await page.context().route(/:(5174|5184|4174)\//, async (r) => {
      if (r.request().resourceType() === 'document') await new Promise((f) => setTimeout(f, 700));
      await r.continue();
    });
    await va(`/demos/${s.tables.demos[0].id}/edit`);
    await page.getByRole('button', { name: 'Voir la démo' }).click();
    // État de passage : une attente ordinaire laisserait finir le chargement
    await page.locator('.preview-wait').attendreBrut();
    await jusqua(() =>
      page.locator('dialog.preview-dialog').evaluate((e) => getComputedStyle(e).opacity === '1'),
    );
    ok(true, 'Aperçu : la forme du lecteur pendant le chargement');
    await photo(page, 'apercu-attente-390');
    const appareil = page.getByRole('combobox', { name: 'Appareil' });
    ok(
      (await appareil.innerText()).trim() === 'Mobile',
      `ouvert sur « ${(await appareil.innerText()).trim()} »`,
    );
    await page.locator('.preview-wait').waitFor({ state: 'detached' });
    await page.frameLocator('iframe.preview-frame').locator('.p-preview').waitFor();
    const large = await page.locator('iframe.preview-frame').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth;
    });
    ok(large, 'le cadre tient dans l’écran');
    await photo(page, 'apercu-390');
    await page.context().close();
  }

  // ───────────────────────── 1440 px ─────────────────────────
  {
    const { page, s, va } = await ouvre(1440, (x) => {
      const s1 = x.tables.steps.find((y) => y.id === 's1');
      Object.assign(s1, {
        zoom: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 },
        cta: { label: 'Voir', url: 'https://acme.example' },
        voice_path: 'ws1/d1/voix.mp3',
        blurs: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }],
      });
    });
    await va(`/demos/${s.tables.demos[0].id}/edit`);
    const plus = page.locator('.rail-more').first();
    await plus.waitFor();
    const badges = await plus.evaluate((e) => ({
      n: e.parentElement.querySelectorAll(':scope > [role="img"]').length,
      texte: e.textContent,
      nom: e.getAttribute('aria-label'),
      bulle: e.getAttribute('title') || e.dataset.tipTitle || e.dataset.tip,
    }));
    ok(
      badges.n === 4 &&
        badges.texte === '+2' &&
        /^Aussi\s: .+, .+$/.test(badges.nom) &&
        badges.bulle === badges.nom,
      `trois icônes puis « ${badges.texte} » (${badges.nom})`,
    );
    // Étape choisie : « Lire » et « … » s'affichent à côté ; « +2 » reste sur la ligne des icônes, sans passer dessous
    const place = await plus.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const i = e.parentElement.firstElementChild.getBoundingClientRect();
      const pris = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { ligne: Math.abs(r.top + r.height / 2 - (i.top + i.height / 2)) < 4, libre: e.contains(pris) };
    });
    ok(place.ligne && place.libre, `« +2 » sur la ligne des icônes, visible (${JSON.stringify(place)})`);
    await page.locator('.rail-name', { hasText: 'Merci' }).click();
    const aff = page.getByRole('group', { name: 'Affichage', exact: true });
    await aff.waitFor();
    ok(
      (await page.locator('.sec-title', { hasText: 'Affichage' }).count()) === 1 &&
        (await page.locator('[data-tool-panel] .fd-icon-chip, .insp .fd-icon-chip').count()) === 0 &&
        (await page.getByText('Étape pop-up').count()) === 0,
      'étape texte : section « Affichage », titre ordinaire sans icône ronde',
    );
    await photo(page, 'etape-texte');

    await page.calme();
    await va(`/demos/${s.tables.demos[0].id}/analytics`);
    const ligne = page.locator('.funnel__row').first();
    await ligne.waitFor();
    const m = await ligne.evaluate((e) => ({
      l: e.getBoundingClientRect().width,
      b: e.querySelector('.funnel__bar').getBoundingClientRect().width,
      dessous:
        e.querySelector('.funnel__bar').getBoundingClientRect().top >=
        e.querySelector('.funnel__label').getBoundingClientRect().bottom,
    }));
    ok(
      Math.abs(m.l - m.b) < 1 && m.dessous,
      `parcours étape par étape : barre pleine largeur (${m.b} px sur ${m.l})`,
    );
    ok((await page.getByRole('row').count()) > 1, 'toujours lu comme un tableau');
    await photo(page, 'parcours');
    ok(
      (await page.locator('.dv-state').innerText()) !== 'Non publiée',
      'état : « Brouillon », jamais « Non publiée »',
    );

    await page.calme();
    await va('/settings/keys');
    const creer = page.getByRole('button', { name: 'Créer une clé' });
    await jusqua(async () => (await creer.count()) === 2);
    const pleins = await creer.evaluateAll((l) => l.filter((e) => e.matches('.fd-btn--primary')).length);
    ok(pleins === 1, `Clés d’accès vides : une seule action pleine (${pleins})`);
    await photo(page, 'cles');
    await page.context().close();
  }

  // ───────────────────────── Écran tactile ─────────────────────────
  for (const tactile of [false, true]) {
    const { page, va } = await ouvre(1024, undefined, tactile ? { hasTouch: true, isMobile: true } : {});
    await va('/settings/members');
    const k = page.locator('.stg-search kbd');
    await k.waitFor({ state: 'attached' });
    ok(
      (await k.isVisible()) === !tactile,
      `${tactile ? 'tactile' : 'souris'} : raccourci de recherche ${tactile ? 'caché' : 'affiché'}`,
    );
    if (!tactile) {
      await page.calme();
      await va('/');
      await page
        .getByRole('button', { name: /^Actions (de|pour) / })
        .first()
        .click();
      ok(
        (await page.locator('.menu-kbd').allInnerTexts()).includes('Ctrl D'),
        'menu d’une démo : « Ctrl D »',
      );
    }
    await page.context().close();
  }
  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
