/**
 * Retours client, planche 2 : Partager › Lien.
 *  - ordre : bandeau d'accès, Lien de la démo, Adresse personnalisée, Paramètres d'URL ; 24 px entre sections,
 *    libellé → contrôle à 8 px ;
 *  - envoi : trois boutons icône seuls de 40 px (E-mail, Message, QR code), alignés sur le bord gauche du
 *    champ, 12 px dessous, 8 px entre eux ; infobulle au survol et au focus ; « Télécharger le QR code
 *    (PNG) » télécharge un PNG ;
 *  - envoi impossible (non publiée, ou « Sur invitation ») : aria-disabled et la raison dans l'infobulle ;
 *  - adresse personnalisée : préfixe coupé par la gauche, 55 % au plus ; sous 600 px, préfixe au-dessus
 *    (12 px), slug pleine largeur de 40 px, « Changer l'accès » en lien sous l'aide.
 * Faux Supabase, données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/partager-lien.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport } = require('./export-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

/**
 * Recette des planches (planche 2 ROUGE) : l'infobulle doit être VUE, pas seulement présente dans le DOM.
 * L'élément au centre de l'infobulle est l'infobulle elle-même (une fenêtre modale la recouvrait).
 */
const tipSeen = (page) =>
  page.evaluate(() => {
    const t = document.querySelector('.fd-tooltip');
    if (!t) return false;
    const r = t.getBoundingClientRect();
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!e && t.contains(e);
  });

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** 30 caractères : le nom tient en deux lignes (revue L4-04). */
const TITRE = 'Créer un rapport en 2 minutes.';
const r = (b) => ({
  x: Math.round(b.x),
  y: Math.round(b.y),
  w: Math.round(b.width),
  h: Math.round(b.height),
});

