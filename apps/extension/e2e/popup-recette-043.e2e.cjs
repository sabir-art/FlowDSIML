/**
 * Recette UX de la 0.4.3 (docs/ux/audit/recette-ext-043-2026-12-24), contre le faux Supabase.
 *  1. Connexion (EXT-043-01) : « Mot de passe oublié ? » ouvre la page de l'app dans un nouvel onglet ; la
 *     marche à suivre pour un compte créé avec Google, avec le lien « Ouvrir mon profil ».
 *  2. Adresse non confirmée (EXT-043-02) : « Renvoyer l'e-mail de confirmation » demande l'envoi au serveur,
 *     le bandeau dit « E-mail renvoyé à c•••@•••.example. », le bouton est désactivé ; l'adresse n'est
 *     jamais affichée en entier.
 *  3. « Rédaction automatique » (EXT-043-03) : encadré neutre (fond de surface, filet), pastille « IA ».
 *  4. « Vérification avant l’envoi » (EXT-043-04) : info-bulle et nom accessible.
 *  5. « Cadre par défaut » (EXT-043-06) : absent des Réglages, qui renvoient à la vue du mode ; présent dans
 *     la vue Captures d'écran.
 * Les réponses du serveur sont remplacées par le test. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  // Adresse de l'app de CETTE construction (elle change d'une construction de test à l'autre) : celle du manifeste
  const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  const APP = manifest.externally_connectable.matches[0].replace(/\/\*$/, '');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 360, height: 600 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const site = await ctx.newPage();
  await site.goto('http://localhost:54400/page');
  const popup = await ctx.newPage();
  // « ?connect=0 » : le popup tel qu'il est livré tant que la page de l'app n'existe pas (ligne Google affichée)
  await popup.goto(`chrome-extension://${extId}/popup.html?connect=0`);
  await popup.waitForSelector('#login:not([hidden])');

  // 1. Connexion : issues sans mot de passe
  const lien = (id) =>
    popup.locator(id).evaluate((a) => ({
      texte: a.textContent.trim(),
      href: a.href,
      cible: a.target,
      rel: a.rel,
      vu: a.getBoundingClientRect().height > 0,
    }));
  const oubli = await lien('#forgot-link');
  ok(
    oubli.vu && oubli.texte === 'Mot de passe oublié\u202f?' && oubli.href === `${APP}/#/forgot-password`,
    `« Mot de passe oublié ? » mène à la page de l’app (${JSON.stringify(oubli)})`,
  );
  ok(
    await popup.locator('#connect-app').isHidden(),
    'sans la page de l’app : pas de bouton « Se connecter avec TutoClick »',
  );
  // EXT-044-01 : sans le bouton de l'app, « Se connecter » reste le bouton principal de la vue
  const principal = await popup.evaluate(() => {
    const f = document.querySelector('button[form="login"]');
    return f.classList.contains('btn-primary') && f.textContent.trim() === 'Se connecter';
  });
  ok(
    principal,
    'sans le bouton « Se connecter avec TutoClick » : « Se connecter » reste le bouton principal',
  );
  ok(oubli.cible === '_blank' && /noopener/.test(oubli.rel), 'il s’ouvre dans un nouvel onglet');
  const profil = await lien('#profile-link');
  const phrase = (await popup.locator('#profile-link').locator('xpath=..').innerText()).replace(/\s+/g, ' ');
  ok(
    /Inscrit avec Google.\? Définissez un mot de passe dans TutoClick › Profil, puis connectez-vous ici\./.test(
      phrase,
    ),
    `marche à suivre pour un compte Google (${phrase})`,
  );
  ok(
    profil.vu && profil.texte === 'Ouvrir mon profil' && profil.href === `${APP}/#/settings/profile`,
    `« Ouvrir mon profil » mène au profil de l’app (${JSON.stringify(profil)})`,
  );
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/043-connexion.png` });

  // 2. Adresse non confirmée : renvoyer l'e-mail
  await popup.route('**/auth/v1/token**', (r) =>
    r.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' }),
    }),
  );
  const renvois = [];
  await popup.route('**/auth/v1/resend**', (r) => {
    renvois.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'camille@acme.example');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#error:not([hidden])');
  const bouton = popup.locator('#error-resend');
  ok(
    (await bouton.isVisible()) &&
      (await bouton.innerText()).trim() === 'Renvoyer l’e\u2011mail de confirmation',
    'adresse non confirmée : le bandeau propose « Renvoyer l’e-mail de confirmation »',
  );
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/043-non-confirmee.png` });
  await bouton.click();
  await popup.waitForFunction(() => /renvoyé/.test(document.getElementById('error-text').textContent));
  const dit = (await popup.locator('#error-text').innerText()).trim();
  ok(
    renvois.length === 1 && renvois[0].email === 'camille@acme.example' && renvois[0].type === 'signup',
    `le serveur reçoit une demande de renvoi (${JSON.stringify(renvois)})`,
  );
  ok(dit === 'E\u2011mail renvoyé à c•••@•••.example.', `le bandeau le dit, adresse à demi masquée (${dit})`);
  ok(
    !(await popup.locator('#error').innerText()).includes('camille@'),
    'l’adresse n’est jamais affichée en entier',
  );
  const bandeau = await popup.locator('#error').evaluate((e) => ({
    ok: e.classList.contains('err--ok'),
    coche:
      getComputedStyle(e.querySelector('.err-yes')).display !== 'none' &&
      getComputedStyle(e.querySelector('.err-ko')).display === 'none',
    role: e.getAttribute('role'),
  }));
  ok(
    bandeau.ok && bandeau.coche && bandeau.role === 'status',
    `bonne nouvelle : bandeau vert, coche à la place du triangle, role=status (${JSON.stringify(bandeau)})`,
  );
  ok(await bouton.isDisabled(), 'le bouton est désactivé après l’envoi');
  await bouton.click({ force: true }).catch(() => undefined);
  ok(renvois.length === 1, 'un second clic n’envoie rien');
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/043-renvoye.png` });
  await popup.unroute('**/auth/v1/token**');

  // Connexion pour la suite
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');

  // 4. « Vérification avant l’envoi »
  const verifie = await popup.locator('#verified').evaluate((e) => ({
    titre: e.title,
    nom: e.getAttribute('aria-label'),
    focus: e.tabIndex,
  }));
  ok(
    verifie.titre === 'Avant chaque envoi, vous vérifiez les données repérées et vous pouvez les masquer.' &&
      verifie.nom === `Vérification avant l’envoi. ${verifie.titre}` &&
      verifie.focus === 0,
    `« Vérification avant l’envoi » : info-bulle et nom accessible (${JSON.stringify(verifie)})`,
  );

  // 3 et 5. Réglages
  await popup.click('#settings-btn');
  await popup.waitForSelector('#settings:not([hidden])');
  const reglages = await popup.evaluate(() => {
    const box = document.querySelector('.ai-box');
    const cs = getComputedStyle(box);
    const sonde = document.createElement('i');
    sonde.style.cssText = 'background:var(--fd-color-surface);border:1px solid var(--fd-color-border)';
    document.body.append(sonde);
    const ref = getComputedStyle(sonde);
    const out = {
      fond: cs.backgroundColor,
      surface: ref.backgroundColor,
      filet: cs.borderTopColor,
      bordure: ref.borderTopColor,
      largeur: cs.borderTopWidth,
      pastille: box.querySelector('.pill')?.textContent.trim(),
      cadreVu: document.getElementById('frame').getBoundingClientRect().height > 0,
      texte: document.getElementById('settings').innerText,
    };
    sonde.remove();
    return out;
  });
  ok(
    reglages.fond === reglages.surface && reglages.filet === reglages.bordure && reglages.largeur === '1px',
    `« Rédaction automatique » : fond de surface et filet, plus de rose (${reglages.fond}, ${reglages.filet})`,
  );
  ok(reglages.pastille === 'IA', `pastille « IA » à côté du titre (${reglages.pastille})`);
  ok(!reglages.cadreVu, '« Cadre par défaut » n’est plus dans les Réglages');
  ok(
    reglages.texte.includes('Le cadre se règle dans la vue Captures d’écran.'),
    'les Réglages renvoient à la vue du mode',
  );
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/043-reglages.png` });
  // Page capturable au premier plan : les modes s'ouvrent
  await site.bringToFront();
  await popup.reload();
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.waitForFunction(() => document.querySelectorAll('#modes .mode').length === 4);
  await popup.waitForTimeout(400);
  await popup.locator('#modes [data-mode=clicks]').click();
  await popup.waitForSelector('#mv-prefs #frame');
  ok(await popup.locator('#mv-prefs #frame').isVisible(), 'il se règle dans la vue Captures d’écran');
  ok(await popup.locator('#mv-ai .ai-box .pill').isVisible(), 'la pastille « IA » suit dans la vue du mode');
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/043-vue-captures.png` });
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
