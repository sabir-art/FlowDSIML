/**
 * Recette L48-A (spec docs/ux/specs/l48a-navigation.md §1, §4, §5, §6, §7). Données fictives.
 *  - barre latérale : Contenus, Formation, Utilitaires (Extension, Centre d'aide, Paramètres) ; plus de
 *    Leads, Membres ni Plans ; deux nav ; «\u202fEspace · n membres\u202f» ; Paramètres actif sur /settings/* ;
 *  - modale Extension (non détectée, puis détectée) ; Centre d'aide ouvre le tiroir ;
 *  - Utilisation : aucun prix ni offre, jauges à 2, 82 et 100 %, «\u202fDemander plus à la DSI\u202f» avec le lien
 *    du support (masqué sans lien) ; /settings/plans et /settings/soon redirigés ;
 *  - textes : aucun «\u202fWorkspace\u202f», «\u202f€\u202f» ni «\u202ffacturation\u202f» dans fr.json.
 * Usage : node e2e/l48a-navigation.e2e.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install } = require('./fake-supabase.cjs');
const { seedMaquette } = require('./maquette-data.cjs');
const { measureBadges, checkBadges } = require('./badge-check.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const MB = 1024 * 1024;

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const open = async (route, seed, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    // Ces cas portent sur l'entrée « Extension » : la ligne d'invitation (EXT-CARD-01, testée par
    // carte-extension.e2e) est déjà masquée, sinon elle remplace l'entrée tant que l'extension n'est pas détectée
    await ctx.addInitScript(() => localStorage.setItem('fd.extCard', 'dismissed'));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const data = seedMaquette();
    if (seed) seed(data);
    const state = await install(page, data);
    await page.goto(`${APP}${route}`);
    return { page, state, ctx };
  };

  // ===== §1 Barre latérale =====
  {
    const { page, ctx } = await open('/#/');
    const main = page.getByRole('navigation', { name: 'Navigation principale' });
    await main.waitFor();
    const utils = page.getByRole('navigation', { name: 'Utilitaires' });
    const names = (await main.locator('.fd-nav__item').allTextContents()).map((s) => s.trim());
    // centre-formation-clarte §2.1 : « Centre de formation » en tête de la section Formation, avant « Apprenants »
    ok(
      names.join('|') === 'Démos|Sandbox|Médiathèque|Analytics|Centre de formation|Apprenants', // L48-G : entrée Sandbox
      `Contenus puis Formation : ${names.join(', ')}`,
    );
    ok(
      await main.evaluate((nav) => {
        const kids = [...nav.children];
        const sec = kids.findIndex((k) => k.classList.contains('fd-nav__section'));
        const center = kids.findIndex((k) => k.textContent.trim() === 'Centre de formation');
        return sec >= 0 && center === sec + 1 && !!kids[center].querySelector('svg.lucide-school');
      }),
      '« Centre de formation » juste sous le titre Formation, icône school',
    );
    ok(
      (await utils.locator('.fd-nav__item').allTextContents()).map((s) => s.trim()).join('|') ===
        'Extension|Centre d’aide|Paramètres|Thème sombre',
      'Utilitaires : Extension, Centre d’aide, Paramètres, Thème sombre (BAS-01 §1)',
    );
    await page.calme();
    const side = await page.locator('#sidebar').innerText();
    ok(
      !/\bLeads\b|\bMembres\b|\bPlans\b|Workspace/.test(side),
      'ni Leads, ni Membres, ni Plans, ni «\u202fWorkspace\u202f»',
    );
    ok(
      (await main.locator('[aria-current="page"]').textContent()).trim() === 'Démos',
      'page active : aria-current sur «\u202fDémos\u202f»',
    );
    ok(
      /^Espace · \d+ membres?$/.test(await page.locator('.ws-text small').innerText()),
      'sous-titre «\u202fEspace · n membres\u202f»',
    );

    // §7 : « Extension » est un lien vers sa page (voir extension.e2e) ; plus de fenêtre
    ok(
      ((await utils.getByRole('link', { name: 'Extension' }).getAttribute('href')) || '').endsWith(
        '#/extension',
      ) && (await utils.getByRole('button', { name: 'Extension' }).count()) === 0,
      'Extension : lien vers la page Extension',
    );

    // Centre d'aide : ouvre le tiroir
    await utils.getByRole('button', { name: 'Centre d’aide' }).click();
    await page.getByRole('complementary', { name: 'Aide' }).waitFor();
    ok(true, 'Centre d’aide ouvre le tiroir d’aide');
    await page.keyboard.press('Escape');

    // Paramètres : actif sur toutes les pages /settings/*
    await utils.getByRole('link', { name: 'Paramètres' }).click();
    await page.waitForURL(/settings\/workspace/);
    for (const r of ['/#/settings/workspace', '/#/settings/glossary', '/#/settings/profile']) {
      await page.goto(`${APP}${r}`);
      await page.locator('.st-nav').waitFor();
      ok(
        (await utils.locator('[aria-current="page"]').textContent())?.trim() === 'Paramètres',
        `Paramètres actif sur ${r}`,
      );
    }
    // Retour client : intitulés de groupe = étiquettes (non cliquables), 24 px au-dessus, entrées serrées
    {
      const g = await page.evaluate(() => {
        const grps = [...document.querySelectorAll('.st-nav .st-nav__grp')];
        // r119 : « Marque » n'a plus qu'une entrée ; on mesure le premier groupe (après le 1er) qui en a deux
        const k = Math.max(
          1,
          grps.findIndex((g, i) => i > 0 && g.querySelectorAll('.st-nav__item').length > 1),
        );
        const lab = grps[k].querySelector('.st-nav__title');
        const items = [...grps[k].querySelectorAll('.st-nav__item')];
        const r = (el) => el.getBoundingClientRect();
        const ls = getComputedStyle(lab);
        return {
          fs: ls.fontSize,
          tt: ls.textTransform,
          lh: ls.lineHeight,
          toFirst: Math.round(r(items[0]).top - r(lab).bottom),
          itemColor: getComputedStyle(items[0]).color,
          muted: (() => {
            const i = document.createElement('i');
            i.style.color = 'var(--fd-color-text-muted)';
            document.body.append(i);
            const c = getComputedStyle(i).color;
            i.remove();
            return c;
          })(),
          // Sous le padding haut de la colonne (72 px, aligné sous le PageHeader)
          firstTop: Math.round(
            r(grps[0]).top -
              r(grps[0].parentElement).top -
              parseFloat(getComputedStyle(grps[0].parentElement).paddingTop),
          ),
          tag: lab.tagName,
          role: grps[k].getAttribute('role'),
          named: grps[k].getAttribute('aria-labelledby') === lab.id,
          cursor: getComputedStyle(lab).cursor,
          above: Math.round(r(lab).top - r(grps[k - 1]).bottom),
          inner: items.length > 1 ? Math.round(r(items[1]).top - r(items[0]).bottom) : 0,
        };
      });
      ok(
        g.tag === 'P' && g.role === 'group' && g.named && g.cursor === 'default',
        '§18.3 : titre de groupe (p) qui nomme le groupe, sans pointeur',
      );
      ok(
        // Hauteur de ligne naturelle, comme dans les maquettes du lot 1 (superposition)
        g.fs === '11px' && g.tt === 'uppercase',
        `NAV-02 : titre de groupe en 11 px, capitales (${g.fs} ${g.tt})`,
      );
      ok(
        g.above === 24 && g.toFirst === 6 && g.inner === 2 && g.firstTop === 0,
        `§18.3 : 24 px avant le titre (${g.above}), 6 px jusqu'au premier élément (${g.toFirst}), 2 px entre éléments (${g.inner}), rien au-dessus du premier groupe (${g.firstTop})`,
      );
      ok(g.itemColor === g.muted, `NAV-02 : éléments au repos en text-muted (${g.itemColor})`);
    }
    // Retour client : au moins 16 px entre les blocs du corps de modale (Assistance IA)
    await page.goto(`${APP}/#/settings/ai`);
    await page.getByRole('switch', { name: 'Activer l’Assistance IA' }).click();
    const ai = page.getByRole('dialog', { name: 'Activer l’Assistance IA ?' });
    await ai.waitFor();
    // La mesure attend la fin de l'animation d'ouverture (échelle) de la modale
    await ai.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    {
      const gap = await ai.locator('.ai-consent').evaluate((el) => {
        const k = [...el.children].filter((c) => c.getBoundingClientRect().height > 0);
        let min = Infinity;
        for (let i = 1; i < k.length; i++)
          min = Math.min(min, k[i].getBoundingClientRect().top - k[i - 1].getBoundingClientRect().bottom);
        return Math.round(min);
      });
      ok(gap >= 16, `§18.2 : modale Assistance IA, ${gap} px entre l’information et la case (16 au moins)`);
    }
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  // Extension détectée ; éditeur : pas d'entrée «\u202fCentre de formation\u202f» (droits inchangés)
  {
    const { page, ctx } = await open('/#/', (d) => {
      d.tables.profiles[0].extension_seen_at = '2026-11-02T10:00:00Z';
      d.tables.members[0].role = 'editor';
    });
    await page.getByRole('navigation', { name: 'Navigation principale' }).waitFor();
    ok(
      (await page.getByRole('link', { name: 'Centre de formation', exact: true }).count()) === 0,
      'éditeur : pas de «\u202fCentre de formation\u202f»',
    );
    await page.getByRole('link', { name: 'Extension', exact: true }).click();
    await page.getByRole('heading', { name: 'L’extension est prête' }).waitFor();
    await page.getByRole('link', { name: 'Démarrer une capture' }).click();
    await page.getByRole('dialog', { name: /Nouvelle démo/ }).waitFor();
    ok(
      true,
      'Extension détectée : «\u202fDémarrer une capture\u202f» (r110) ouvre «\u202fNouvelle démo\u202f»',
    );
    await ctx.close();
  }

  // ===== §6 Utilisation =====
  {
    const { page, ctx } = await open('/#/settings/plans', (d) => {
      d.storageUsage = { media: 300 * MB, videos: 160 * MB, voices: 40 * MB };
    });
    await page.waitForURL(/settings\/usage/);
    ok(true, '/settings/plans redirige vers Utilisation');
    await page.locator('.us-row').first().waitFor();
    const text = await page.locator('main').innerText();
    ok(!/€|Plan |facturation|Business|Choisir/i.test(text), 'aucun prix, nom d’offre ni paiement');
    ok(
      (await page.getByRole('navigation', { name: 'Fil d’Ariane' }).innerText())
        .replace(/\s+/g, ' ')
        .trim() === 'Espace Utilisation',
      'fil d’Ariane «\u202fEspace › Utilisation\u202f»',
    );
    ok((await page.locator('.us-row:not(.us-emails)').count()) === 7, 'sept lignes de quota');
    // L48-03 : voix de synthèse et sous-titres, deux lignes distinctes (minutes)
    ok(
      (await page.locator('.us-row', { hasText: 'Voix de synthèse' }).getByRole('meter').count()) === 1 &&
        /0 sur\s5\smin/.test(await page.locator('.us-row', { hasText: 'Sous-titres' }).innerText()),
      'voix de synthèse et sous-titres : deux jauges en minutes',
    );
    // NAV-02 §11.7.2 : actif = fond nav-active, texte text en 600, aria-current, ni ombre ni bordure ;
    // survol = fond nav-hover, texte text, 500
    const tok = (v) =>
      page.evaluate((name) => {
        const i = document.createElement('i');
        i.style.color = `var(${name})`;
        document.body.append(i);
        const c = getComputedStyle(i).color;
        i.remove();
        return c;
      }, v);
    const [navActive, navHover, textColor] = [
      await tok('--fd-color-nav-active'),
      await tok('--fd-color-nav-hover'),
      await tok('--fd-color-text'),
    ];
    const active = await page.locator('.st-nav a[aria-current="page"]').evaluate((el) => {
      const c = getComputedStyle(el);
      return {
        bg: c.backgroundColor,
        color: c.color,
        w: c.fontWeight,
        sh: c.boxShadow,
        bw: c.borderTopWidth,
      };
    });
    ok(
      active.bg === navActive &&
        active.color === textColor &&
        active.w === '600' &&
        active.sh === 'none' &&
        active.bw === '0px',
      `Paramètres : entrée active nav-active, text, 600, sans ombre ni bordure (${JSON.stringify(active)})`,
    );
    await page.addStyleTag({ content: '*{transition:none!important}' });
    await page.locator('.st-nav a.st-nav__item:not([aria-current])').first().hover();
    const hov = await page.evaluate(() => {
      const h = getComputedStyle(document.querySelector('.st-nav a.st-nav__item:not([aria-current]):hover'));
      return { bg: h.backgroundColor, color: h.color, w: h.fontWeight, sh: h.boxShadow };
    });
    ok(
      hov.bg === navHover &&
        hov.bg !== active.bg &&
        hov.color === textColor &&
        hov.w === '500' &&
        hov.sh === 'none',
      `Paramètres\u00a0: survol nav-hover, text, 500, distinct de l'actif (${JSON.stringify(hov)})`,
    );
    await page.mouse.move(0, 0);
    const storage = page.locator('.us-row', { hasText: 'Stockage' });
    ok(
      (await storage.getByRole('meter').getAttribute('aria-valuenow')) === '100' &&
        (await storage.getByRole('meter').getAttribute('aria-label')) ===
          'Stockage\u00a0: 100\u00a0% utilisés',
      'stockage : jauge à 100 %, nom «\u202fStockage : 100 % utilisés\u202f»',
    );
    ok(
      /Limite atteinte/.test(await storage.innerText()),
      'stockage : «\u202fLimite atteinte\u202f» en texte',
    );
    // BADGE-01 : « Limite atteinte » en pastille framboise
    checkBadges(
      ok,
      await page.evaluate(measureBadges, { root: '.us-row', dark: false }),
      { 'Limite atteinte': 'framboise', 'Bientôt atteinte': 'orange' },
      'Utilisation :',
    );
    // PLAN-01 §3 (spec 6289263a) : l'effet de la jauge pleine, avec où libérer de la place
    ok(
      /Nouveaux imports bloqués\s?: libérez de la place dans la médiathèque\./.test(
        await storage.innerText(),
      ),
      'stockage : conséquence écrite',
    );
    ok(
      /Médiathèque 300\sMo · vidéos 160\sMo · voix 40\sMo/.test(await storage.innerText()),
      'détail par type',
    );
    const ai = page.locator('.us-row', { hasText: 'Assistance IA' });
    ok(
      (await ai.getByRole('meter').getAttribute('aria-valuenow')) === '2' &&
        !/atteinte/.test(await ai.innerText()),
      'Assistance IA : 2 %, sans pastille',
    );
    // Décision UX du 22/11 : la remise à zéro est dite une fois, sous «\u202fRessources du mois\u202f»
    // AD-08 (26/12) : la date fictive (1er décembre) est passée, la page annonce le mois suivant
    const auj = new Date();
    const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(
      new Date(auj.getFullYear(), auj.getMonth() + 1, 1),
    );
    ok(
      new RegExp(`Remise à zéro le 1er ${mois}\\.`).test(
        await page.getByRole('region', { name: 'Ressources du mois' }).locator('.stg-sec__head').innerText(),
      ) &&
        (await page.locator('.stg-sec__head h2').allTextContents()).join('|') ===
          'Contenu et équipe|Ressources du mois',
      'deux sections ; remise à zéro le 1er du mois sous «\u202fRessources du mois\u202f»',
    );
    const pub = page.locator('.us-row', { hasText: 'Démos publiées' });
    ok(
      (await pub.getByRole('meter').count()) === 0 && /sans limite/.test(await pub.innerText()),
      'démos publiées : «\u202fsans limite\u202f», sans jauge',
    );
    ok(
      /24 mois/.test(await page.locator('.us-row', { hasText: 'Conservation' }).innerText()),
      'conservation : 24 mois',
    );
    ok(
      (await page.getByRole('link', { name: 'Demander plus à la DSI' }).count()) === 0,
      'sans lien du support : pas de demande',
    );
    ok(
      (await page.getByRole('link', { name: 'Renseigner le lien du support' }).getAttribute('href')) ===
        '#/settings/workspace',
      'U2 : propriétaire sans lien du support : «\u202fRenseigner le lien du support\u202f»',
    );
    const axe = await new AxeBuilder({ page }).analyze();
    ok(axe.violations.length === 0, `axe : Utilisation (${axe.violations.map((v) => v.id).join(', ')})`);
    await ctx.close();
  }
  {
    const { page, ctx, state } = await open('/#/settings/usage', (d) => {
      d.tables.workspaces[0].settings = {
        ...d.tables.workspaces[0].settings,
        helpContact: 'dsi@acme.example',
      };
    });
    await page.locator('.us-row').first().waitFor();
    state.ai.used = 410;
    await page.reload();
    const ai = page.locator('.us-row', { hasText: 'Assistance IA' });
    await ai.getByRole('meter').waitFor();
    ok(
      (await ai.getByRole('meter').getAttribute('aria-valuenow')) === '82' &&
        /Bientôt atteinte/.test(await ai.innerText()),
      'Assistance IA : 82 %, «\u202fBientôt atteinte\u202f»',
    );
    checkBadges(
      ok,
      await page.evaluate(measureBadges, { root: '.us-row', dark: false }),
      { 'Limite atteinte': 'framboise', 'Bientôt atteinte': 'orange' },
      'Utilisation (quota proche) :',
    );
    ok(
      (await page.getByRole('link', { name: 'Demander plus à la DSI' }).getAttribute('href')) ===
        `mailto:dsi@acme.example?subject=${encodeURIComponent('Demande de quota\u00a0: Acme Analytics')}`,
      '«\u202fDemander plus à la DSI\u202f» : lien du support, objet prérempli',
    );
    await page.goto(`${APP}/#/settings/soon`);
    await page.waitForURL(/settings\/workspace/);
    ok(true, '/settings/soon redirige vers Général');
    await ctx.close();
  }

  // ===== Vocabulaire =====
  const fr = fs.readFileSync(path.join(__dirname, '../src/locales/fr.json'), 'utf8');
  const values = [...fr.matchAll(/":\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\{\{[^}]*\}\}/g, ''));
  ok(!values.some((v) => /workspace/i.test(v)), 'fr.json : aucun «\u202fWorkspace\u202f» visible');
  ok(
    !values.some((v) => /€|facturation/i.test(v)),
    'fr.json : aucun «\u202f€\u202f» ni «\u202ffacturation\u202f»',
  );

  // ===== LOGO-01 (§16.5) : logo complet de 400 px sur la connexion, logo compact de 40 px sous 480 px =====
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    // Ces cas portent sur l'entrée « Extension » : la ligne d'invitation (EXT-CARD-01, testée par
    // carte-extension.e2e) est déjà masquée, sinon elle remplace l'entrée tant que l'extension n'est pas détectée
    await ctx.addInitScript(() => localStorage.setItem('fd.extCard', 'dismissed'));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, { ...seedMaquette(), signedOut: true });
    await page.goto(`${APP}/#/login`);
    const logo = page.locator('.auth-logo-link img:visible');
    await logo.first().waitFor();
    const info = await logo.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), alt: el.getAttribute('alt') };
      }),
    );
    ok(
      width >= 480
        ? info.length === 1 &&
            info[0].w === 400 &&
            Math.abs(info[0].h - (400 * 260) / 803.5) <= 1 &&
            info[0].alt === 'TutoClick, porté par la DSIML'
        : info.length === 1 && info[0].h === 40 && Math.abs(info[0].w - Math.round((40 * 742) / 204)) <= 1,
      `connexion ${width} px : ${width >= 480 ? 'logo complet de 400 px' : 'logo compact de 40 px'} (${JSON.stringify(info)})`,
    );
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
