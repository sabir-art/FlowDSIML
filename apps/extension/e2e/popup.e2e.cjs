/**
 * Popup de l'extension, L60 §1 « Que voulez-vous capturer ? », contre un faux Supabase (mock-supabase.cjs).
 *  - 360 px, hauteur du contenu (600 px au plus) ; en-tête (logo, aide, menu ⋯) ; pied (Réglages à gauche,
 *    « Vérification avant l’envoi » à droite, 12 px au-dessus et 16 px en bas) ;
 *  - 4 modes en lignes de 64 px (Captures d'écran, HTML, Vidéo, Sandbox) : retours 0.3.3 §2, un clic ouvre
 *    la vue du mode (← et nom, phrase et page, destination, réglages du mode, « Démarrer » pleine largeur) ;
 *    ← ou Échap revient à la liste, focus sur le mode quitté ;
 *  - dernier mode encadré, avec la touche Entrée, focus à l'ouverture : Entrée ouvre sa vue, focus sur
 *    « Démarrer », un second Entrée démarre ;
 *  - destination en une ligne (« Dans Acme · Nouvelle démo ») et « Changer » ;
 *  - Réglages : taille de l'onglet (Actuelle, 1440, Mobile), nouveaux onglets, micro, flouter, mémorisés ;
 *  - page impossible à capturer : les 4 lignes restent, désactivées ;
 *  - avertissement HTML une seule fois, dans le popup, avec le bouton « J’ai compris, démarrer la capture » ;
 *  - aucun contrôle natif (COMP-01).
 * Usage : voir capture.e2e.cjs. Passe sur les deux builds (avec ou sans l'outil de débogage).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const ui = require('./popup-ui.cjs');
const { version } = require('../package.json');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const SHOTS = process.env.SHOTS_DIR;
const NAMES = 'Captures d’écran | Page interactive | Vidéo | Sandbox';

// Recette r058 : le jeton --fd-shadow-focus (retiré avec FIELD-01) n'est plus utilisé dans l'extension
{
  const walk = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const left = walk(path.resolve(__dirname, '../entrypoints')).filter((f) =>
    fs.readFileSync(f, 'utf8').includes('--fd-shadow-focus'),
  );
  console.log(
    `${left.length ? 'NOT OK' : 'ok'} - plus de --fd-shadow-focus dans entrypoints (${left.join(', ')})`,
  );
  if (left.length) process.exitCode = 1;
}

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  for (const theme of ['light', 'dark']) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      colorScheme: theme,
      viewport: { width: 360, height: 600 },
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
    const soon = ![...(manifest.permissions || []), ...(manifest.optional_permissions || [])].includes(
      'debugger',
    );
    const errors = [];
    const tag = theme === 'dark' ? 'sombre' : 'clair';
    const shot = async (p, name) =>
      SHOTS && (await p.screenshot({ path: `${SHOTS}/popup-${name}-${tag}.png` }));

    const popup = await ctx.newPage();
    popup.on('pageerror', (e) => errors.push(e.message));
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await popup.waitForSelector('#login:not([hidden])');
    ok(
      // EXT-044-01 (recette UX 0.4.4) : avec « Se connecter avec TutoClick » affiché (construction de test), le
      // « Se connecter » du pied est en secondaire ; le bouton principal de la vue est celui de l'app
      (await popup.locator('#foot-login button[form="login"]').innerText()).trim() === 'Se connecter' &&
        !(await popup
          .locator('#foot-login button[form="login"]')
          .evaluate((b) => b.classList.contains('btn-primary'))) &&
        (await popup.locator('#connect-app.btn-primary').isVisible()) &&
        (await popup.locator('#open-settings, #logout').evaluateAll((els) => els.every((e) => e.hidden))),
      `${tag} · connexion : « Se connecter » dans le pied, en secondaire sous le bouton principal de l’app, menu sans réglages ni déconnexion`,
    );
    ok(
      (await popup.locator('#foot-login').evaluate((f) => getComputedStyle(f).padding)) === '12px 16px 16px',
      `${tag} · pied de la connexion : 12 px au-dessus, 16 px en bas`,
    );
    ok(await popup.locator('#settings-btn').isHidden(), `${tag} · connexion : pas d’engrenage`);
    // Revue des parcours (PX-02) : le premier popup, non connecté et non déplié, propose de créer un compte
    const px2 = await popup.evaluate(() => {
      const replie = document.getElementById('login-fields').getClientRects().length === 0;
      const lien = [...document.querySelectorAll('#login a')].find(
        (a) => a.getClientRects().length > 0 && a.textContent.trim() === 'Créer un compte',
      );
      return {
        replie,
        href: lien?.href ?? '',
        cible: lien?.target ?? '',
        phrase: lien?.parentElement.textContent.replace(/\s+/g, ' ').trim() ?? '',
      };
    });
    ok(
      px2.replie &&
        /\/#\/signup$/.test(px2.href) &&
        px2.cible === '_blank' &&
        /^Pas de compte/.test(px2.phrase),
      `${tag} · premier popup, formulaire replié : « Pas de compte ? Créer un compte », vers l’inscription de l’app (${JSON.stringify(px2)})`,
    );
    // Revue du 31/12 (X1-02) : même formulaire que la page de connexion de l'app
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    const lg = await popup.evaluate(() => {
      const b = document.querySelector('#foot-login button[form="login"]');
      const f = document.getElementById('foot-login');
      const cs = getComputedStyle(f);
      return {
        libelle: document.querySelector('label[for="email"]').textContent.trim(),
        exemple: document.getElementById('email').placeholder,
        bouton: Math.round(b.getBoundingClientRect().width),
        place: Math.round(f.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)),
        icone: !!b.querySelector('svg'),
      };
    });
    ok(
      lg.libelle === 'Adresse e\u2011mail professionnelle' &&
        lg.exemple === 'nom@entreprise.example' &&
        lg.bouton === lg.place &&
        lg.bouton > 200 &&
        !lg.icone,
      `${tag} · connexion : « Adresse e-mail professionnelle » avec son exemple, « Se connecter » sur toute la largeur, sans icône (${JSON.stringify(lg)})`,
    );
    await shot(popup, 'connexion');
    // Champ de mot de passe commun (composants.md §20.3, n° 13) : œil après frappe, comme dans l'app
    const pw = popup.locator('#password');
    const eye = popup.locator('.fd-pw__eye');
    const eyeOk0 =
      (await pw.evaluate((e) => !!e.closest('.fd-pw'))) &&
      (await eye.count()) === 1 &&
      !(await eye.isVisible());
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await pw.click();
    await pw.pressSequentially('Abcd-1234');
    const eyeOk1 =
      (await eye.isVisible()) && (await eye.getAttribute('aria-label')) === 'Afficher le mot de passe';
    await eye.click();
    const eyeOk2 =
      (await pw.getAttribute('type')) === 'text' &&
      (await eye.getAttribute('aria-pressed')) === 'true' &&
      (await eye.getAttribute('aria-label')) === 'Afficher le mot de passe' &&
      (await eye.getAttribute('title')) === 'Masquer le mot de passe';
    const eb = await eye.boundingBox();
    await shot(popup, 'connexion-oeil');
    await popup.locator('#email').focus();
    const eyeOk3 = (await pw.getAttribute('type')) === 'password';
    await pw.fill('');
    await pw.evaluate((e) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'Rempli-auto');
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const eyeOk4 = !(await eye.isVisible()) && (await pw.getAttribute('type')) === 'password';
    ok(
      eyeOk0 && eyeOk1 && eyeOk2 && eyeOk3 && eyeOk4 && Math.round(eb.width) === 32,
      `${tag} · connexion : œil commun (aucun avant la frappe ; nom fixe « Afficher », aria-pressed ; 32 px ; remasqué en quittant ; jamais sur un remplissage automatique) (${[eyeOk0, eyeOk1, eyeOk2, eyeOk3, eyeOk4, eb?.width]})`,
    );
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');

    // Le popup ouvert dans un onglet n'a pas de page à capturer : bandeau d'erreur, 4 lignes désactivées
    await popup.waitForSelector('#error:not([hidden])');
    ok(
      (await popup.locator('#error-title').innerText()) === 'Cette page ne peut pas être capturée' &&
        (await popup.locator('#error').getAttribute('role')) === 'alert',
      `${tag} · page impossible : bandeau role=alert`,
    );
    let m = await ui.modes(popup);
    ok(
      m.map((x) => x.name).join(' | ') === NAMES && m.every((x) => x.disabled),
      `${tag} · page impossible : les 4 lignes restent, désactivées (aria-disabled)`,
    );
    await shot(popup, 'erreur');

    // Titre, modes, accessibilité
    ok(
      (await popup.locator('#modes-t').innerText()) === 'Que voulez-vous capturer ?' &&
        (await popup
          .locator('#modes-t')
          .evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).fontWeight].join(' '))) ===
          '16px 600',
      `${tag} · titre « Que voulez-vous capturer ? » en 16 px demi-gras`,
    );
    ok(
      m.map((x) => x.label).join(' | ') ===
        // 0.4.26 : « Page interactive », et des sous-titres qui disent quand choisir le mode
        'Captures d’écran, Une image à chaque clic. Le plus simple pour un tutoriel pas à pas. | Page interactive, La vraie page, nette et cliquable. Pour montrer un écran dans le détail. | Vidéo, L’onglet filmé, avec votre voix. Pour une démonstration commentée. | Sandbox, Des pages à explorer librement, sans parcours imposé. Pour faire essayer le logiciel.',
      `${tag} · nom accessible « {mode}, {phrase} » (retours 0.3.3 §2 : sans « Démarrer : »)`,
    );
    const geo = await popup.evaluate(() => {
      const bs = [...document.querySelectorAll('#modes .mode')];
      const r = bs.map((b) => b.getBoundingClientRect());
      return {
        h: r.map((x) => Math.round(x.height)),
        gaps: r.slice(1).map((x, i) => Math.round(x.top - r[i].bottom)),
        radius: getComputedStyle(bs[0]).borderRadius,
        tile: Math.round(bs[0].querySelector('.tile').getBoundingClientRect().width),
        oneLine: bs.every((b) => b.querySelector('small').getClientRects().length === 1),
        list: document.querySelector('#modes').tagName,
      };
    });
    ok(
      geo.h.every((h) => h >= 64) &&
        geo.gaps.every((g) => g === 8) &&
        geo.radius === '12px' &&
        geo.tile === 40 &&
        geo.oneLine &&
        geo.list === 'UL',
      `${tag} · lignes de 64 px au moins, espacées de 8 px, rayon 12, tuile de 40 px (${JSON.stringify(geo)})`,
    );

    // Gabarit : 360 px, hauteur du contenu, pied
    const box = await popup.evaluate(() => {
      const foot = document.querySelector('#foot-setup');
      const cs = getComputedStyle(foot);
      return {
        w: document.body.offsetWidth,
        // Hauteur naturelle : en-tête + corps (contenu entier) + pied visible
        doc: Math.min(
          600,
          [...document.querySelector('.pp').children]
            .filter((e) => !e.hidden)
            .reduce((a, e) => a + (e.classList.contains('ppb') ? e.scrollHeight : e.offsetHeight), 0),
        ),
        pp: document.querySelector('.pp').offsetHeight,
        head: document.querySelector('.pph').offsetHeight,
        scrollX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        native: document.querySelectorAll(
          'select, input[type=checkbox], input[type=radio], input[type=number], input[type=range]',
        ).length,
        foot: [cs.paddingTop, cs.paddingBottom].join(' '),
        left: foot.firstElementChild.textContent.trim(),
        right: foot.lastElementChild.textContent.trim(),
        title: document.querySelector('#title'),
      };
    });
    ok(
      box.w === 360 && box.pp <= 600 && box.head === 56 && Math.abs(box.doc - box.pp) <= 1,
      `${tag} · 360 px, hauteur du contenu (${box.pp} px, contenu ${box.doc} px), en-tête de 56 px`,
    );
    ok(!box.scrollX && box.native === 0, `${tag} · pas de défilement horizontal, aucun contrôle natif`);
    ok(
      box.foot === '12px 16px' &&
        box.left === `Version ${version}` &&
        box.right === 'Vérification avant l’envoi',
      `${tag} · pied : « Version ${version} » à gauche, « Vérification avant l’envoi » à droite, 12 px / 16 px (${box.foot})`,
    );
    // Spec popup-version-reglages : en-tête ?, engrenage, ⋯ (32 × 32, nom et info-bulle) ; version discrète
    const head = await popup.evaluate(() =>
      [...document.querySelectorAll('.pph .ib')]
        .filter((e) => !e.hidden)
        .map((e) => {
          const r = e.getBoundingClientRect();
          return { id: e.id, w: r.width, h: r.height, name: e.getAttribute('aria-label'), title: e.title };
        }),
    );
    ok(
      head.map((h) => h.id).join(',') === 'help,settings-btn,more' &&
        head.every((h) => h.w === 32 && h.h === 32 && h.name && h.title === h.name) &&
        head.map((h) => h.name).join(' | ') === 'Aide (nouvel onglet) | Réglages de capture | Plus d’options',
      `${tag} · en-tête : Aide, Réglages de capture, Plus d’options, 32 × 32, avec info-bulle (${JSON.stringify(head)})`,
    );
    // Recette r058 : focus clavier visible (règle FIELD-01 : trait intérieur de 2 px), engrenage puis carte
    await popup.focus('#help');
    await popup.keyboard.press('Tab');
    const focusOf = (sel) =>
      popup.evaluate((q) => {
        const e = document.activeElement;
        return { ok: !!e?.matches(q), shadow: e ? getComputedStyle(e).boxShadow : '' };
      }, sel);
    const fGear = await focusOf('#settings-btn');
    let fMode = { ok: false, shadow: '' };
    for (let k = 0; k < 20 && !fMode.ok; k++) {
      await popup.keyboard.press('Tab');
      fMode = await focusOf('.mode');
    }
    const visible = (f) => f.ok && f.shadow !== 'none' && /inset/.test(f.shadow) && /2px/.test(f.shadow);
    ok(
      visible(fGear) && visible(fMode),
      `${tag} · focus clavier visible : engrenage (${fGear.shadow}), carte de mode (${fMode.shadow})`,
    );
    const ver = await popup.evaluate(() => {
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const L = (c) => {
        const [r, g, b] = c.match(/[\d.]+/g).map(Number);
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      const e = document.querySelector('#foot-setup .ver');
      const a = L(getComputedStyle(e).color);
      const b = L(getComputedStyle(e.parentElement).backgroundColor);
      return {
        tag: e.tagName,
        size: getComputedStyle(e).fontSize,
        ratio: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100,
        prefsGone:
          !document.querySelector('#foot-setup button') && !document.querySelector('#settings #version'),
      };
    });
    ok(
      ver.tag === 'SPAN' && ver.size === '12px' && ver.ratio >= 4.5 && ver.prefsGone,
      `${tag} · version en texte de 12 px, contraste ${ver.ratio}:1 ; plus de bouton Réglages au pied ni de ligne Version (${JSON.stringify(ver)})`,
    );
    ok(
      !box.title && (await popup.locator('#start').count()) === 0,
      `${tag} · ni champ titre ni « Démarrer »`,
    );

    // Page impossible : ni destination ni aide, le popup tient sans défiler (recette l60-lot-c)
    ok(
      (await popup.locator('#dest-row').isHidden()) && (await popup.locator('#modes-help').isHidden()),
      `${tag} · page impossible : ligne Destination et aide masquées`,
    );

    // Réglages de capture, mémorisés
    await popup.click('#settings-btn');
    ok(
      (await popup.locator('#settings-btn').getAttribute('aria-pressed')) === 'true',
      `${tag} · engrenage : Réglages ouverts, aria-pressed`,
    );
    ok(
      (await popup.locator('#settings-t').innerText()) === 'Réglages de capture' &&
        // Revue du 31/12 (X1-04) : « 1440 px », avec une espace insécable, et son nom lu
        (await popup.locator('#size [role=radio]').allInnerTexts()).join(' | ') ===
          'Actuelle | 1440\u00a0px | Mobile' &&
        (await popup.locator('#size [data-value="1440x900"]').getAttribute('aria-label')) ===
          'Largeur de 1440 pixels' &&
        (await popup.locator('#size [aria-checked=true]').innerText()) === 'Actuelle',
      `${tag} · réglages : taille de l’onglet Actuelle · 1440 px · Mobile, « Actuelle » par défaut`,
    );
    const pref = (k) => popup.evaluate((key) => chrome.storage.local.get(key).then((r) => r[key]), k);
    await popup.locator('#size [data-value="1440x900"]').click();
    await ui.setSwitch(popup, 'follow', true);
    // 0.4.25 : le micro est activé par défaut (« avec votre voix ») ; le couper est mémorisé
    ok(
      (await popup.locator('#mic').getAttribute('aria-checked')) === 'true' &&
        (await pref('fd.mic')) === undefined,
      `${tag} · micro activé par défaut, tant que la personne ne l’a pas coupé`,
    );
    await ui.setSwitch(popup, 'mic', false);
    await ui.setSwitch(popup, 'live-mask', true);
    ok(
      (await pref('fd.tabSize')) === '1440x900' &&
        (await pref('fd.follow')) === true &&
        (await pref('fd.mic')) === false &&
        (await pref('fd.liveMask')) === true,
      `${tag} · réglages mémorisés (taille, nouveaux onglets, micro coupé, flouter)`,
    );
    const mobile = popup.locator('#size [data-value=mobile]');
    ok(
      soon
        ? (await mobile.getAttribute('aria-disabled')) === 'true' &&
            (await mobile.getAttribute('title')) === 'Bientôt'
        : (await mobile.getAttribute('aria-disabled')) === null,
      `${tag} · Mobile ${soon ? 'en « Bientôt » sans l’outil de débogage' : 'disponible avec l’outil de débogage'}`,
    );
    ok(
      (await popup.locator('#settings .ai-box .pr-k b, #settings .prefs .pr-k b').allInnerTexts()).join(
        ' | ',
      ) ===
        'Rédaction automatique | Apparence | Taille de l’onglet | Suivre les nouveaux onglets | Micro | Son de l’onglet | Masquer en direct | Webcam dans un coin' &&
        // Recette UX 0.4.3 (EXT-043-06) : le cadre ne se règle plus ici, les Réglages renvoient à la vue du mode
        (await popup.locator('#frame').isHidden()) &&
        (await popup.locator('#settings').innerText()).includes(
          'Le cadre se règle dans la vue Captures d’écran.',
        ),
      `${tag} · réglages : rédaction automatique, apparence, taille, nouveaux onglets, micro, son de l’onglet, masquer en direct, webcam ; le cadre renvoie à la vue du mode`,
    );
    const col = await popup.evaluate(() =>
      ['#size'].map((sel) => {
        const c = document.querySelector(sel).getBoundingClientRect();
        const row = document.querySelector(sel).closest('.pr').getBoundingClientRect();
        const lab = document.querySelector(sel).closest('.pr').querySelector('.pr-k').getBoundingClientRect();
        return c.top >= lab.bottom && Math.round(c.width) === Math.round(row.width - 24);
      }),
    );
    ok(
      col.every(Boolean) &&
        (soon ||
          (await popup.locator('#size-h').innerText()) === 'Mobile\u202f: captures d’écran seulement.'),
      `${tag} · taille sous son libellé, en pleine largeur, aide courte (${JSON.stringify(col)})`,
    );
    // L64 §4 : apparence (Système par défaut) ; Sombre ou Clair s'appliquent tout de suite au popup
    ok(
      (await popup.locator('#look [role=radio]').allInnerTexts()).join(' | ') ===
        'Système | Clair | Sombre' &&
        (await popup.locator('#look [aria-checked=true]').getAttribute('data-value')) === 'system' &&
        (await popup.evaluate(() => document.documentElement.getAttribute('data-theme'))) === null,
      `${tag} · apparence : Système · Clair · Sombre, « Système » par défaut`,
    );
    const other = theme === 'dark' ? 'light' : 'dark';
    const bodyBg = () => popup.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const bg0 = await bodyBg();
    await popup.locator(`#look [data-value=${other}]`).click();
    ok(
      (await popup.evaluate(() => document.documentElement.getAttribute('data-theme'))) === other &&
        (await bodyBg()) !== bg0 &&
        (await pref('fd.appearance')) === other,
      `${tag} · apparence « ${other === 'dark' ? 'Sombre' : 'Clair'} » : popup repeint tout de suite, choix mémorisé`,
    );
    await popup.locator('#look [data-value=system]').click();
    const hp = await popup.evaluate(() => ({
      pp: document.querySelector('.pp').offsetHeight,
      doc: Math.min(
        600,
        [...document.querySelector('.pp').children]
          .filter((e) => !e.hidden)
          .reduce((a, e) => a + (e.classList.contains('ppb') ? e.scrollHeight : e.offsetHeight), 0),
      ),
    }));
    ok(hp.pp <= 600 && Math.abs(hp.doc - hp.pp) <= 1, `${tag} · réglages : hauteur du contenu (${hp.pp} px)`);
    await shot(popup, 'reglages');
    await popup.click('#settings-back');
    ok(
      (await popup.locator('#setup').isVisible()) &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'settings-btn' &&
        (await popup.locator('#settings-btn').getAttribute('aria-pressed')) === 'false',
      `${tag} · Retour : les modes, focus sur l’engrenage, qui n’est plus pressé`,
    );
    // 2e clic sur l'engrenage : retour à l'accueil, comme la flèche
    await popup.click('#settings-btn');
    await popup.click('#settings-btn');
    ok(
      (await popup.locator('#setup').isVisible()) && (await popup.locator('#settings').isHidden()),
      `${tag} · 2e clic sur l’engrenage : retour à l’accueil`,
    );
    // Popup A §2 : engrenage enfoncé au focus clavier, anneau extérieur de 2 px décalé de 2 px, sans trait intérieur
    await popup.click('#settings-btn');
    await popup.focus('#help');
    await popup.keyboard.press('Tab');
    const gearRing = await popup.evaluate(() => {
      const e = document.activeElement;
      if (!e || e.id !== 'settings-btn') return null;
      const cs = getComputedStyle(e);
      const probe = document.createElement('span');
      probe.style.color = 'var(--fd-color-focus)';
      document.body.append(probe);
      const focus = getComputedStyle(probe).color;
      probe.remove();
      return {
        pressed: e.getAttribute('aria-pressed'),
        outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineOffset}`,
        color: cs.outlineColor === focus,
        shadow: cs.boxShadow,
        bg: cs.backgroundColor,
      };
    });
    ok(
      !!gearRing &&
        gearRing.pressed === 'true' &&
        gearRing.outline === 'solid 2px 2px' &&
        gearRing.color &&
        gearRing.shadow === 'none' &&
        gearRing.bg !== 'rgba(0, 0, 0, 0)',
      `${tag} · engrenage enfoncé au focus : anneau extérieur 2 px décalé de 2 px, sans trait intérieur, fond gardé (${JSON.stringify(gearRing)})`,
    );
    // Popup A §3 : Échap dans les Réglages revient à l'accueil, la popup reste ouverte, focus sur l'engrenage
    await popup.keyboard.press('Escape');
    ok(
      !popup.isClosed() &&
        (await popup.locator('#setup').isVisible()) &&
        (await popup.locator('#settings').isHidden()) &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'settings-btn' &&
        (await popup.locator('#settings-btn').getAttribute('aria-pressed')) === 'false',
      `${tag} · Échap dans les Réglages : accueil, popup ouverte, focus sur l’engrenage`,
    );
    // Popup A §3 : Entrée sur l'engrenage ouvre les Réglages, focus sur le titre « Réglages de capture », sans anneau
    await popup.keyboard.press('Enter');
    const titleFocus = async () =>
      popup.evaluate(() => {
        const e = document.activeElement;
        if (!e || e.id !== 'settings-t') return null;
        const cs = getComputedStyle(e);
        return { text: e.textContent, outline: cs.outlineStyle, shadow: cs.boxShadow };
      });
    const tGear = await titleFocus();
    ok(
      !!tGear && tGear.text === 'Réglages de capture' && tGear.outline === 'none' && tGear.shadow === 'none',
      `${tag} · Entrée sur l’engrenage : focus sur le titre « Réglages de capture », sans anneau (${JSON.stringify(tGear)})`,
    );
    await popup.keyboard.press('Escape');
    // Même focus par l'entrée « Réglages » du menu ⋯ ; Échap revient sur ⋯
    await popup.click('#more');
    await popup.click('#open-settings');
    const tMenu = await titleFocus();
    await popup.keyboard.press('Escape');
    ok(
      !!tMenu &&
        tMenu.text === 'Réglages de capture' &&
        (await popup.locator('#settings').isHidden()) &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'more',
      `${tag} · menu ⋯ › Réglages : focus sur le titre, Échap revient sur ⋯ (${JSON.stringify(tMenu)})`,
    );
    // Remise à l'état par défaut pour la suite
    await popup.evaluate(() => chrome.storage.local.set({ 'fd.tabSize': 'current', 'fd.follow': false }));

    // L64 §1 : menu ⋯ (280 px) : espaces (courant coché, lecteur grisé), liens, déconnexion
    const members = (list) =>
      fetch('http://localhost:54400/__members', { method: 'POST', body: JSON.stringify(list) });
    await members([
      { id: '11111111-1111-1111-1111-111111111111', name: 'Acme', role: 'owner', count: 6 },
      { id: '22222222-1111-1111-1111-111111111111', name: 'Beta', role: 'editor', count: 3 },
      { id: '33333333-1111-1111-1111-111111111111', name: 'Gamma', role: 'viewer', count: 12 },
    ]);
    await popup.evaluate(() =>
      chrome.storage.local.set({ 'fd.lastWorkspace': '11111111-1111-1111-1111-111111111111' }),
    );
    await popup.reload();
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForFunction(
      () => document.querySelectorAll('#ws-items [role=menuitemradio]').length === 3,
    );
    await popup.click('#more');
    const menuBox = await popup.locator('#more-menu').evaluate((m) => ({
      w: Math.round(m.getBoundingClientRect().width),
      r: getComputedStyle(m).borderRadius,
    }));
    const spaces = await popup.locator('#ws-items [role=menuitemradio]').evaluateAll((els) =>
      els.map((e) => ({
        name: e.querySelector('.two > span').textContent,
        meta: e.querySelector('small').textContent,
        on: e.getAttribute('aria-checked') === 'true',
        off: e.getAttribute('aria-disabled') === 'true',
        tile: e.querySelector('.wt').textContent,
      })),
    );
    ok(
      menuBox.w === 280 &&
        menuBox.r === '16px' &&
        (await popup.locator('#ws-h').innerText()) === 'Espace' &&
        JSON.stringify(spaces) ===
          JSON.stringify([
            { name: 'Acme', meta: '6 membres · Propriétaire', on: true, off: false, tile: 'A' },
            { name: 'Beta', meta: '3 membres · Éditeur', on: false, off: false, tile: 'B' },
            { name: 'Gamma', meta: 'Lecteur : capture impossible', on: false, off: true, tile: 'G' },
          ]),
      `${tag} · menu ⋯ : 280 px, rayon 16, espaces (courant coché, lecteur grisé) ${JSON.stringify(spaces)}`,
    );
    const items = await popup
      .locator('#more-menu [role=menuitem]')
      .evaluateAll((els) => els.map((e) => (e.querySelector('.two > span') ?? e).textContent.trim()));
    ok(
      items.join(' | ') === 'Ouvrir TutoClick | Réglages de capture | Aide | Se déconnecter' &&
        (await popup.locator('#logout-mail').innerText()) === 'a@b.c' &&
        (await popup.locator('#logout').evaluate((b) => getComputedStyle(b).color)) !==
          (await popup.locator('#open-app').evaluate((b) => getComputedStyle(b).color)),
      `${tag} · menu ⋯ : ${items.join(', ')} ; déconnexion en couleur de danger, avec l’adresse du compte`,
    );
    ok(
      (await popup.locator('#open-settings svg.lucide-settings').count()) === 1,
      `${tag} · menu ⋯ : « Réglages de capture » avec l’icône engrenage`,
    );
    await shot(popup, 'menu');
    // Changer d'espace : la destination suit
    await popup.locator('#ws-items [data-ws="22222222-1111-1111-1111-111111111111"]').click();
    await popup.waitForFunction(() => /Beta/.test(document.getElementById('dest-text').textContent));
    ok(
      (await popup.locator('#dest-text').innerText()) === 'Dans Beta · Nouvelle démo' &&
        (await popup.locator('#more-menu').isHidden()),
      `${tag} · changer d’espace : « Dans Beta · Nouvelle démo », retour aux modes`,
    );
    // Un espace de lecteur ne se choisit pas
    await popup.click('#more');
    await popup.locator('#ws-items [data-ws="33333333-1111-1111-1111-111111111111"]').click({ force: true });
    ok(
      (await popup.locator('#ws-items [aria-checked=true] .two > span').innerText()) === 'Beta',
      `${tag} · un espace de lecteur ne se choisit pas`,
    );
    await popup.keyboard.press('Escape');
    await members(null);
    await popup.evaluate(() =>
      chrome.storage.local.set({ 'fd.lastWorkspace': '11111111-1111-1111-1111-111111111111' }),
    );
    await popup.reload();
    await popup.waitForSelector('#setup:not([hidden])');

    // Page capturable : un clic démarre, dernier mode mémorisé, Entrée le relance
    const page = await ctx.newPage();
    await page.goto('http://localhost:54400/page');
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    const cancel = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    const reopen = async () => {
      await page.bringToFront();
      await popup.reload();
      await popup.waitForSelector('#setup:not([hidden])');
      await popup.waitForFunction(() => document.querySelectorAll('#modes .mode').length === 4);
      await popup.waitForTimeout(400);
    };
    const until = async (f) => {
      for (let i = 0; i < 40; i++) {
        if (await f()) return true;
        await popup.waitForTimeout(150);
      }
      return false;
    };
    await reopen();
    m = await ui.modes(popup);
    ok(
      (await popup.locator('#error').isHidden()) &&
        m.every((x) => !x.disabled) &&
        m.every((x) => !x.last) &&
        (await popup.locator('#page-line').innerText()).trim() === 'Sur Page test · localhost:54400' &&
        (await popup.locator('#modes-help').innerText()) === 'Choisissez un mode pour voir ses réglages.',
      `${tag} · page capturable : 4 modes actifs, « Sur … · localhost:54400 », pas encore de dernier mode`,
    );
    ok(
      (await popup.evaluate(() => document.activeElement?.dataset.mode)) === 'clicks',
      `${tag} · sans dernier mode : focus sur la première ligne`,
    );
    await popup.keyboard.press('ArrowDown');
    await popup.keyboard.press('ArrowDown');
    const afterDown = await popup.evaluate(() => document.activeElement?.dataset.mode);
    await popup.keyboard.press('ArrowUp');
    ok(
      afterDown === 'video' && (await popup.evaluate(() => document.activeElement?.dataset.mode)) === 'html',
      `${tag} · flèches haut et bas : d’un mode à l’autre`,
    );
    await shot(popup, 'modes');

    // Retours 0.3.3 §2 : vue « Vidéo » (destination : nouvelle démo)
    await popup.locator('#modes [data-mode=video]').click();
    ok(
      (await popup.locator('#mv-t').innerText()) === 'Vidéo' &&
        (await popup.locator('#mv-ai .ai-box').count()) === 0 &&
        (await popup.locator('#mv-prefs .pr .pr-k b').allInnerTexts()).join(' | ') ===
          'Taille de l’onglet | Micro | Webcam dans un coin | Masquer en direct' &&
        (await popup.locator('#mic-h').innerText()) === 'Se coupe aussi dans la barre.' &&
        (await popup.locator('#webcam-h').isHidden()) &&
        (await popup.locator('#mv-start').innerText()).replace(/\s+/g, ' ').trim() ===
          'Démarrer l’enregistrement Entrée' &&
        (await popup.locator('#mv-start .mv-dot').isVisible()) &&
        (await popup.locator('#mv-start .mv-play').isHidden()),
      `${tag} · vue « Vidéo » : taille, micro, webcam, masquer en direct ; aides sans « Vidéo. » ; « Démarrer l’enregistrement » avec un point`,
    );
    await shot(popup, 'vue-video');
    await popup.keyboard.press('Escape');
    ok(
      (await popup.locator('#mic-h').innerText()) === 'Vidéo. Se coupe aussi dans la barre.' &&
        // Réglages fermés : on lit l'attribut, pas la visibilité
        (await popup.locator('#webcam-h').evaluate((e) => !e.hidden && e.textContent === 'Vidéo.')),
      `${tag} · retour à la liste : les aides des Réglages sont rendues`,
    );
    // Destination
    ok(
      (await popup.locator('#dest-text').innerText()) === 'Dans Acme · Nouvelle démo' &&
        (await popup.locator('#dest-text b').innerText()) === 'Acme' &&
        (await popup.locator('#dest-change').innerText()) === 'Changer' &&
        (await popup.locator('.dest').evaluate((e) => e.getBoundingClientRect().height)) === 44,
      `${tag} · destination « Dans Acme · Nouvelle démo », 44 px, « Changer »`,
    );
    await popup.click('#dest-change');
    ok(
      (await popup.locator('#dest').isVisible()) &&
        (await popup.locator('#dest-t').innerText()) === 'Destination' &&
        (await popup.locator('#workspace-one').innerText()).trim() === 'Acme' &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'dest-back',
      `${tag} · « Changer » : vue Destination (espace), focus sur Retour`,
    );
    await shot(popup, 'destination');
    await popup.click('#dest-back');
    ok(
      (await popup.locator('#setup').isVisible()) &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'dest-change',
      `${tag} · Retour : les modes, focus sur « Changer »`,
    );
    // L64 §2 : Destination : Nouvelle démo (arbre des dossiers) ou Ajouter à une démo (recherche, liste)
    await popup.click('#dest-change');
    await popup.waitForFunction(() => document.querySelectorAll('#folders [role=treeitem]').length === 4);
    const tree = await popup.locator('#folders [role=treeitem]').evaluateAll((els) =>
      els.map((e) => ({
        t: e.querySelector('.nm').textContent,
        n: e.querySelector('.ct').textContent,
        lvl: e.getAttribute('aria-level'),
        pad: getComputedStyle(e).paddingLeft,
        h: Math.round(e.getBoundingClientRect().height),
        on: e.getAttribute('aria-selected') === 'true',
      })),
    );
    ok(
      (await popup.locator('#dest-kind [aria-checked=true]').innerText()) === 'Nouvelle démo' &&
        JSON.stringify(tree.map((x) => [x.t, x.n, x.lvl, x.on])) ===
          JSON.stringify([
            ['Toutes les démos', '3', '1', true],
            ['Ventes', '1', '2', false],
            ['Nouveaux clients', '1', '3', false],
            ['Support', '1', '2', false],
          ]) &&
        tree.every((x) => x.h === 36) &&
        parseInt(tree[2].pad) - parseInt(tree[1].pad) === 24 &&
        (await popup.locator('#folders-h').innerText()) ===
          'Le dossier est mémorisé pour les prochaines captures.',
      `${tag} · destination : Nouvelle démo, arbre des dossiers (36 px, sous-dossier décalé de 24 px), « Toutes les démos » par défaut`,
    );
    // Retours client 0.3.3 : choisir un dossier ramène à la vue précédente, destination à jour
    await popup.locator('#folders [data-folder="f-ventes"]').click();
    await popup.waitForSelector('#setup:not([hidden])');
    ok(
      (await popup.locator('#dest').isHidden()) &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'dest-change' &&
        (await popup.locator('#dest-text').innerText()) === 'Dans Acme · Ventes · Nouvelle démo',
      `${tag} · dossier choisi : retour automatique, focus sur « Changer », destination « Dans Acme · Ventes · Nouvelle démo »`,
    );
    // Ligne destination surlignée 1,2 s (fond primaire doux), puis rendue à son état normal
    const flash = await popup.evaluate(() => {
      const r = document.getElementById('dest-row');
      return { on: r.classList.contains('is-flash'), bg: getComputedStyle(r).backgroundColor };
    });
    await popup.waitForTimeout(1400);
    const after = await popup.evaluate(() => {
      const r = document.getElementById('dest-row');
      return { on: r.classList.contains('is-flash'), bg: getComputedStyle(r).backgroundColor };
    });
    ok(
      flash.on && !after.on && flash.bg !== after.bg,
      `${tag} · destination surlignée au retour puis normale après 1,2 s (${flash.bg} → ${after.bg})`,
    );
    await popup.reload();
    await popup.waitForFunction(() => /Ventes/.test(document.getElementById('dest-text').textContent));
    ok(true, `${tag} · le dossier choisi est mémorisé après une nouvelle ouverture`);
    await popup.click('#dest-change');
    // Recette UX lot E : l'onglet « Nouvelle démo » n'a que l'arbre, l'aide et la ligne Espace
    ok(
      (await popup.locator('#dest #fill, #dest-view-fill, #fill-field').count()) === 0 &&
        !/Compléter/.test(await popup.locator('#dest').innerText()),
      `${tag} · « Nouvelle démo » : aucune liste « Démo »`,
    );
    await popup.locator('#dest-kind [data-value=append]').click();
    await popup.waitForFunction(() => document.querySelectorAll('#demos [role=option]').length === 4);
    const todo = popup.locator('#demos [role=option]').first();
    ok(
      (await todo.getAttribute('data-demo')) === '33333333-3333-3333-3333-333333333333' &&
        (await todo.locator('.todo').innerText()) === '2 étapes à capturer',
      `${tag} · Ajouter à une démo : la démo à compléter en tête, pastille « 2 étapes à capturer »`,
    );
    ok(
      (await popup.locator('#demos [role=option] small').nth(1).innerText()) === 'Ventes · 4 étapes' &&
        (await popup.locator('#demo-q').evaluate((e) => Math.round(e.getBoundingClientRect().height))) === 40,
      `${tag} · Ajouter à une démo : recherche de 40 px, démos avec « dossier · n étapes »`,
    );
    await popup.fill('#demo-q', 'facture');
    ok((await popup.locator('#demos [role=option]').count()) === 1, `${tag} · la recherche filtre les démos`);
    await shot(popup, 'destination-ajout');
    // Clavier : Entrée choisit la démo et ramène à la vue précédente, destination à jour
    await popup.locator('#demos [role=option]').first().focus();
    await popup.keyboard.press('Enter');
    await popup.waitForSelector('#setup:not([hidden])');
    ok(
      (await popup.evaluate(() => document.activeElement?.id)) === 'dest-change' &&
        (await popup.locator('#dest-text').innerText()) === 'Dans Acme · Créer une facture',
      `${tag} · démo choisie (Entrée) : retour automatique, destination « Dans Acme · Créer une facture »`,
    );
    await popup.click('#dest-change');
    ok(
      (await popup.locator('#demos [aria-selected=true]').count()) === 1 &&
        /Les nouvelles étapes s’ajoutent à la fin/.test(await popup.locator('#demos-h').innerText()),
      `${tag} · en revenant : démo choisie cochée, aide « ajout à la fin »`,
    );
    await popup.click('#dest-back');
    const vid = popup.locator('#modes [data-mode=video]');
    ok(
      (await vid.getAttribute('aria-disabled')) === 'true' &&
        /Vidéo\s*: nouvelle démo seulement/.test((await vid.innerText()).replace(/[\u202f\u00a0]/g, ' ')),
      `${tag} · démo existante : Vidéo visible, grisée, « Vidéo : nouvelle démo seulement »`,
    );

    // Retours 0.3.3 §2 : un clic sur un mode ouvre sa vue, avec les réglages utiles au mode
    const vue = async () => ({
      title: await popup.locator('#mv-t').innerText(),
      page: await popup.locator('#mv-page').innerText(),
      ai: await popup.locator('#mv-ai .ai-box').count(),
      rows: (await popup.locator('#mv-prefs .pr .pr-k b').allInnerTexts()).join(' | '),
      start: (await popup.locator('#mv-start').innerText()).replace(/\s+/g, ' ').trim(),
      // Lot 14 : ligne d'aide des vues HTML et Sandbox (cookies et fenêtres avant de démarrer)
      tip: (await popup.locator('#mv-tip').isVisible())
        ? (await popup.locator('#mv-tip').innerText()).replace(/[\u202f\u00a0]/g, ' ').trim()
        : '',
      tipIcon: await popup.locator('#mv-tip svg').count(),
      focus: await popup.evaluate(() => document.activeElement?.id),
      list: await popup.locator('#modes').isVisible(),
      foot:
        (await popup.locator('#foot-mode').isVisible()) && (await popup.locator('#foot-setup').isHidden()),
    });
    const ATTENDU = {
      clicks: [
        'Captures d’écran',
        1,
        'Taille de l’onglet | Suivre les nouveaux onglets | Cadre par défaut',
        'Démarrer la capture Entrée',
      ],
      html: [
        'Page interactive',
        1,
        'Taille de l’onglet | Suivre les nouveaux onglets',
        'Démarrer la capture Entrée',
      ],
      sandbox: [
        'Sandbox',
        0,
        'Taille de l’onglet | Suivre les nouveaux onglets',
        'Démarrer la capture Entrée',
      ],
    };
    for (const k of ['sandbox', 'clicks']) {
      await popup.locator(`#modes [data-mode=${k}]`).click();
      const v = await vue();
      const [t, ai, rows, start] = ATTENDU[k];
      ok(
        v.title === t &&
          v.ai === ai &&
          v.rows === rows &&
          v.start === start &&
          v.focus === 'mv-start' &&
          !v.list &&
          v.foot &&
          v.page === 'Sur Page test · localhost:54400' &&
          v.tip ===
            (k === 'sandbox'
              ? 'Acceptez les cookies et fermez les fenêtres avant de démarrer : la première page est copiée telle quelle.'
              : '') &&
          v.tipIcon === 1,
        `${tag} · vue « ${t} » : ${rows}${ai ? ' (+ rédaction automatique)' : ''}, « ${start} », focus sur Démarrer (${JSON.stringify(v)})`,
      );
      if (k === 'sandbox') {
        ok(
          (await popup.locator('#size [data-value=mobile]').getAttribute('aria-disabled')) === 'true' &&
            (await popup.locator('#size-h').innerText()) === 'Mobile\u202f: captures d’écran seulement.' &&
            (await popup.locator('#follow-h').isHidden()),
          `${tag} · vue Sandbox : Mobile grisé « captures d’écran seulement », aide « Captures d’écran et pages interactives. » retirée`,
        );
        await shot(popup, 'vue-sandbox');
        await popup.keyboard.press('Escape');
        ok(
          (await popup.locator('#modes').isVisible()) &&
            (await popup.evaluate(() => document.activeElement?.dataset.mode)) === 'sandbox' &&
            (await popup.locator('#settings .prefs .pr').count()) === 7 &&
            (await popup.locator('#settings #mode-only .pr').count()) === 1 &&
            (await popup.locator('#settings .ai-box').count()) === 1,
          `${tag} · Échap : retour à la liste, focus sur « Sandbox », réglages rendus aux Réglages`,
        );
      }
    }
    await shot(popup, 'vue-captures');
    // EXT-043-06 : « Cadre par défaut » se règle ici, sous son libellé, en pleine largeur, et il est mémorisé
    const cadre = await popup.evaluate(() => {
      const c = document.querySelector('#frame').getBoundingClientRect();
      const row = document.querySelector('#frame').closest('.pr').getBoundingClientRect();
      const lab = document
        .querySelector('#frame')
        .closest('.pr')
        .querySelector('.pr-k')
        .getBoundingClientRect();
      return c.top >= lab.bottom && Math.round(c.width) === Math.round(row.width - 24);
    });
    ok(
      cadre &&
        (await popup.locator('#frame-h').innerText()) === 'Cadre au démarrage, modifiable dans la barre.',
      `${tag} · vue Captures : cadre sous son libellé, en pleine largeur, aide courte`,
    );
    await popup.click('#frame');
    await popup.locator('#frame + [role=listbox] [data-value=element]').click();
    ok((await pref('fd.frame')) === 'element', `${tag} · cadre par défaut mémorisé`);
    // Retours 0.3.3 §3 : la destination ouverte depuis la vue du mode y ramène
    await popup.click('#dest-change');
    await popup.waitForSelector('#dest:not([hidden])');
    await popup.click('#dest-back');
    ok(
      (await popup.locator('#mv-head').isVisible()) &&
        (await popup.locator('#mv-prefs .pr').count()) === 3 &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'dest-change',
      `${tag} · destination ouverte depuis la vue du mode : retour à cette vue, focus sur « Changer »`,
    );
    await popup.click('#mv-back');
    ok(
      (await popup.evaluate(() => document.activeElement?.dataset.mode)) === 'clicks',
      `${tag} · ← : retour à la liste, focus sur « Captures d’écran »`,
    );
    await popup.locator('#modes [data-mode=clicks]').click();
    // « Démarrer » démarre, sans autre décision ; la démo prend le titre de l'onglet
    await popup.click('#mv-start');
    ok(
      await until(async () => {
        const s = await status();
        return s.recording && (s.mode ?? 'clicks') === 'clicks';
      }),
      `${tag} · « Démarrer la capture » démarre la capture`,
    );
    // La barre de capture est sur la page, sans autre décision
    await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
    await page.waitForTimeout(500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/popup-capture-demarree-${tag}.png` });
    const st = await status();
    ok(
      st.appendDemo?.id === '55555555-5555-4555-8555-555555555555' && !st.folderId,
      `${tag} · la capture part vers la démo choisie (étapes ajoutées à la fin)`,
    );
    ok(
      st.title === 'Page test' && (await pref('fd.lastMode')) === 'clicks',
      `${tag} · titre de l’onglet (« ${st.title} »), mode mémorisé`,
    );
    await cancel();

    // Réouverture : « Captures d'écran » encadrée, touche Entrée, focus ; Entrée relance
    await reopen();
    m = await ui.modes(popup);
    const last = popup.locator('#modes .is-last');
    ok(
      m
        .filter((x) => x.last)
        .map((x) => x.mode)
        .join() === 'clicks' &&
        (await last.locator('kbd').innerText()) === 'Entrée' &&
        (await popup.evaluate(() => document.activeElement?.dataset.mode)) === 'clicks' &&
        (await popup.locator('#modes-help').innerText()) ===
          'Choisissez un mode pour voir ses réglages. Entrée ouvre votre dernier choix.',
      `${tag} · dernier mode encadré, touche « Entrée », focus à l’ouverture`,
    );
    const ring = await last.evaluate((b) => [getComputedStyle(b).borderColor, getComputedStyle(b).boxShadow]);
    ok(
      /inset/.test(ring[1]) && ring[0] !== 'rgba(0, 0, 0, 0)',
      `${tag} · bordure et contour intérieur de marque`,
    );
    await shot(popup, 'dernier-mode');
    await popup.keyboard.press('Enter');
    ok(
      (await popup.locator('#mv-t').innerText()) === 'Captures d’écran' &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'mv-start' &&
        !(await status()).recording,
      `${tag} · Entrée ouvre la vue du dernier mode, focus sur « Démarrer », rien ne démarre encore`,
    );
    await popup.keyboard.press('Enter');
    ok(await until(async () => (await status()).recording), `${tag} · un second Entrée démarre`);
    // L64 §1 : se déconnecter pendant une capture demande une confirmation
    await popup.reload();
    await popup.waitForSelector('#recording:not([hidden])');
    await popup.click('#more');
    await popup.click('#logout');
    ok(
      (await popup.locator('#logout-ask').isVisible()) &&
        (await popup.locator('#logout-q').innerText()) ===
          'Arrêter la capture et se déconnecter\u202f? Les étapes non envoyées sont perdues.' &&
        (await status()).recording,
      `${tag} · se déconnecter pendant une capture : confirmation, la capture continue d’ici là`,
    );
    // Revue du 31/12 (X1-05) : tant que la question est ouverte, « Pause » et « Terminer » sont masqués
    const pied = () =>
      popup.evaluate(() => ({
        pause: document.getElementById('pause').getClientRects().length > 0,
        terminer: document.getElementById('stop').getClientRects().length > 0,
        // Retour de l'UX : le pied est masqué en entier, trait compris
        pied: document.getElementById('foot-recording').getClientRects().length > 0,
        focus: document.activeElement?.id ?? '',
      }));
    let p5 = await pied();
    ok(
      !p5.pause && !p5.terminer && !p5.pied && p5.focus === 'logout-no',
      `${tag} · question « se déconnecter » ouverte : « Pause » et « Terminer » masqués, focus sur « Continuer la capture » (${JSON.stringify(p5)})`,
    );
    await popup.click('#logout-no');
    p5 = await pied();
    ok(
      (await popup.locator('#logout-ask').isHidden()) &&
        (await status()).recording &&
        p5.pause &&
        p5.pied &&
        p5.terminer,
      `${tag} · « Continuer la capture » : la question se ferme, « Pause » et « Terminer » reviennent`,
    );
    await popup.click('#cancel');
    p5 = await pied();
    ok(
      (await popup.locator('#cancel-ask').isVisible()) &&
        !p5.pause &&
        !p5.pied &&
        !p5.terminer &&
        p5.focus === 'cancel-no',
      `${tag} · « Annuler la capture » : question ouverte, « Pause » et « Terminer » masqués (${JSON.stringify(p5)})`,
    );
    await popup.click('#cancel-no');
    p5 = await pied();
    ok(
      (await popup.locator('#cancel-ask').isHidden()) &&
        p5.pause &&
        p5.pied &&
        p5.terminer &&
        (await status()).recording,
      `${tag} · « Continuer la capture » : « Pause » et « Terminer » reviennent, la capture continue`,
    );
    await cancel();

    // HTML : avertissement une seule fois, dans le popup, avec « J’ai compris, démarrer la capture »
    await reopen();
    await popup.locator('#modes [data-mode=html]').click();
    {
      const v = await vue();
      const [t, ai, rows] = ATTENDU.html;
      ok(
        v.title === t && v.ai === ai && v.rows === rows,
        `${tag} · vue « Page interactive » : ${rows} (+ rédaction automatique)`,
      );
    }
    await shot(popup, 'vue-html');
    await popup.click('#mv-start');
    await popup.waitForSelector('#notice:not([hidden])');
    ok(
      (await popup.locator('#notice-text').innerText()).startsWith(
        'Capturez uniquement des logiciels que vous êtes autorisé à reproduire.',
      ) &&
        (await popup.evaluate(() => document.activeElement?.id)) === 'notice-ok' &&
        // Recette UX du lot 7 : une case ne lance pas d'action. Un seul bouton principal, celui de l'avertissement
        (await popup.locator('#notice-ok').getAttribute('role')) === null &&
        (await popup
          .locator('#notice-ok')
          .evaluate((b) => b.tagName === 'BUTTON' && b.classList.contains('btn-primary'))) &&
        (await popup.locator('#notice-ok').innerText()).trim() === 'J’ai compris, démarrer la capture' &&
        (await popup.locator('#notice [role=checkbox]').count()) === 0 &&
        (await popup.locator('#foot-mode').isHidden()) &&
        !(await status()).recording,
      `${tag} · premier choix de HTML : avertissement dans le popup, bouton « J’ai compris, démarrer la capture » seul bouton principal, rien ne démarre`,
    );
    await shot(popup, 'avertissement-html');
    await popup.click('#notice-ok');
    ok(
      await until(async () => {
        const s = await status();
        return s.recording && s.mode === 'html';
      }),
      `${tag} · « J’ai compris, démarrer la capture » : la capture HTML démarre`,
    );
    ok(
      !(await page.evaluate(() =>
        [...document.querySelectorAll('[data-fd-ui]')].some((h) => h.shadowRoot?.querySelector('.notice')),
      )),
      `${tag} · l’avertissement ne recouvre plus la page`,
    );
    await cancel();
    await reopen();
    await popup.locator('#modes [data-mode=sandbox]').click();
    await popup.click('#mv-start');
    ok(
      (await until(async () => (await status()).recording)) &&
        (await popup.locator('#notice').isHidden()) &&
        (await pref('fd.htmlKind')) === 'sandbox',
      `${tag} · Sandbox ensuite : plus d’avertissement, capture HTML (sortie Sandbox)`,
    );
    await cancel();
    await page.close();

    ok(errors.length === 0, `${tag} · aucune erreur JS (${errors.join(' | ')})`);
    await ctx.close();
  }
})();
