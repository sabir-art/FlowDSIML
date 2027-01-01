/**
 * ONB-02 (docs/ux/specs/onb-02-premiere-demo.md) : de l'assistant de démarrage à la première démo, sans
 * extension. Étape 4 ouverte sur l'import quand l'extension n'est pas disponible, étape 5 en deux variantes
 * (A après l'extension, B : importer, modèle, démo vide), ligne « sur ordinateur » sous 1 024 px, erreur du nom
 * de l'espace, <html lang> des pages hors connexion, ordre de la carte « Prise en main » et état vide de Démos.
 * En français, à 1 440 et 390 px ; THEME=dark pour le thème sombre. axe sur chaque étape. D5 (12/12) : une seconde
 * passe avec un ancien choix « English » (fd.locale et profiles.locale) vérifie que l'outil reste en français.
 * Le serveur de l'app tourne sans VITE_EXTENSION_URL (extension pas encore disponible) ; « extension
 * disponible » est obtenu par une extension déjà détectée (profiles.extension_seen_at), même condition.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/onb-02.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { THEME, sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const TXT = {
  fr: {
    continue: 'Continuer',
    back: 'Étape précédente',
    openSpace: 'Ouvrir mon espace',
    wsName: 'Nom de l’espace',
    wsTitle: 'Nommez votre espace',
    wsRequired: 'Donnez un nom à votre espace.',
    useTitle: 'À quoi servira TutoClick ?',
    importTitle: 'Importez vos captures',
    extTitle: 'Installez l’extension',
    extSkip: 'Continuer sans l’extension',
    extInstead: 'Capturer avec l’extension à la place',
    // Lot B (25/12) : sans extension disponible, la phrase sur ordinateur ; sur téléphone, une seule, sous l'import
    soonLine:
      'L’extension TutoClick n’est pas encore disponible pour votre espace. En attendant, importez vos captures d’écran.',
    phoneLine:
      'Sur téléphone, importez vos captures. La capture en direct se fait sur ordinateur, avec l’extension.',
    noImport: 'Continuer sans importer',
    captureTitle: 'Lancez votre première capture',
    seeSample: 'Voir une démo d’exemple',
    startTitle: 'Créez votre première démo',
    startSub: 'Trois façons de commencer, sans extension.',
    // Import déjà proposé à l'étape 4 : il ne revient pas à l'étape 5
    startSubNoImport: 'Deux façons de commencer. Vous pourrez ajouter vos images plus tard.',
    startsNoImport: ['Partir d’une démo vide', 'Partir d’un modèle'],
    starts: ['Importer des images', 'Partir d’un modèle', 'Partir d’une démo vide'],
    desktop:
      'La capture se fait sur un ordinateur : ouvrez TutoClick sur votre poste de travail pour créer votre première démo.',
    soonBadge: 'Bientôt disponible',
    cats: 'Catégories de modèles',
    newDemo: 'Nouvelle démo',
    onb: 'Prise en main',
    sCapture: 'Capturer une première démo',
    sPublish: 'Publier et partager une démo',
    sBrand: 'Personnaliser l’espace',
    sExt: 'Installer l’extension',
    create: 'Créer une démo',
    createHelp: 'Capturez votre logiciel avec l’extension, ou importez des écrans.',
    // ON-01 : le bouton est dans l'état vide, à gauche du panneau
    createLeft: 'Commencez par votre première démo, à\u00a0gauche',
    capture: 'Capturer',
    soon: 'Bientôt',
    example: 'Voir un exemple',
  },
};

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  for (const lang of ['fr', 'en']) {
    for (const width of [1440, 390]) {
      // D5 (12/12) : l'outil est 100 % français ; un ancien choix « English » (fd.locale, profiles.locale) est ignoré
      const T = TXT.fr;
      const tag = `[préférence ${lang} ${width} ${THEME}]`;
      let extSoon = false;
      const ctx = await themedContext(b, {
        viewport: { width, height: width < 1024 ? 844 : 900 },
        locale: lang === 'en' ? 'en-GB' : 'fr-FR',
      });
      await ctx.addInitScript((l) => {
        try {
          if (!sessionStorage.getItem('onb02.init')) {
            sessionStorage.setItem('onb02.init', '1');
            localStorage.setItem('fd.locale', l);
          }
        } catch {
          /* stockage indisponible */
        }
      }, lang);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const axe = async (label) => {
        const v = (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;
        ok(v.length === 0, `${tag} axe : ${label} (${v.map((x) => x.id).join(', ')})`);
      };
      const shot = async (name) => {
        if (!SHOTS) return;
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `${SHOTS}/onb02-${name}-${lang}-${width}${sfx}.png`, fullPage: true });
      };
      const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      const heading = (name) => page.getByRole('heading', { level: 1, name, exact: true });
      const focusedOnTitle = () =>
        page
          .waitForFunction(() => document.activeElement === document.querySelector('h1.obx-h1'), null, {
            timeout: 3000,
          })
          .then(() => true)
          .catch(() => false);

      // ===== §4 : <html lang> des pages hors connexion =====
      const outCtx = await themedContext(b, { viewport: { width, height: 844 } });
      await outCtx.addInitScript((l) => localStorage.setItem('fd.locale', l), lang);
      const outPage = await outCtx.newPage();
      const out = seed();
      out.signedOut = true;
      await install(outPage, out);
      for (const route of ['login', 'signup', 'forgot-password']) {
        await outPage.goto(`${APP}/#/${route}`);
        await outPage.locator('main, form').first().waitFor();
        await outPage
          .waitForFunction(() => document.documentElement.lang === 'fr', null, { timeout: 3000 })
          .catch(() => {});
        const got = await outPage.evaluate(() => document.documentElement.lang);
        const langBtn = await outPage
          .getByRole('button', { name: /English|Français|Changer de langue/ })
          .count();
        ok(
          got === 'fr' && langBtn === 0,
          `${tag} D5 : <html lang="fr"> sur /${route}, sans bouton de langue (${got}, ${langBtn})`,
        );
      }
      await outCtx.close();

      // ===== Assistant, extension pas encore disponible =====
      const state = seed();
      const t = state.tables;
      if (lang === 'en') t.profiles[0].locale = 'en';
      await install(page, state);
      await page.goto(`${APP}/#/onboarding`);
      await page.getByRole('progressbar').waitFor();
      await page.getByRole('button', { name: T.continue, exact: true }).click();

      // §5 : erreur du nom de l'espace
      await heading(T.wsTitle).waitFor();
      // N-06 : un nom est proposé d'après l'adresse ; vidé, il redevient obligatoire
      await page.getByLabel(T.wsName).fill('');
      await page.getByRole('button', { name: T.continue, exact: true }).click();
      const err = page.locator('#obx-name-err');
      await err.waitFor();
      const input = page.getByLabel(T.wsName);
      const errInfo = await err.evaluate((el) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--fd-color-danger)';
        document.body.append(probe);
        const danger = getComputedStyle(probe).color;
        probe.remove();
        return { cls: el.className, danger: getComputedStyle(el).color === danger, text: el.textContent };
      });
      ok(
        errInfo.text === T.wsRequired && errInfo.cls.includes('fd-error') && errInfo.danger,
        `${tag} §5 : « ${T.wsRequired} » en .fd-error, couleur danger (${JSON.stringify(errInfo)})`,
      );
      ok(
        (await input.getAttribute('aria-invalid')) === 'true' &&
          (await input.getAttribute('aria-describedby')) === 'obx-name-err' &&
          (await input.evaluate((el) => document.activeElement === el)),
        `${tag} §5 : aria-invalid, description liée, focus sur le champ`,
      );
      await axe('étape 2 en erreur');
      await shot('2-erreur');
      await input.fill('Agence fictive');
      await page.keyboard.press('Enter');
      await heading(T.useTitle).waitFor();
      await page.getByRole('button', { name: T.continue, exact: true }).click();

      // §1 : étape 4 ouverte sur l'import
      await heading(T.importTitle).waitFor();
      ok(await focusedOnTitle(), `${tag} étape 4 : focus sur le titre`);
      ok(
        (await page.getByText(T.soonBadge, { exact: true }).count()) === 0 &&
          (await page.getByRole('button', { name: T.extInstead }).count()) === 0 &&
          (await heading(T.extTitle).count()) === 0,
        `${tag} §1 : ni « ${T.soonBadge} » ni lien vers l’extension`,
      );
      ok(
        (await page.getByText(width < 1024 ? T.phoneLine : T.soonLine, { exact: true }).count()) === 1 &&
          (await page.getByText(width < 1024 ? T.soonLine : T.phoneLine, { exact: true }).count()) === 0 &&
          (await page.getByRole('button', { name: T.noImport }).count()) === 1 &&
          (await page.getByRole('button', { name: T.continue, exact: true }).count()) === 0,
        `${tag} §1 : une seule phrase sur l’extension, « ${T.noImport} », pas de « ${T.continue} »`,
      );
      // Extension pas encore publiée : la ligne de l'étape 4 le dit (sert au §6, où « Bientôt » n'existe plus)
      extSoon = (await page.getByRole('button', { name: T.noImport }).count()) === 1;
      const desk = page.locator('.obx-desk');
      ok(
        (await desk.count()) === 0,
        `${tag} lot B : pas de bandeau « sur ordinateur » au-dessus de l’import à l’étape 4`,
      );
      ok(await noHScroll(), `${tag} étape 4 : pas de défilement horizontal`);
      await axe('étape 4 (import)');
      await shot('4-import');
      const wsId = t.workspaces.find((w) => w.name === 'Agence fictive')?.id;
      ok(!!wsId, `${tag} espace créé à l’étape 2`);

      // Le choix d'une image crée la démo et ouvre l'éditeur
      const png = await page.screenshot({ clip: { x: 0, y: 0, width: 200, height: 120 } });
      const before = t.demos.length;
      await page
        .locator('#onboarding-file')
        .setInputFiles({ name: 'ecran-1.png', mimeType: 'image/png', buffer: png });
      await page.waitForURL(/\/demos\/[^/]+\/edit\?guide=1$/);
      ok(t.demos.length === before + 1, `${tag} §1 : une image choisie, démo créée, éditeur ouvert`);

      // Reprise directe à l'étape 4 (espace déjà créé), puis « Continuer sans importer » → 5 B
      const resume = async (step, noExt = false) => {
        await page.goto(`${APP}/#/`);
        await page.evaluate(
          ({ step, wsId, noExt }) =>
            sessionStorage.setItem(
              'fd.onb.step',
              JSON.stringify({
                step,
                firstName: 'Alice',
                job: '',
                name: 'Agence fictive',
                uses: [],
                wsId,
                noExt,
              }),
            ),
          { step, wsId, noExt },
        );
        // Chargement complet (adresse neuve) : l'assistant relit l'étape et le profil (extension détectée ou non)
        await page.goto(`${APP}/?r=${Date.now()}#/onboarding`);
        await page.getByRole('progressbar').waitFor();
      };
      await resume(3);
      await heading(T.importTitle).waitFor();
      await page.getByRole('button', { name: T.noImport }).click();

      // §2 B : trois choix, pas de bouton principal
      await heading(T.startTitle).waitFor();
      ok(await focusedOnTitle(), `${tag} étape 5 B : focus sur le titre`);
      ok(
        (await page.locator('.obx-sub').innerText()) === T.startSubNoImport,
        `${tag} étape 5 B : sous-titre`,
      );
      const starts = page.locator('.obx-starts .obx-start b');
      ok(
        JSON.stringify(await starts.allInnerTexts()) === JSON.stringify(T.startsNoImport) &&
          (await page.locator('.obx-start__tile svg').count()) === 2 &&
          (await page.locator('.obx-files').count()) === 0,
        `${tag} étape 5 B : l’import n’est pas reproposé, la démo vide en premier, autre illustration (${(await starts.allInnerTexts()).join(' | ')})`,
      );
      ok(
        (await page.locator('.obx-actions .fd-btn--primary').count()) === 0 &&
          (await page.locator('.obx-actions').getByRole('button', { name: T.back }).count()) === 1 &&
          (await page.locator('.obx-actions').getByRole('button', { name: T.openSpace }).count()) === 1,
        `${tag} étape 5 B : « ${T.back} » et « ${T.openSpace} », pas de bouton principal`,
      );
      ok(
        (await page.locator('.obx-desk').count()) === 0,
        `${tag} lot B : pas de bandeau « sur ordinateur » à l’étape 5 après l’import`,
      );
      ok(await noHScroll(), `${tag} étape 5 B : pas de défilement horizontal`);
      await axe('étape 5 B');
      await shot('5b');

      // Démo vide : créée puis éditeur
      const n0 = t.demos.length;
      await page.getByRole('button', { name: new RegExp(T.starts[2]) }).click();
      await page.waitForURL(/\/demos\/[^/]+\/edit$/);
      const blank = t.demos[t.demos.length - 1];
      ok(
        t.demos.length === n0 + 1 && !t.steps.some((s) => s.demo_id === blank.id),
        `${tag} §2 B : « ${T.starts[2]} » crée une démo sans étape et ouvre l’éditeur`,
      );

      // Modèle : « Nouvelle démo » › Modèles
      await resume(4, true);
      await heading(T.startTitle).waitFor();
      await page.getByRole('button', { name: new RegExp(T.starts[1]) }).click();
      await page.waitForURL((u) => u.hash === '#/');
      ok(
        await page
          .getByRole('navigation', { name: T.cats })
          .waitFor({ timeout: 8000 })
          .then(() => true)
          .catch(() => false),
        `${tag} §2 B : « ${T.starts[1]} » ouvre les modèles`,
      );
      await page.keyboard.press('Escape');

      // Import depuis l'étape 5 B
      await resume(4, true);
      await heading(T.startTitle).waitFor();
      const n1 = t.demos.length;
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: new RegExp(T.starts[0]) }).click();
      await (await chooser).setFiles({ name: 'ecran-2.png', mimeType: 'image/png', buffer: png });
      await page.waitForURL(/\/edit\?guide=1$/);
      ok(t.demos.length === n1 + 1, `${tag} §2 B : « ${T.starts[0]} » crée la démo et ouvre l’éditeur`);

      // « Ouvrir mon espace » → Démos
      await resume(4, true);
      await heading(T.startTitle).waitFor();
      await page.getByRole('button', { name: T.openSpace }).click();
      await page.waitForURL((u) => u.hash === '#/');
      ok(true, `${tag} §2 B : « ${T.openSpace} » mène à Démos`);

      // ===== Extension disponible (déjà détectée) : étape 4 inchangée, 5 A sans démo d'exemple =====
      t.profiles[0].extension_seen_at = new Date().toISOString();
      await resume(3);
      await heading(T.extTitle).waitFor();
      ok(
        (await page.getByRole('button', { name: T.continue, exact: true }).count()) === 1 &&
          (await page.getByRole('button', { name: T.extSkip }).count()) === 1,
        `${tag} extension disponible : étape 4 avec « ${T.continue} » et « ${T.extSkip} »`,
      );
      await axe('étape 4 (extension)');
      await page.getByRole('button', { name: T.continue, exact: true }).click();
      await heading(T.captureTitle).waitFor();
      ok(
        (await page.getByText(T.seeSample).count()) === 0 &&
          (await page.locator('.obx-starts').count()) === 0,
        `${tag} §2 A : « ${T.captureTitle} », sans « ${T.seeSample} »`,
      );
      await axe('étape 5 A');
      await shot('5a');
      await resume(3);
      await heading(T.extTitle).waitFor();
      await page.getByRole('button', { name: T.extSkip }).click();
      await heading(T.startTitle).waitFor();
      // L'import n'a pas été proposé à l'étape 4 : il est dans les trois choix
      ok(
        JSON.stringify(await page.locator('.obx-starts .obx-start b').allInnerTexts()) ===
          JSON.stringify(T.starts) && (await page.locator('.obx-sub').innerText()) === T.startSub,
        `${tag} « ${T.extSkip} » mène à l’étape 5 B, avec l’import`,
      );

      // ===== §6 : carte « Prise en main », espace sans démo =====
      const st2 = seed();
      if (lang === 'en') st2.tables.profiles[0].locale = 'en';
      st2.tables.demos = [];
      st2.tables.steps = [];
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await install(page, st2);
      // Même avec un panneau laissé ouvert sur grand écran : en tiroir, il ne se rouvre pas seul (ON-01)
      if (width < 1024) await page.evaluate(() => localStorage.setItem('fd.onb.open.ws-1', '1'));
      await page.goto(`${APP}/?r=${Date.now()}#/`);
      // r109 B5 : sous 768 px, l'entrée est repliée dans « Actions de la page » (barre mobile), le bouton masqué
      const folded = width < 768;
      const toggle = folded
        ? page.locator('#onb-toggle')
        : page.getByRole('button', { name: new RegExp(`^${T.onb}`) });
      await toggle.waitFor({ state: folded ? 'attached' : 'visible' });
      // État vide de Démos (r109 A1) : « Nouvelle démo » puis « Voir un exemple »
      const empty = page.locator('.fd-es').first();
      await empty.waitFor();
      const labels = await empty.getByRole('button').allInnerTexts();
      // ON-01 : sous 768 px la pastille est dans « ⋯ » ; l'état vide porte un lien texte avec le vrai compte
      const lien = folded ? (labels.pop() ?? '').trim() : null;
      if (folded) ok(/^\S.* · 0\/6$/.test(lien) && lien.startsWith(T.onb), `${tag} ON-01 : lien « ${lien} »`);
      ok(
        labels.length === 2 && labels[0].trim() === T.newDemo && labels[1].trim() === T.example,
        `${tag} état vide de Démos : « ${T.newDemo} » puis « ${T.example} » (${labels.join(' | ')})`,
      );
      // ON-01 : espace neuf, le panneau s'ouvre seul à droite dès 1 024 px, jamais en tiroir par-dessus la page
      const seul = width >= 1024;
      if (seul) await page.locator('#onb-panel').waitFor();
      ok(
        ((await page.locator('#onb-panel').count()) === 1) === seul,
        `${tag} ON-01 : première arrivée, prise en main ${seul ? 'ouverte à droite' : 'fermée, l’accueil est visible'}`,
      );
      ok(
        (await page.locator('.fd-page-header .fd-btn--primary').count()) === 0 &&
          (await empty.locator('.fd-btn--primary').count()) === 1,
        `${tag} ON-01 : liste vide, un seul bouton plein, celui de l’état vide`,
      );
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
        if (folded) {
          // Le lien ouvre le tiroir ; à la fermeture, il reprend le focus
          await empty.locator('.onb-link').click();
          await page.getByRole('dialog', { name: T.onb }).waitFor();
          await page.keyboard.press('Escape');
          await page.getByRole('dialog', { name: T.onb }).waitFor({ state: 'detached' });
          ok(
            await empty.locator('.onb-link').evaluate((el) => el === document.activeElement),
            `${tag} ON-01 : le lien ouvre le tiroir, puis reprend le focus`,
          );
          await page.locator('.topbar .fd-page-header__more').click();
          await page
            .locator('.fd-page-header__menu')
            .getByRole('menuitem', { name: new RegExp(`^${T.onb}`) })
            .click();
        } else await toggle.click();
      }
      // Panneau à droite dès 1 024 px, tiroir modal en dessous
      const card = page.getByRole(width < 1024 ? 'dialog' : 'complementary', { name: T.onb });
      await card.waitFor();
      const next = card.locator('.onb-next');
      const extAvailable = !extSoon;
      ok(
        (await next.innerText()).includes(T.sCapture) &&
          (await next
            .getByRole('button', { name: extAvailable ? T.capture : T.create, exact: true })
            .count()) === (seul ? 0 : 1),
        `${tag} §6 : prochaine étape « ${T.sCapture} », ${seul ? 'sans bouton (l’état vide a le sien, ON-01)' : `bouton « ${extAvailable ? T.capture : T.create} »`}`,
      );
      // Recette UX : sans extension, l'aide de la prochaine étape suit « Créer une démo »
      if (!extAvailable)
        ok(
          (await next.locator('.onb-next__h').innerText()).trim() === (seul ? T.createLeft : T.createHelp),
          `${tag} §6 : aide « ${seul ? T.createLeft : T.createHelp} » sous la prochaine étape`,
        );
      const rows = (await card.locator('.onb-rows:not(.onb-rows--done) li').allInnerTexts()).map((x) =>
        x.replace(/\s+/g, ' ').trim(),
      );
      const at = (s) => rows.findIndex((r) => r.startsWith(s));
      ok(
        at(T.sPublish) >= 0 && at(T.sBrand) > at(T.sPublish),
        `${tag} §6 : « ${T.sBrand} » après « ${T.sPublish} » (${rows.join(' | ')})`,
      );
      if (!extAvailable)
        ok(
          rows.every((r) => !r.startsWith(T.sExt) && !r.includes(T.soon)),
          `${tag} §6 : « ${T.sExt} » absente, plus aucun « ${T.soon} » (r113)`,
        );
      await axe('carte « Prise en main »');
      await shot('prise-en-main');
      await (
        seul
          ? empty.getByRole('button', { name: T.newDemo, exact: true })
          : next.getByRole('button', { name: extAvailable ? T.capture : T.create, exact: true })
      ).click();
      ok(
        await page
          .getByRole('dialog', { name: T.newDemo })
          .waitFor({ timeout: 8000 })
          .then(() => true)
          .catch(() => false),
        `${tag} §6 : le bouton ouvre « ${T.newDemo} »`,
      );

      ok(errors.length === 0, `${tag} aucune erreur JS (${errors.join(' | ')})`);
      await ctx.close();
    }
  }
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
