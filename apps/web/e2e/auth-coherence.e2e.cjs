/**
 * Pages de connexion : mêmes composants partout (revue de l'interface du 31/12, L1-01, L1-02, L1-05, L1-06).
 *  - bouton principal, libellés et champ d'adresse identiques sur Connexion, Inscription, Mot de passe oublié et Nouveau
 *    mot de passe, et un vrai écart sous le titre ;
 *  - Mot de passe oublié : retour « Connexion » au-dessus du titre ;
 *  - titres équilibrés ; invitation non valable : lien aligné sur la colonne.
 * Clair et sombre, 1440 et 390 px. Données fictives. Usage : [SHOTS_DIR=…] node e2e/auth-coherence.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const PAGES = [
  ['Connexion', 'login', true],
  ['Inscription', 'signup', true],
  ['Mot de passe oublié', 'forgot-password', true],
  ['Nouveau mot de passe', 'reset-password', false],
];

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  for (const scheme of ['light', 'dark'])
    for (const width of [1440, 390]) {
      const ou = `${width} px, ${scheme === 'dark' ? 'sombre' : 'clair'}`;
      const ouvre = async (route, signedOut) => {
        const page = await (
          await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' }, scheme)
        ).newPage();
        page.on('pageerror', (e) => errors.push(e.message));
        const s = seed();
        if (signedOut) s.signedOut = true;
        await install(page, s);
        await page.goto(`${APP}/#/${route}`);
        await page.locator('.auth-form h1').waitFor();
        await page.evaluate(() => document.fonts.ready);
        if (SHOTS)
          await page.screenshot({ path: `${SHOTS}/auth-${route.split('/')[0]}-${width}-${scheme}.png` });
        return page;
      };
      const adresses = [];
      for (const [nom, route, signedOut] of PAGES) {
        const page = await ouvre(route, signedOut);
        await page.locator('.auth-submit').waitFor();
        const m = await page.evaluate(() => {
          const form = document.querySelector('.auth-form form');
          const btn = form.querySelector('[type="submit"]');
          const cs = getComputedStyle(btn);
          const h1 = document.querySelector('.auth-form h1');
          const tete = document.querySelector('.auth-sub') ?? h1;
          const labels = [...form.querySelectorAll('.field label')];
          const mail = form.querySelector('#email');
          return {
            bouton: `${Math.round(btn.getBoundingClientRect().height)} ${cs.fontSize}/${cs.fontWeight}`,
            icones: btn.querySelectorAll('svg').length,
            labels: [
              ...new Set(
                labels.map((l) => `${getComputedStyle(l).fontSize}/${getComputedStyle(l).fontWeight}`),
              ),
            ],
            ecart: labels[0].getBoundingClientRect().top - tete.getBoundingClientRect().bottom,
            adresse: mail && `${form.querySelector('label[for="email"]').textContent}|${mail.placeholder}`,
            theme: document.documentElement.dataset.theme,
            titre: getComputedStyle(h1).textWrapStyle || getComputedStyle(h1).textWrap,
            debord: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        if (m.adresse) adresses.push(m.adresse);
        ok(m.theme === scheme, `${nom}, ${ou} : le bon thème est affiché`);
        ok(
          m.bouton === '48 16px/600' && m.icones === 0,
          `${nom}, ${ou} : bouton de 48 px, 16 px/600, sans icône (${m.bouton}, ${m.icones})`,
        );
        ok(m.labels.join() === '13px/500', `${nom}, ${ou} : libellés en 13 px/500 (${m.labels})`);
        ok(m.ecart >= 16, `${nom}, ${ou} : ${Math.round(m.ecart)} px au moins entre l’en-tête et le champ`);
        ok(/balance/.test(m.titre), `${nom}, ${ou} : titre équilibré (${m.titre})`);
        ok(m.debord <= 0, `${nom}, ${ou} : pas de défilement horizontal`);
        if (route.endsWith('password')) {
          const axe = await new AxeBuilder({ page })
            .include('.auth-form')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
            .analyze();
          ok(
            !axe.violations.length,
            `${nom}, ${ou}, axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`,
          );
        }
        if (route === 'forgot-password') {
          const retour = page.getByRole('link', { name: 'Retour à la connexion', exact: true });
          const [r, h] = [await retour.boundingBox(), await page.locator('h1').boundingBox()];
          ok(
            (await retour.innerText()).trim() === 'Connexion' && r.y + r.height <= h.y,
            `${nom}, ${ou} : « Connexion » au-dessus du titre`,
          );
          ok((await page.locator('.auth-foot').count()) === 0, `${nom}, ${ou} : plus de lien en bas`);
          // Champ vide : le même message que sur Connexion, rien n'est envoyé
          await page.locator('.auth-submit').click();
          ok(
            (await page.locator('#email-error').count()) === 1 &&
              (await page.locator('#email').getAttribute('aria-invalid')) === 'true' &&
              (await page.locator('.auth-form .alert').count()) === 0,
            `${nom}, ${ou} : adresse vide, l’erreur est sous le champ`,
          );
          await page.locator('#email').fill('camille@acme.example');
          await page.locator('.auth-submit').click();
          await page.locator('.auth-form .alert-success').waitFor();
          ok(true, `${nom}, ${ou} : l’envoi est confirmé dans la page`);
          await retour.click();
          await page.waitForURL((u) => u.hash === '#/login');
          ok(true, `${nom}, ${ou} : « Connexion » ramène à la connexion`);
        }
        if (route === 'reset-password')
          ok(
            (await page.locator('.auth-sub').innerText()) ===
              'Choisissez un mot de passe que vous n’utilisez pas ailleurs.',
            `${nom}, ${ou} : sous-titre`,
          );
        await page.context().close();
      }
      ok(
        adresses.length === 3 &&
          new Set(adresses).size === 1 &&
          adresses[0].replace('\u2011', '-') === 'Adresse e-mail professionnelle|nom@entreprise.example',
        `${ou} : même libellé et même exemple d’adresse sur les trois pages (${[...new Set(adresses)].join(' ; ')})`,
      );

      // Invitation non valable
      const page = await ouvre('invite/00000000-0000-4000-8000-0000000000ff', true);
      const lien = page.getByRole('link', { name: 'Retour à l’accueil' });
      await lien.waitFor();
      const g = await page.evaluate(() => {
        const h1 = document.querySelector('.auth-form h1');
        const gauche = (el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return r.getBoundingClientRect().left;
        };
        return {
          h1: gauche(h1),
          lien: gauche(document.querySelector('.inv-back a')),
          titre: getComputedStyle(h1).textWrapStyle || getComputedStyle(h1).textWrap,
        };
      });
      ok(
        Math.abs(g.h1 - g.lien) <= 1,
        `Invitation non valable, ${ou} : lien aligné sur le titre (${g.lien}, ${g.h1})`,
      );
      ok(/balance/.test(g.titre), `Invitation non valable, ${ou} : titre équilibré`);
      await page.context().close();
    }
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
