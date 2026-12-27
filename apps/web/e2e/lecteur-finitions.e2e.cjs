/**
 * LECT-01 (docs/ux/specs/lect-01-lecteur.md) : finitions du lecteur public pour l'apprenant.
 *  §1 <html lang> = langue de l'interface (démo, porte, Centre, page publique) ; contenu d'une autre langue marqué.
 *  §2 écran de fin : Échap et « Revoir la dernière étape » le ferment (focus sur « Terminer ») ; tabulation enfermée.
 *  §3 bon mot de passe : focus sur le titre de la démo, le Tab suivant mène à l'en-tête.
 *  §4 D23 : tout reste en français, même avec un navigateur anglais (Centre, capture, page publique).
 *  §5 carte de formation : barre non lue, plus de « (s) ».   §6 porte : essais restants dans l'alerte et la description.
 *  §7 porte en sombre : couleurs sombres, axe vert.          §8 page publique sans titre de fin : titre de repli.
 *  §9 annonce d'étape dans main. Sans débordement horizontal à 390 px.
 * Faux serveur par interception, données fictives. Usage : node e2e/lecteur-finitions.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const fs = require('fs');
const path = require('path');
const { centerFixture } = require('./center-data.cjs');
const base = require('./player-maquette.cjs');
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
// Mêmes règles que a11y.e2e (WCAG 2.x A et AA)
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plain = (s) =>
  String(s ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const json = (body) => ({ contentType: 'application/json', body: JSON.stringify(body), headers: cors });
// Démo de 3 étapes, sans formulaire ni quiz ni appel à l'action
const manifest = (locale = 'fr') => ({
  ...base,
  locale,
  forms: [],
  quiz: null,
  cta: null,
  steps: base.steps.slice(0, 3).map((s) => ({ ...s, formId: undefined })),
});

(async () => {
  const b = await chromium.launch();
  const errors = [];
  async function page(locale, viewport = { width: 1440, height: 900 }) {
    const ctx = await b.newContext({ viewport, locale });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, body: '{}', headers: cors }));
    await p.route('**/assets/a.webp', (r) =>
      r.fulfill({ contentType: 'image/png', body: fs.readFileSync(path.join(__dirname, 'fixture.png')) }),
    );
    return p;
  }
  async function demo(locale, m, hash = '') {
    const p = await page(locale);
    await p.route('**/rest/v1/rpc/**', (r) => r.fulfill(json(null)));
    await p.route('**/functions/v1/open-demo', (r) => r.fulfill(json({ status: 'ok', manifest: m })));
    await p.goto(`${PLAYER}/#/d/${m.demoId}${hash}`);
    await p.locator('.p-img').first().waitFor();
    return p;
  }
  const lang = (p) => p.evaluate(() => document.documentElement.lang);
  const noOverflow = (p) =>
    p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const focused = (p) => p.evaluate(() => (document.activeElement?.textContent ?? '').trim());
  /**
   * Va à la dernière des 3 étapes au clavier, puis « Terminer ». Après chaque flèche, on attend l'étape suivante
   * (alternative de la capture « … 2 sur 3 … ») au lieu d'un délai fixe : une flèche ignorée échoue tout de suite,
   * avec l'état observé (dette du 17/12, « Terminer » parfois absent en CI), au lieu d'attendre 30 s.
   */
  async function toLastAndFinish(p) {
    for (const n of [2, 3]) {
      await p.keyboard.press('ArrowRight');
      const at = p.locator(`.p-img[alt*=" ${n} "]`).first();
      try {
        await at.waitFor({ timeout: 5000 });
      } catch {
        const seen = await p.evaluate(() => ({
          alt: document.querySelector('.p-img')?.getAttribute('alt'),
          focus: document.activeElement?.outerHTML.slice(0, 120),
          url: location.href,
        }));
        throw new Error(`flèche droite sans effet, étape ${n} attendue : ${JSON.stringify(seen)}`);
      }
    }
    await p.getByRole('button', { name: /^(Terminer|Finish)$/ }).click();
    await p.locator('.p-end').waitFor();
  }

  // ===== §1, §2, §4, §9 : démo en français =====
  {
    const p = await demo('fr-FR', manifest('fr'));
    ok((await lang(p)) === 'fr', `§1 FR : <html lang="fr"> (${await lang(p)})`);
    ok(
      (await p.locator('main [aria-live="polite"][aria-atomic="true"]').count()) === 1,
      '§9 : annonce dans main',
    );
    await toLastAndFinish(p);
    const dlg = p.locator('.p-end');
    const names = (await dlg.getByRole('button').allInnerTexts()).map(plain);
    ok(
      JSON.stringify(names) === JSON.stringify(['Recommencer', 'Revoir la dernière étape']),
      `§2 : « Recommencer » puis « Revoir la dernière étape » (${JSON.stringify(names)})`,
    );
    await p.waitForTimeout(200);
    const order = [plain(await focused(p))];
    for (let i = 0; i < 2; i++) {
      await p.keyboard.press('Tab');
      order.push(plain(await focused(p)));
    }
    ok(
      JSON.stringify(order) === JSON.stringify(['Recommencer', 'Revoir la dernière étape', 'Recommencer']),
      `§2 : tabulation enfermée dans l'écran de fin (${JSON.stringify(order)})`,
    );
    const axe = await new AxeBuilder({ page: p }).withTags(TAGS).analyze();
    ok(
      axe.violations.length === 0,
      `axe, écran de fin (${axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' ; ')}`).join(', ')})`,
    );
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    ok(
      (await p.locator('.p-end').count()) === 0 && plain(await focused(p)) === 'Terminer',
      `§2 : Échap ferme l'écran, focus sur « Terminer » (« ${plain(await focused(p))} »)`,
    );
    ok(
      plain(await p.locator('main [aria-live="polite"]').textContent()).startsWith('Étape 3'),
      '§2 : on reste sur la dernière étape',
    );
    await p.getByRole('button', { name: 'Terminer' }).click();
    await p.locator('.p-end').getByRole('button', { name: 'Revoir la dernière étape' }).click();
    await p.waitForTimeout(300);
    ok(
      (await p.locator('.p-end').count()) === 0 && plain(await focused(p)) === 'Terminer',
      '§2 : le lien « Revoir la dernière étape » fait de même',
    );
    const alt = plain(await p.locator('.p-img').first().getAttribute('alt'));
    ok(
      alt === 'Capture de l’écran, étape 3 sur 3 : Étape 3',
      `§4 FR : alternative de la capture (« ${alt} »)`,
    );
    await p.close();
  }

  // ===== §1, §4 : démo en anglais, navigateur anglais : interface en français (D23, r118) =====
  {
    const p = await demo('en-GB', manifest('en'));
    ok(
      (await lang(p)) === 'fr' && (await p.locator('h1.p-title').getAttribute('lang')) === 'en',
      `§1 D23 : interface en français (<html lang="${await lang(p)}">), titre anglais marqué lang="en"`,
    );
    await toLastAndFinish(p);
    ok(
      (await p.locator('.p-end').getByRole('button', { name: 'Revoir la dernière étape' }).count()) === 1,
      '§2 D23 : « Revoir la dernière étape » même avec un navigateur anglais',
    );
    await p.keyboard.press('Escape');
    const alt = plain(await p.locator('.p-img').first().getAttribute('alt'));
    ok(
      alt === 'Capture de l’écran, étape 3 sur 3 : Étape 3',
      `§4 D23 : alternative de la capture en français (« ${alt} »)`,
    );
    await p.close();
    const q = await demo('en-GB', manifest('en'), '?lang=fr');
    ok(
      (await lang(q)) === 'fr' && (await q.locator('h1.p-title').getAttribute('lang')) === 'en',
      '§1 : interface en français (?lang=fr), titre de la démo anglaise marqué lang="en"',
    );
    await q.close();
  }

  // ===== Dette du 17/12 : flèche droite dès que la capture apparaît (écouteur posé avant l'affichage) =====
  {
    const p = await page('fr-FR');
    await p.route('**/rest/v1/rpc/**', (r) => r.fulfill(json(null)));
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill(json({ status: 'ok', manifest: manifest('fr') })),
    );
    await p.goto(`${PLAYER}/#/d/${manifest('fr').demoId}`);
    // Aucune attente entre l'apparition de la capture et la touche
    await p.locator('.p-img').first().waitFor();
    await p.keyboard.press('ArrowRight');
    const moved = await p
      .locator('.p-img[alt*=" 2 "]')
      .first()
      .waitFor({ timeout: 5000 })
      .then(
        () => true,
        () => false,
      );
    ok(moved, 'flèche droite appuyée dès l’apparition de la capture : étape 2');
    await p.close();
  }

  // ===== §2 : fin d'un module ouvert depuis le Centre =====
  {
    const p = await demo('fr-FR', manifest('fr'), '?c=ml-exemple&f=00000000-0000-4000-8000-0000000000f1');
    await toLastAndFinish(p);
    const link = p.locator('.p-end').getByRole('button', { name: 'Revoir la dernière étape' });
    ok((await link.count()) === 1, '§2 Centre : lien « Revoir la dernière étape » présent');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    ok((await p.locator('.p-end').count()) === 0, '§2 Centre : Échap ferme la fin du module');
    await p.close();
  }

  // ===== §3, §6, §7 : porte (mot de passe), en clair puis en sombre =====
  for (const scheme of ['light', 'dark']) {
    for (const width of [1440, 390]) {
      const p = await page('fr-FR', { width, height: width < 768 ? 844 : 900 });
      await p.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await p.route('**/rest/v1/rpc/**', (r) => r.fulfill(json(null)));
      await p.route('**/functions/v1/open-demo', (r) => {
        const pw = JSON.parse(r.request().postData() || '{}').password;
        if (!pw)
          return r.fulfill(json({ status: 'password_required', title: 'Démo protégée', workspace: 'Acme' }));
        if (pw !== 'bon-mot') return r.fulfill(json({ status: 'password_wrong', remaining: 4 }));
        return r.fulfill(json({ status: 'ok', manifest: manifest('fr') }));
      });
      await p.goto(`${PLAYER}/#/d/${base.demoId}`);
      const field = p.getByRole('textbox', { name: 'Mot de passe' });
      await field.waitFor();
      const tag = `${scheme}, ${width} px`;
      ok((await lang(p)) === 'fr', `§1 porte (${tag}) : <html lang="fr">`);
      await field.fill('faux');
      await field.press('Enter');
      await p.locator('#p-gate-err').waitFor();
      const desc = await field.evaluate((el) =>
        (el.getAttribute('aria-describedby') || '')
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' '),
      );
      ok(
        /incorrect/i.test(plain(desc)) && plain(desc).includes('Il vous reste 4 essais.'),
        `§6 (${tag}) : champ décrit par l'erreur et les essais restants (« ${plain(desc)} »)`,
      );
      ok(
        plain(await p.getByRole('alert').first().textContent()).includes('Il vous reste 4 essais.'),
        `§6 (${tag}) : l'alerte dit aussi les essais restants`,
      );
      if (scheme === 'dark') {
        const bg = await p.locator('.p-gate').evaluate((el) => getComputedStyle(el).backgroundColor);
        const shot = await p.locator('.p-sys-shot').evaluate((el) => getComputedStyle(el).backgroundColor);
        ok(
          bg === 'rgb(21, 25, 31)' && shot === 'rgb(11, 13, 16)',
          `§7 (${tag}) : carte et aplat sombres (${bg}, ${shot})`,
        );
      }
      const axe = await new AxeBuilder({ page: p }).withTags(TAGS).analyze();
      ok(
        axe.violations.length === 0,
        `axe, porte (${tag}) (${axe.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' ; ')}`).join(', ')})`,
      );
      ok(await noOverflow(p), `porte (${tag}) : pas de débordement horizontal`);
      await field.fill('bon-mot');
      await field.press('Enter');
      await p.locator('.p-img').first().waitFor();
      await p.waitForTimeout(300);
      const isTitle = await p.evaluate(() => document.activeElement?.matches('h1.p-title') ?? false);
      ok(isTitle, `§3 (${tag}) : focus sur le titre de la démo après le bon mot de passe`);
      await p.keyboard.press('Tab');
      const inHeader = await p.evaluate(() => !!document.activeElement?.closest('header.p-top'));
      ok(inHeader, `§3 (${tag}) : le Tab suivant mène à l'en-tête`);
      await p.close();
    }
  }

  // ===== §1, §4, §5 : Centre, navigateur anglais puis français : toujours en français (D23) =====
  for (const loc of ['en-GB', 'fr-FR']) {
    const p = await page(loc);
    await p.route('**/functions/v1/open-center', (r) => r.fulfill(json(centerFixture({}))));
    await p.goto(`${PLAYER}/#/c/ml-exemple`);
    await p.locator('h1').waitFor();
    await p.waitForTimeout(600);
    const text = plain(await p.locator('body').innerText());
    const en = loc === 'en-GB';
    ok((await lang(p)) === 'fr', `§1 Centre ${loc} : <html lang="fr"> (D23)`);
    ok(
      text.includes('1 module sur 4 validé') && (!en || !text.includes('modules validated')),
      `§4 Centre ${loc} : « 1 module sur 4 validé », rien en anglais`,
    );
    const card = p.locator('a.fc--path').first();
    const name = plain(await card.evaluate((el) => el.textContent));
    ok(
      (await card.locator('.fc-bar').getAttribute('aria-hidden')) === 'true' && !name.includes('(s)'),
      `§5 ${loc} : barre de la carte non lue, nom sans « (s) »`,
    );
    const axe = await new AxeBuilder({ page: p }).withTags(TAGS).analyze();
    ok(axe.violations.length === 0, `axe, Centre ${loc} (${axe.violations.map((v) => v.id).join(', ')})`);
    await p.close();
  }

  // ===== §1, §8 : page publique, sans titre de fin puis avec =====
  const info = (endTitle, prive = false) => ({
    protected: prive,
    demoId: base.demoId,
    title: 'Créer une fiche usager',
    description: 'Démo fictive.',
    cta: { label: 'Demander un accès', url: 'https://acme.example/acces' },
    endTitle,
    endBody: endTitle ? 'Texte de fin.' : '',
    style: 'light',
    indexable: false,
    steps: 3,
    updatedAt: '2026-12-01T10:00:00Z',
    workspace: 'Acme',
    privacyUrl: null,
    a11y: 'non_evalue',
    a11yUrl: null,
    related: [],
  });
  for (const [loc, endTitle, want] of [
    ['fr-FR', '', 'Aller plus loin'],
    ['en-GB', '', 'Aller plus loin'],
    ['fr-FR', 'Votre accès en un clic', 'Votre accès en un clic'],
  ]) {
    const p = await page(loc);
    await p.route('**/rest/v1/rpc/**', (r) =>
      r.fulfill(json(r.request().url().endsWith('/public_page') ? info(endTitle) : null)),
    );
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill(json({ status: 'ok', manifest: manifest('fr') })),
    );
    await p.goto(`${PLAYER}/#/p/${base.demoId}`);
    const h2 = p.locator('.pp-action h2');
    await h2.waitFor();
    ok(plain(await h2.textContent()) === want, `§8 ${loc} : titre du bloc final « ${want} »`);
    ok(
      plain(await p.locator('.pp-action a').textContent()).includes('Demander un accès'),
      `§8 ${loc} : le bouton garde le libellé de l'appel à l'action`,
    );
    if (!endTitle) ok((await lang(p)) === 'fr', `§1 page publique ${loc} : <html lang="fr"> (D23)`);
    await p.close();
  }

  // Accès protégé : pas de rubrique de fin, ni titre ni bouton ; l'appel à l'action reste en haut de la page
  {
    const p = await page('fr-FR');
    await p.route('**/rest/v1/rpc/**', (r) =>
      r.fulfill(json(r.request().url().endsWith('/public_page') ? info('', true) : null)),
    );
    await p.route('**/functions/v1/open-demo', (r) => r.fulfill(json({ status: 'password_required' })));
    await p.goto(`${PLAYER}/#/p/${base.demoId}`);
    await p.locator('.pp-cta').waitFor();
    ok(
      (await p.locator('.pp-action').count()) === 0 &&
        !(await p.locator('body').innerText()).includes('Aller plus loin'),
      'accès protégé : aucune rubrique de fin sur la page publique',
    );
    await p.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