(async () => {
  const b = await chromium.launch();
  for (const w of [1440, 390, 360]) {
    const tag = String(w);
    const ctx = await themedContext(b, {
      viewport: { width: w, height: w > 600 ? 900 : 844 },
      locale: 'fr-FR',
      acceptDownloads: true,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    seedExport(state, { steps: 3 });
    state.tables.demos.find((x) => x.id === DEMO).title = TITRE;
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/share?tab=link`);
    const lien = page.locator('#sh-panel-link');
    await lien.locator('#sh-pub').waitFor();
    await page.waitForTimeout(400);

    // Revue L4-04 : « Partager », puis le nom de la démo entier ; la fenêtre garde son nom accessible
    if (w > 600) {
      const tete = page.locator('.shd-head');
      const nom = await tete.locator('.shd-demo').evaluate((el) => ({
        texte: el.textContent,
        lignes: Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
        coupe: el.scrollHeight > el.clientHeight + 1,
      }));
      ok(
        (await tete.locator('h2').innerText()) === 'Partager' &&
          nom.texte === TITRE &&
          nom.lignes <= 2 &&
          !nom.coupe,
        `${tag} · L4-04 : titre « Partager », nom entier en ${nom.lignes} ligne(s)`,
      );
      ok(
        (await page.getByRole('dialog', { name: `Partager «\u202f${TITRE}\u202f»`, exact: true }).count()) ===
          1,
        `${tag} · L4-04 : la fenêtre s’appelle « Partager « ${TITRE} » »`,
      );
    }

    // Ordre et rythme
    const order = await lien.evaluate((el) =>
      [...el.querySelector('.shl-secs').children].map((c) =>
        c.classList.contains('shl-access')
          ? 'acces'
          : c.querySelector('#sh-pub')
            ? 'lien'
            : c.classList.contains('shd-folds')
              ? 'parametres'
              : '?',
      ),
    );
    const gaps = await lien.evaluate((el) => {
      const kids = [...el.querySelector('.shl-secs').children];
      return kids
        .slice(1)
        .map((k, i) => Math.round(k.getBoundingClientRect().top - kids[i].getBoundingClientRect().bottom));
    });
    ok(
      order.join() === 'lien,acces,parametres' && gaps.every((g) => g === 24),
      `${tag} · ordre lien, accès, réglages repliés (SH-01, N-03) ; 24 px entre sections (${order.join()} ; ${gaps.join()})`,
    );
    const label = await lien.locator('.shl-label').boundingBox();
    const field = await lien.locator('#sh-pub').boundingBox();
    ok(
      (await lien.locator('.shl-label').innerText()) === 'Lien de la démo' &&
        Math.round(field.y - (label.y + label.height)) === 8,
      `${tag} · « Lien de la démo », libellé → champ à 8 px (${Math.round(field.y - (label.y + label.height))})`,
    );
    ok(
      (await page.locator('.shd-top .shd-access').count()) === 0,
      `${tag} · pas de pastille d’accès en en-tête`,
    );

    // Envoi : trois boutons icône
    const acts = lien.getByRole('group', { name: 'Partager ailleurs' });
    const btns = acts.locator('.fd-btn--icon');
    const boxes = [];
    for (let i = 0; i < 3; i++) boxes.push(r(await btns.nth(i).boundingBox()));
    const champ = r(await lien.locator('#sh-pub').boundingBox());
    // SH-01 : « Copier le lien » en bouton principal sous le champ, puis l'envoi en icônes
    const copy = r(await lien.getByRole('button', { name: 'Copier le lien', exact: true }).boundingBox());
    const ouvrir = r(
      await lien.getByRole('link', { name: 'Ouvrir la démo dans un nouvel onglet' }).boundingBox(),
    );
    const mesures = JSON.stringify([champ, ouvrir, copy, ...boxes]);
    ok(
      (await btns.count()) === 3 &&
        [ouvrir, ...boxes].every((x) => x.w === 40 && x.h === 40) &&
        copy.h === 40 &&
        boxes[1].x - (boxes[0].x + 40) === 8 &&
        boxes[2].x - (boxes[1].x + 40) === 8 &&
        boxes.every((x) => x.y === boxes[0].y) &&
        (await acts.innerText()).trim() === '',
      `${tag} · « Copier le lien » et 3 envois en icônes de 40 px, 8 px entre eux (${mesures})`,
    );
    if (w > 600)
      ok(
        copy.x === champ.x &&
          copy.y - (champ.y + champ.h) === 12 &&
          ouvrir.y === champ.y &&
          boxes[0].y === copy.y &&
          boxes[0].x - (copy.x + copy.w) === 8,
        `${tag} · « Ouvrir » à côté du champ ; « Copier le lien » et les envois 12 px dessous`,
      );
    else
      ok(
        champ.w === w - 32 &&
          ouvrir.x === champ.x &&
          ouvrir.y - (champ.y + champ.h) === 8 &&
          copy.y === ouvrir.y &&
          copy.x - (ouvrir.x + 40) === 8 &&
          // Les envois suivent sur la même ligne s'ils tiennent, sinon dessous
          (w === 390
            ? boxes[0].y === copy.y && boxes[0].x - (copy.x + copy.w) === 8
            : boxes[0].x === champ.x && boxes[0].y - (copy.y + 40) === 8),
        `${tag} · champ sur toute la ligne, « Ouvrir », « Copier le lien » et les envois dessous`,
      );
    const names = await btns.evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
    ok(
      names.join('|') === 'Envoyer par e‑mail|Envoyer par message|Télécharger le QR code (PNG)',
      `${tag} · noms accessibles (${names.join(' | ')})`,
    );
    // SH-02 : l'adresse entière se lit dans l'infobulle du champ, sans dépasser
    await lien.locator('#sh-pub').hover();
    await page.locator('.fd-tooltip', { hasText: DEMO }).waitFor();
    ok(
      await page.locator('.fd-tooltip').evaluate((t) => {
        const texte = document.createRange();
        texte.selectNodeContents(t);
        const [dedans, cadre] = [texte.getBoundingClientRect(), t.getBoundingClientRect()];
        return dedans.left >= cadre.left && dedans.right <= cadre.right && dedans.bottom <= cadre.bottom;
      }),
      `${tag} · infobulle du champ : l’adresse entière tient dedans`,
    );
    // Infobulle au survol, puis au focus
    await btns.nth(0).hover();
    await page.locator('.fd-tooltip').waitFor();
    ok(
      (await page.locator('.fd-tooltip').innerText()) === 'Envoyer par e‑mail' && (await tipSeen(page)),
      `${tag} · infobulle au survol, visible par-dessus la fenêtre`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/partager-lien-infobulle-${tag}${sfx}.png` });
    await page.mouse.move(2, 2);
    await btns.nth(0).focus();
    await page.keyboard.press('Tab');
    await page.waitForFunction(
      () => document.querySelector('.fd-tooltip')?.textContent === 'Envoyer par message',
    );
    ok(await tipSeen(page), `${tag} · infobulle au focus (« Envoyer par message »), visible`);
    // QR code en PNG
    const dl = page.waitForEvent('download');
    await btns.nth(2).click();
    const file = await dl;
    ok(
      /\.png$/.test(file.suggestedFilename()),
      `${tag} · QR code téléchargé en PNG (${file.suggestedFilename()})`,
    );

    // Adresse personnalisée
    // SH-02 : un seul champ pour le nom, pleine largeur, sans débordement
    await lien.getByRole('button', { name: 'Personnaliser l’adresse' }).click();
    const slug = await lien.locator('#sh-slug').boundingBox();
    const sec = await lien.locator('.shl-sec', { has: page.locator('#sh-slug') }).boundingBox();
    ok(
      Math.round(slug.height) === 40 && Math.round(slug.width) === Math.round(sec.width),
      `${tag} · « Nom dans l’adresse » : un seul champ de 40 px, pleine largeur (${Math.round(slug.width)})`,
    );
    // SH-02 : lien raccourci au milieu, entier dans l'infobulle, le nom accessible et la copie
    const pub = lien.locator('#sh-pub');
    const entier = await pub.getAttribute('data-tip');
    ok(
      /^[^/]+\/#\/d\/0b5c1f…0001$/.test(await pub.inputValue()) &&
        entier.endsWith(`/#/d/${DEMO}`) &&
        (await pub.getAttribute('aria-label')) === `Lien de la démo\u00a0: ${entier}` &&
        (await pub.evaluate((el) => el.scrollWidth <= el.clientWidth)),
      `${tag} · lien raccourci, visible en entier dans le champ (${await pub.inputValue()})`,
    );
    await pub.click();
    await page.keyboard.press('Control+C');
    ok(
      (await page.evaluate(() => navigator.clipboard.readText())) === entier,
      `${tag} · Ctrl + C dans le champ copie le lien entier`,
    );
    // Bandeau d'accès : bouton à 1440, lien sous l'aide à 390
    const btnVis = await lien.locator('.shl-access__btn').isVisible();
    const linkVis = await lien.locator('.shl-access__link').isVisible();
    ok(
      w > 600 ? btnVis && !linkVis : !btnVis && linkVis,
      `${tag} · « Changer l’accès » en ${w > 600 ? 'bouton' : 'lien sous l’aide'}`,
    );
    const lines = await lien
      .locator('.shl-access')
      .evaluate((el) => Math.round(el.getBoundingClientRect().height));
    if (w <= 600) ok(lines <= 96, `${tag} · bandeau d’accès en 3 lignes au plus (${lines} px)`);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    ok(scroll, `${tag} · aucun débordement horizontal`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/partager-lien-${tag}${sfx}.png` });
    const bad = (
      await new AxeBuilder({ page })
        .include('#sh-panel-link')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations.map((v) => v.id);
    ok(bad.length === 0, `${tag} · axe (${bad.join(', ')})`);

    // Envoi impossible : accès « Sur invitation »
    state.tables.demo_access = [{ demo_id: DEMO, mode: 'invite', ask_email: false, domains: [] }];
    await page.reload();
    await lien.locator('#sh-pub').waitFor();
    await page.waitForTimeout(400);
    const off = await btns.evaluateAll((l) => l.map((x) => x.getAttribute('aria-disabled')));
    await btns.nth(1).hover();
    await page.locator('.fd-tooltip').waitFor();
    ok(
      off.every((x) => x === 'true') &&
        (await page.locator('.fd-tooltip').innerText()) ===
          'Accès sur invitation\u00a0: invitez les personnes depuis Accès.' &&
        (await tipSeen(page)),
      `${tag} · « Sur invitation » : envoi grisé (aria-disabled), raison visible dans l’infobulle`,
    );
    ok(errors.length === 0, `${tag} · aucune erreur JS (${errors.join(' | ')})`);
    await ctx.close();
  }
  // Démo dépubliée : raison « Publiez la démo pour envoyer son lien. »
  {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const page = await ctx.newPage();
    const state = seed();
    seedExport(state, { steps: 3 });
    state.tables.demos.find((d) => d.id === DEMO).status = 'draft';
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/share?tab=link`);
    const btns = page.locator('#sh-panel-link .shl-acts .fd-btn--icon');
    await btns.first().waitFor();
    await page.waitForTimeout(400);
    await btns.nth(0).hover();
    await page.locator('.fd-tooltip').waitFor();
    ok(
      (await btns.first().getAttribute('aria-disabled')) === 'true' &&
        (await page.locator('.fd-tooltip').innerText()) === 'Publiez la démo pour envoyer son lien.' &&
        (await tipSeen(page)),
      'non publiée : envoi grisé, « Publiez la démo pour envoyer son lien. » visible',
    );
    await ctx.close();
  }
  await b.close();
})();
