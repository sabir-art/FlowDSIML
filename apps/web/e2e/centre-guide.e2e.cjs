/**
 * Centre de formation, guide v2 (docs/ux/propositions/centre-formation-clarte §2.4 et §2.4 bis) : carte en 3 étapes
 * au-dessus des deux colonnes de la page du centre. Faux Supabase, données fictives.
 *  - vide : étape 1 « À faire maintenant », « Créer une formation » ouvre la fenêtre sur le champ de la nouvelle
 *    formation, pas d'avertissement en double ;
 *  - formations sans centre publié : étape 1 faite, étape 3 à faire ;
 *  - tout fait : une ligne, « Masquer le guide » gardé après rechargement ;
 *  - 1 024, 1 280 et 1 440 px : titre sur une ligne, aide sur 2 lignes au plus, bouton dans son étape, liste sous
 *    880 px de carte ; 390 px ; sombre ; ancien choix « English » ignoré (D5, 12/12).
 * Usage : [SHOTS_DIR=…] node e2e/centre-guide.e2e.cjs
 */
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Mesures de la carte : disposition, lignes des titres et des aides, boutons dans leur étape. */
function measure() {
  const card = document.querySelector('.cfg-guide');
  const steps = [...card.querySelectorAll('.cfg-guide__step')];
  const lines = (el) => {
    const lh = parseFloat(getComputedStyle(el).lineHeight);
    return Math.round(el.getBoundingClientRect().height / lh);
  };
  const tops = new Set(steps.map((s) => Math.round(s.getBoundingClientRect().top)));
  return {
    // Largeur intérieure de la carte : celle que lit la requête de conteneur (seuil 880 px)
    width: Math.round(
      card.clientWidth -
        parseFloat(getComputedStyle(card).paddingLeft) -
        parseFloat(getComputedStyle(card).paddingRight),
    ),
    columns: tops.size === 1 && steps.length === 3,
    titles: steps.map((s) => lines(s.querySelector('.cfg-guide__title'))),
    helps: steps.map((s) => lines(s.querySelector('.cfg-guide__help'))),
    buttonsIn: steps.every((s) => {
      const b = s.querySelector('button');
      if (!b) return true;
      const r = b.getBoundingClientRect();
      const o = s.getBoundingClientRect();
      return r.left >= o.left && r.right <= o.right && r.top >= o.top && r.bottom <= o.bottom;
    }),
    states: steps.map((s) => s.className.match(/is-(done|now|later|warn)/)[1]),
    labels: steps.map((s) => s.querySelector('.cfg-guide__state')?.textContent ?? ''),
    sr: steps.map((s) => s.querySelector('.sr-only')?.textContent ?? ''),
    above:
      card.getBoundingClientRect().bottom <= document.querySelector('.cfg14').getBoundingClientRect().top,
    // Recette UX : même écart qu'entre deux sections de la colonne (20 px)
    gapBelow: Math.round(
      document.querySelector('.cfg14').getBoundingClientRect().top - card.getBoundingClientRect().bottom,
    ),
    gapSections: (() => {
      const kids = [...document.querySelectorAll('.cfg14 .col > *')].map((x) => x.getBoundingClientRect());
      return Math.round(kids[1].top - kids[0].bottom);
    })(),
    wide:
      Math.abs(
        card.getBoundingClientRect().width - document.querySelector('.cfg14').getBoundingClientRect().width,
      ) < 2,
  };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const dangling = [];
  const open = async (mode, { width = 1440, theme = 'light', lang = 'fr', keep } = {}) => {
    const ctx = keep || (await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' }));
    if (!keep)
      await ctx.addInitScript(
        ([t, l]) => {
          localStorage.setItem('fd.theme', t);
          if (l === 'en') localStorage.setItem('fd.locale', 'en');
        },
        [theme, lang],
      );
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    // A11Y-09 : dès le premier rendu (chargement compris), un aria-describedby ne pointe jamais dans le vide
    await p.addInitScript(() => {
      const seen = (window.__danglingRefs = []);
      const scan = () => {
        for (const el of document.querySelectorAll('[aria-describedby]'))
          for (const id of el.getAttribute('aria-describedby').split(/\s+/).filter(Boolean))
            if (!document.getElementById(id) && !seen.includes(id)) seen.push(id);
      };
      new MutationObserver(scan).observe(document, { subtree: true, childList: true, attributes: true });
    });
    const s = seed();
    seedCenterTables(s, {
      empty: mode === 'empty' || mode === 'pubEmpty',
      published: mode === 'done' || mode === 'pubEmpty',
      publishedEmpty: mode === 'pubEmpty',
    });
    // La langue suit le profil de la personne
    if (lang === 'en') s.tables.profiles[0].locale = 'en';
    await install(p, s);
    await p.goto(`${APP}/#/center`);
    await p.locator('.cfg-guide').waitFor();
    await p.waitForFunction(() => document.getAnimations().every((x) => x.playState !== 'running'));
    for (const id of await p.evaluate(() => window.__danglingRefs))
      if (!dangling.includes(id)) dangling.push(id);
    return { p, ctx, s };
  };

  // ===== r112 à 390 px : la raison du bouton grisé passe sous le titre (barre sur deux lignes) =====
  for (const theme of ['light', 'dark']) {
    const { p, ctx } = await open('empty', { width: 390, theme });
    const r = await p.evaluate(() => {
      const under = document.querySelector('.cfg-pub-why--under');
      const title = document.querySelector('.fd-page-header__title');
      const vis = (e) => !!e && e.getClientRects().length > 0;
      return {
        text: under?.textContent,
        shown: vis(under),
        side: vis(document.querySelector('#cfg-pub-why')),
        below: vis(under) && under.getBoundingClientRect().top >= title.getBoundingClientRect().bottom - 1,
        scroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      };
    });
    ok(
      r.text === 'Créez une formation pour publier' && r.shown && !r.side && r.below && r.scroll,
      `r112 390 ${theme} : la raison passe sous le titre, sans défilement horizontal (${JSON.stringify(r)})`,
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `r112-390-${theme}.png`) });
    await ctx.close();
  }

  // ===== r126 : centre publié sans formation, l'étape 3 n'est pas « Fait » =====
  for (const [width, theme] of [
    [1440, 'light'],
    [1440, 'dark'],
    [390, 'light'],
    [390, 'dark'],
  ]) {
    const { p, ctx } = await open('pubEmpty', { width, theme });
    const m = await p.evaluate(measure);
    const tone = await p.evaluate(() => {
      const st = document.querySelectorAll('.cfg-guide__step')[2].querySelector('.cfg-guide__state');
      const probe = document.createElement('i');
      probe.style.color = 'var(--fd-color-warning)';
      document.body.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(st).color === want;
    });
    ok(
      m.states.join() === 'now,later,warn' &&
        norm(m.labels[2]) === 'En ligne, mais vide : créez une formation.' &&
        tone &&
        !m.labels.some((l) => norm(l) === 'Fait'),
      `r126 ${width} ${theme} : étape 3 en attention, jamais « Fait » (${m.states.join(', ')} · ${norm(m.labels[2])})`,
    );
    // Recette UX (20/12) : sous 480 px, adresse sans le domaine sur sa ligne (entière en infobulle), coupée par
    // « … » ; « n modifications non publiées » sur la ligne suivante, en entier
    if (width < 480) {
      const u = await p.evaluate(() => {
        // r109 B5 : sous 768 px, l'adresse et les modifications sont dans le sous-titre, sous la barre
        const a = document.querySelector(':is(.fd-page-header, .fd-page-header__sub) .cfg-url');
        const pend = document.querySelector(':is(.fd-page-header, .fd-page-header__sub) .cfg-pending');
        const r = a.getBoundingClientRect();
        const prev = a.previousElementSibling?.getBoundingClientRect();
        return {
          text: a.innerText.trim(),
          title: a.getAttribute('title'),
          ownLine: !prev || r.top >= prev.bottom - 1,
          inside: r.right <= document.documentElement.clientWidth,
          ellipsis: getComputedStyle(a).textOverflow,
          pendLine: !pend || pend.getBoundingClientRect().top >= r.bottom - 1,
          pendWhole: !pend || pend.scrollWidth <= pend.clientWidth + 1,
        };
      });
      ok(
        u.text === '/c/mission-locale-exemple' &&
          u.title === 'https://demos.tutoclick.example/#/c/mission-locale-exemple' &&
          u.ownLine &&
          u.inside &&
          u.ellipsis === 'ellipsis' &&
          u.pendLine &&
          u.pendWhole,
        `${width} ${theme} : adresse courte sur sa ligne, modifications dessous (${JSON.stringify(u)})`,
      );
    }
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `r126-${width}-${theme}.png`) });
    await ctx.close();
  }

  // ===== Vide : étape 1 à faire, « Créer une formation » ouvre la fenêtre en création =====
  for (const width of [1024, 1280, 1440]) {
    const { p, ctx } = await open('empty', { width });
    const m = await p.evaluate(measure);
    ok(m.states.join() === 'now,later,later', `${width} vide : étapes ${m.states.join(', ')}`);
    ok(norm(m.labels[0]) === 'À faire maintenant', `${width} vide : « À faire maintenant » écrit`);
    ok(
      m.sr.slice(1).every((x) => x === 'Plus tard'),
      `${width} vide : « Plus tard » lu`,
    );
    ok(m.above && m.wide, `${width} : carte au-dessus des deux colonnes, sur toute la largeur`);
    ok(
      m.gapBelow === m.gapSections,
      `${width} : écart guide / colonnes = écart entre sections (${m.gapBelow} / ${m.gapSections} px)`,
    );
    ok(
      m.columns === m.width >= 880,
      `${width} : ${m.columns ? '3 colonnes' : 'liste'} pour ${m.width} px intérieurs (seuil 880)`,
    );
    ok(
      m.titles.every((x) => x === 1),
      `${width} : titres sur une ligne (${m.titles.join(', ')})`,
    );
    ok(
      m.helps.every((x) => x <= (m.columns ? 2 : 1)),
      `${width} : aide sur ${m.columns ? '2 lignes' : '1 ligne'} au plus (${m.helps.join(', ')})`,
    );
    ok(m.buttonsIn, `${width} : bouton entièrement dans son étape`);
    ok((await p.locator('.warn14').count()) === 0, `${width} vide : pas d'avertissement en double`);
    ok(
      (await p.getByRole('button', { name: 'Publier le centre' }).getAttribute('aria-describedby')) ===
        'cfg-pub-why cfg-why' && (await p.locator('#cfg-why.cfg-guide__step.is-now').count()) === 1,
      `${width} vide : « Publier le centre » inactif décrit par sa raison et par l'étape à faire`,
    );
    // r112 : le bouton grisé dit pourquoi. Recette du lot B r109 (UX, 24/12) : sur une ligne, plus de texte dans la
    // barre (rien n'en sort, le titre n'est jamais coupé) ; la raison est en info-bulle et en aria-describedby. Sous le
    // titre sur deux lignes ou en barre compacte
    const why = await p.evaluate(() => {
      const vis = (e) => !!e && e.getClientRects().length > 0;
      const side = document.querySelector('#cfg-pub-why');
      const under = document.querySelector('.cfg-pub-why--under');
      const btn = [...document.querySelectorAll('.fd-page-header button')].find((b) =>
        /Publier le centre/.test(b.textContent),
      );
      const shown = vis(side) ? side : vis(under) ? under : null;
      return {
        text: (shown || side)?.textContent,
        where: vis(side) ? 'bouton' : vis(under) ? 'dessous' : 'aucun',
        below:
          vis(side) && btn
            ? side.getBoundingClientRect().top >= btn.getBoundingClientRect().bottom &&
              Math.abs(side.getBoundingClientRect().right - btn.getBoundingClientRect().right) <= 1
            : null,
        size: shown ? getComputedStyle(shown).fontSize : null,
        title: (() => {
          const t = document.querySelector('.fd-page-header__title');
          return t.scrollWidth <= t.clientWidth + 1;
        })(),
      };
    });
    ok(
      why.text === 'Créez une formation pour publier' &&
        (why.where === 'aucun' || why.size === '12px') &&
        (width >= 1024 ? why.where === 'aucun' && why.title : why.where !== 'aucun'),
      `r112 ${width} : « Publier le centre » grisé dit pourquoi ${width >= 1024 ? '(info-bulle et aria-describedby, rien dans la barre), titre entier' : 'sous le titre'} (${JSON.stringify(why)})`,
    );
    if (width === 1440) {
      await p.locator('.cfg-pub').hover();
      // Info-bulle commune (aria-hidden : la raison est déjà lue par aria-describedby)
      const tip = await p
        .locator('.fd-tooltip')
        .waitFor({ timeout: 2000 })
        .then(() => p.locator('.fd-tooltip').innerText())
        .catch(() => null);
      ok(
        tip === 'Créez une formation pour publier',
        `r112 1440 : la raison en info-bulle du bouton grisé (${tip})`,
      );
      await p.mouse.move(0, 0);
    }
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `guide-vide-${width}.png`) });
    if (width === 1440) {
      const axe = await new AxeBuilder({ page: p }).include('.cfg-guide').analyze();
      ok(axe.violations.length === 0, `axe : guide (${axe.violations.map((v) => v.id).join(', ')})`);
      // Bouton du guide (l'état vide des formations visibles a le sien depuis r109 A1)
      const create = p.locator('.cfg-guide').getByRole('button', { name: 'Créer une formation' });
      ok(
        (await create.getAttribute('class')).includes('primary'),
        'vide : « Créer une formation » en bouton principal',
      );
    }
    // Centre ouvert directement, sans être passé par Apprenants : la fenêtre a sa mise en forme
    await p.locator('.cfg-guide').getByRole('button', { name: 'Créer une formation' }).click();
    const field = p.getByRole('textbox', { name: 'Nom de la nouvelle formation' });
    await field.waitFor();
    ok(
      await field.evaluate((el) => el === document.activeElement),
      `${width} : la fenêtre s’ouvre sur le champ du nom`,
    );
    const pose = await p.locator('.l13-modal').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        position: s.position,
        fond: s.backgroundColor !== 'rgba(0, 0, 0, 0)',
        dedans: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
        voile: getComputedStyle(document.querySelector('.l13-scrim')).position,
      };
    });
    ok(
      pose.position === 'fixed' && pose.voile === 'fixed' && pose.fond && pose.dedans,
      `${width} : la fenêtre est posée au-dessus de la page, entière à l’écran (${JSON.stringify(pose)})`,
    );
    // Champ du nom : son texte d'aide tient en entier ; le message de la liste vide est dessous
    const champ = await field.evaluate((el) => {
      const g = document.createElement('canvas').getContext('2d');
      g.font = getComputedStyle(el).font;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const vide = document.querySelector('.gm-empty').getBoundingClientRect();
      return {
        largeur: Math.round(r.width),
        tient:
          g.measureText(el.placeholder).width <=
          el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
        dessous: vide.top >= r.bottom,
      };
    });
    ok(
      champ.tient && champ.dessous && (width < 600 || champ.largeur >= 280),
      `${width} : champ du nom assez large, message vide dessous (${JSON.stringify(champ)})`,
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `guide-formation-${width}.png`) });
    await ctx.close();
  }

  // ===== Formations, centre pas encore publié : étape 1 faite, étape 3 à faire =====
  {
    const { p, ctx } = await open('draft');
    const m = await p.evaluate(measure);
    ok(m.states.join() === 'done,done,now', `brouillon : étapes ${m.states.join(', ')}`);
    ok(
      norm(m.labels[0]) === 'Fait' && norm(m.labels[2]) === 'À faire maintenant',
      'brouillon : « Fait » écrit',
    );
    ok(
      (await p
        .locator('.cfg-guide__step')
        .first()
        .getByRole('button', { name: 'Gérer les formations' })
        .count()) === 1,
      'étape 1 faite : « Gérer les formations » en secondaire',
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'guide-brouillon-1440.png') });
    await ctx.close();
  }

  // ===== Tout fait : une ligne, « Masquer le guide » gardé =====
  {
    const { p, ctx } = await open('done');
    const g = p.locator('.cfg-guide--done');
    ok(
      norm(await g.innerText()).startsWith(
        'Les 3 étapes sont faites. Votre centre est publié ; la progression des apprenants est dans Apprenants.',
      ),
      'tout fait : la carte se replie en une ligne',
    );
    ok((await p.locator('.cfg-guide__step').count()) === 0, 'tout fait : plus d’étapes');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'guide-fait-1440.png') });
    await g.getByRole('button', { name: 'Masquer le guide' }).click();
    ok((await p.locator('.cfg-guide').count()) === 0, 'Masquer le guide : la carte disparaît');
    await p.reload();
    await p.locator('.cfg14').waitFor();
    await p.waitForTimeout(400);
    ok((await p.locator('.cfg-guide').count()) === 0, 'Masquer le guide : choix gardé après rechargement');
    // Le guide masqué se rouvre depuis l'aide de la page (?)
    await p.getByRole('button', { name: 'Aide', exact: true }).first().click();
    await p.getByRole('button', { name: /Rouvrir le guide du centre/ }).click();
    await p.locator('.cfg-guide').waitFor();
    ok(
      (await p.locator('.cfg-guide--done').count()) === 1,
      'aide : « Rouvrir le guide du centre » le réaffiche',
    );
    await p.reload();
    await p.locator('.cfg14').waitFor();
    await p.waitForTimeout(400);
    ok(
      (await p.locator('.cfg-guide').count()) === 1,
      'aide : le guide rouvert reste affiché après rechargement',
    );
    await ctx.close();
  }

  // ===== Sombre, 390 px, anglais =====
  {
    const { p, ctx } = await open('empty', { width: 1280, theme: 'dark' });
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'guide-vide-sombre-1280.png') });
    const now = await p
      .locator('.cfg-guide__step.is-now')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    ok(now !== 'rgba(0, 0, 0, 0)', `sombre : étape à faire sur fond de marque (${now})`);
    await ctx.close();
  }
  {
    const { p, ctx } = await open('empty', { width: 390 });
    const m = await p.evaluate(measure);
    ok(!m.columns && m.buttonsIn, '390 : étapes l’une sous l’autre, bouton dans son étape');
    ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      '390 : pas de défilement horizontal',
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'guide-vide-390.png') });
    await ctx.close();
  }
  {
    // D5 (12/12) : un ancien choix « English » (fd.locale, profiles.locale) est ignoré, l'outil reste en français
    const { p, ctx } = await open('empty', { lang: 'en' });
    const text = norm(await p.locator('.cfg-guide').innerText());
    ok(
      text.includes(
        'Votre centre de formation est la page où vos apprenants trouvent vos formations et suivent leur progression.',
      ) &&
        text.includes('Créez une formation') &&
        text.includes('Rendez-la visible ici') &&
        // r111 : la carte s'appelle « Sections » depuis le lot 2
        text.includes('Dans Sections, cochez-la et choisissez l’ordre.') &&
        !text.includes('Formations visibles') &&
        text.includes('Publiez le centre') &&
        text.includes('À faire maintenant') &&
        (await p.evaluate(() => document.documentElement.lang)) === 'fr',
      'ancien choix « English » : guide en français, <html lang="fr">',
    );
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'guide-vide-pref-en-1440.png') });
    await ctx.close();
  }

  ok(
    !dangling.length,
    `A11Y-09 : aucun aria-describedby vers un élément absent, chargement compris (${dangling.join(', ')})`,
  );
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();
