/**
 * SAVE-01 (docs/ux/recettes/enregistrement-reprise/rapport.md, 6e3c6d5) : l'état d'enregistrement de l'en-tête
 * de l'éditeur est toujours visible et entier dès 1 024 px.
 * À 1 024, 1 280 et 1 440 px, pour « Enregistrement… », « Enregistré » et l'échec ; D5 (12/12) : la passe « EN » garde un
 * ancien choix « English » (fd.locale, locale des lignes) et vérifie que l'en-tête reste en français :
 *  - le role="status" est entier dans la boîte de .ed-state (et dans l'écran) ;
 *  - le texte annoncé est le texte entier (échec : texte long en sr-only, texte court à l'écran, infobulle) ;
 *  - l'icône d'état est présente (loader-circle, cloud-check, cloud-off) ;
 *  - pas de défilement horizontal ;
 *  - D3 (BADGE-01) : le statut de publication est une pastille StatusBadge sans point, au ton et au libellé de la
 *    liste des démos (brouillon : neutre, « Brouillon »), jamais coupée ;
 *  - dès 1 024 px : auteur · pastille · état sur la ligne d'état ; sous 1 280 px, « Démos » réduit à sa flèche
 *    (aria-label gardé) ; repli d'une colonne trop étroite (forcée) : pastille sur la ligne du titre, auteur masqué,
 *    une seule pastille affichée.
 *  - D3 (retouche) : sous 1 280 px, onglets inactifs en icônes de 32 px (libellé en infobulle et en aria-label),
 *    l'onglet actif garde son libellé ; à 1 024 px, un titre long garde au moins 12 caractères avant « … » ;
 *    crayon à 4 px du titre.
 * Données fictives, faux Supabase. Usage : [SHOTS_DIR=…] node e2e/entete-enregistrement.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

const TEXT = {
  fr: {
    saving: 'Enregistrement…',
    saved: 'Enregistré',
    error: 'Non enregistré · nouvel essai automatique',
    short: 'Non enregistré',
    back: 'Retour aux démos',
    draft: 'Brouillon',
  },
};
const ICON = { saving: 'lucide-loader-circle', saved: 'lucide-cloud-check', error: 'lucide-cloud-off' };

/** Mesures de l'en-tête, dans la page. */
function measure() {
  const st = document.querySelector('.ed-state');
  const live = st?.querySelector('[role="status"]');
  const save = st?.querySelector('.ed-save');
  if (!st || !live || !save) return null;
  const a = st.getBoundingClientRect();
  const r = live.getBoundingClientRect();
  // Texte annoncé : le contenu du role="status" sans ce qui est aria-hidden
  let spoken = '';
  const walk = (n) => {
    if (n.nodeType === 3) spoken += n.textContent;
    else if (n.nodeType === 1 && n.getAttribute('aria-hidden') !== 'true') n.childNodes.forEach(walk);
  };
  live.childNodes.forEach(walk);
  const visible = [...live.querySelectorAll(':scope > [aria-hidden="true"]')]
    .map((e) => e.textContent)
    .join('');
  const icon = save.querySelector('svg');
  const author = st.querySelector('.ed-state__author');
  // La pastille affichée (une seule : ligne d'état, ou ligne du titre en repli)
  const pub = [...document.querySelectorAll('.ed-tt .ed-state__st')].find(
    (e) => e.getClientRects().length > 0,
  );
  const title = document.querySelector('.ed-title');
  const back = document.querySelector('.ed-bar__l .fd-back');
  const shown = (e) => !!e && e.getClientRects().length > 0 && e.getBoundingClientRect().width > 1;
  return {
    whole: r.left >= a.left - 0.5 && r.right <= a.right + 0.5 && r.width > 0,
    inScreen: r.left >= 0 && r.right <= window.innerWidth,
    oneLine: r.height <= 20,
    spoken: spoken.replace(/\s+/g, ' ').trim(),
    shortText: visible || live.textContent,
    icon: icon ? [...icon.classList].find((c) => c.startsWith('lucide-') && c !== 'lucide') : null,
    iconSize: icon ? Number(icon.getAttribute('width')) : 0,
    iconHidden: icon?.getAttribute('aria-hidden') === 'true',
    tip: save.getAttribute('data-tip'),
    color: getComputedStyle(save).color,
    weight: getComputedStyle(save).fontWeight,
    authorShown: shown(author),
    pubShown: shown(pub),
    pubText: pub?.textContent.trim() ?? '',
    pubBadge: !!pub?.classList.contains('fd-status-badge'),
    pubTone: pub ? ([...pub.classList].find((c) => /^fd-status-badge--/.test(c)) ?? '') : '',
    pubWhole: !!pub && pub.scrollWidth <= pub.clientWidth + 0.5,
    pubDot: !!pub?.querySelector('i, [class*="dot"]'),
    pubOnTitleLine: !!pub?.closest('.ed-tt__line'),
    pubCount: [...document.querySelectorAll('.ed-tt .ed-state__st')].filter(
      (e) => e.getClientRects().length > 0,
    ).length,
    titleTip: title?.getAttribute('title') ?? null,
    titleValue: title?.value ?? null,
    backText: back ? back.textContent.trim() : null,
    backLabel: back?.getAttribute('aria-label') ?? null,
    titleW: Math.round(title?.getBoundingClientRect().width ?? 0),
    pageScroll: document.documentElement.scrollWidth > window.innerWidth,
  };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const lang of ['fr', 'en']) {
    const T = TEXT.fr;
    for (const width of [1024, 1280, 1440]) {
      const state = seed();
      // Langue du profil (l'app la reprend à la connexion)
      for (const rows of Object.values(state.tables))
        if (Array.isArray(rows)) for (const row of rows) if (row && 'locale' in row) row.locale = lang;
      const ctx = await b.newContext({
        viewport: { width, height: 800 },
        locale: lang === 'fr' ? 'fr-FR' : 'en-GB',
      });
      await ctx.addInitScript((l) => {
        try {
          localStorage.setItem('fd.locale', l);
        } catch {}
      }, lang);
      const p = await ctx.newPage();
      p.on('pageerror', (e) => {
        if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
      });
      await install(p, state);
      // PATCH des étapes : retenus (« Enregistrement… ») ou refusés (500) à la demande
      let mode = 'pass';
      let release = () => {};
      await p.route('**/rest/v1/steps**', async (r) => {
        if (r.request().method() !== 'PATCH') return r.fallback();
        if (mode === 'hold') await new Promise((res) => (release = res));
        if (mode === 'fail')
          return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur"}' });
        return r.fallback();
      });
      await p.goto(`${APP}/#/demos/${DEMO}/edit`);
      await p.waitForSelector('.ed-state [role="status"]');
      const panel = await openTool(p, 'step');
      // INSPECTOR v1.1 : le titre de l'étape est le champ « Nom » du panneau Étape
      const title = panel.locator('#st-title');
      await title.waitFor();
      const tag = `${lang.toUpperCase()} ${width} px`;
      const narrow = width < 1280;

      const check = async (st) => {
        const m = await p.evaluate(measure);
        const want = st === 'error' ? T.error : T[st];
        ok(
          !!m && m.whole && m.inScreen && m.oneLine,
          `${tag}, ${st} : role="status" entier dans .ed-state, sur une ligne (${JSON.stringify(m && { whole: m.whole, inScreen: m.inScreen, oneLine: m.oneLine })})`,
        );
        ok(m?.spoken === want, `${tag}, ${st} : texte annoncé entier « ${m?.spoken} »`);
        if (st === 'error')
          ok(
            m.shortText === T.short && m.tip === T.error && m.weight === '500',
            `${tag}, échec : « ${m.shortText} » à l'écran, infobulle « ${m.tip} », graisse ${m.weight}`,
          );
        ok(
          m?.icon === ICON[st] && m.iconSize === 14 && m.iconHidden,
          `${tag}, ${st} : icône ${m?.icon} de ${m?.iconSize} px, aria-hidden`,
        );
        ok(!m?.pageScroll, `${tag}, ${st} : pas de défilement horizontal`);
        return m;
      };

      // Enregistré (état de départ, une fois les écritures de l'ouverture faites)
      await p.waitForFunction(
        (s) => document.querySelector('.ed-state [role="status"]')?.textContent === s,
        T.saved,
        {
          timeout: 8000,
        },
      );
      const saved = await check('saved');
      ok(
        saved.pubShown &&
          saved.pubBadge &&
          saved.pubTone === 'fd-status-badge--neutral' &&
          saved.pubText === T.draft &&
          saved.pubWhole &&
          !saved.pubDot,
        `${tag} : statut en pastille neutre « ${saved.pubText} », sans point, entière (${JSON.stringify({ tone: saved.pubTone, whole: saved.pubWhole, dot: saved.pubDot })})`,
      );
      ok(
        saved.authorShown &&
          !saved.pubOnTitleLine &&
          saved.pubCount === 1 &&
          saved.titleTip === saved.titleValue &&
          (narrow ? saved.backText === '' : saved.backText !== '') &&
          saved.backLabel === T.back,
        `${tag} : auteur · pastille · état sur la ligne d’état${narrow ? ', « Démos » réduit à sa flèche' : ''} (${JSON.stringify({ author: saved.authorShown, titleLine: saved.pubOnTitleLine, badges: saved.pubCount, back: saved.backText, label: saved.backLabel, titre: saved.titleW })})`,
      );
      // Repli : colonne forcée sous 260 px (zoom du navigateur, grands caractères)
      if (width === 1024) {
        const narrowCol = await p.addStyleTag({ content: '.mk .ed-bar__l { max-width: 250px; }' });
        await p.waitForTimeout(100);
        const f = await p.evaluate(measure);
        ok(
          !f.authorShown && f.pubOnTitleLine && f.pubCount === 1 && f.whole && f.oneLine,
          `${tag} : repli d’une colonne de 250 px (pastille sur la ligne du titre, auteur masqué, état entier) (${JSON.stringify({ author: f.authorShown, titleLine: f.pubOnTitleLine, badges: f.pubCount, whole: f.whole })})`,
        );
        if (SHOTS) await p.locator('.ed-bar').screenshot({ path: `${SHOTS}/entete-${lang}-repli.png` });
        await narrowCol.evaluate((el) => el.remove());
        await p.waitForTimeout(100);
      }
      if (SHOTS)
        await p.locator('.ed-bar').screenshot({ path: `${SHOTS}/entete-${lang}-${width}-saved.png` });

      // Enregistrement… (PATCH retenu)
      mode = 'hold';
      await title.fill(`Titre ${lang} ${width}`);
      await p.waitForFunction(
        (s) => document.querySelector('.ed-state [role="status"]')?.textContent === s,
        T.saving,
        {
          timeout: 5000,
        },
      );
      await check('saving');
      if (SHOTS)
        await p.locator('.ed-bar').screenshot({ path: `${SHOTS}/entete-${lang}-${width}-saving.png` });
      mode = 'fail';
      release();

      // Échec (500)
      await p.waitForFunction(() => !!document.querySelector('.ed-save--error'), null, { timeout: 5000 });
      await check('error');
      if (SHOTS)
        await p.locator('.ed-bar').screenshot({ path: `${SHOTS}/entete-${lang}-${width}-error.png` });
      mode = 'pass';
      await ctx.close();
    }
  }
  // Mouvement réduit : l'icône d'enregistrement ne tourne pas
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 800 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await install(p, seed());
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForSelector('.ed-state [role="status"]');
    const anim = await p.evaluate(() => {
      const save = document.querySelector('.ed-save');
      save.className = 'ed-save ed-save--saving';
      return getComputedStyle(save.querySelector('svg')).animationName;
    });
    ok(anim === 'none', `mouvement réduit : l'icône ne tourne pas (${anim})`);
    await ctx.close();
  }
  // ===== D3 (retouche) : onglets en icônes sous 1 280 px, titre long, crayon à 4 px =====
  const LONG = 'Démo CRM du service commercial Europe';
  // Titre court en plus : le titre tient en entier (cas des polices plus étroites de la CI), même écart attendu
  const CASES = [
    [1024, LONG],
    [1440, LONG],
    [1440, 'Démo CRM'],
  ];
  for (const lang of ['fr', 'en']) {
    for (const [width, title] of CASES) {
      const state = seed();
      state.tables.demos.find((d) => d.id === DEMO).title = title;
      for (const rows of Object.values(state.tables))
        if (Array.isArray(rows)) for (const row of rows) if (row && 'locale' in row) row.locale = lang;
      const ctx = await b.newContext({
        viewport: { width, height: 800 },
        locale: lang === 'fr' ? 'fr-FR' : 'en-GB',
      });
      await ctx.addInitScript((l) => {
        try {
          localStorage.setItem('fd.locale', l);
        } catch {}
      }, lang);
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      await install(p, state);
      await p.goto(`${APP}/#/demos/${DEMO}/edit`);
      await p.waitForSelector('.ed-state [role="status"]');
      await p.waitForTimeout(400);
      const tag = `${lang.toUpperCase()} ${width} px${title === LONG ? '' : ', titre court'}`;
      const m = await p.evaluate(() => {
        const i = document.querySelector('.ed-title');
        const cs = getComputedStyle(i);
        // Largeur du texte mesurée dans la page, avec la police du champ
        const span = document.createElement('span');
        span.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cs.font};letter-spacing:${cs.letterSpacing}`;
        document.body.append(span);
        const w = (t) => {
          span.textContent = t;
          return span.getBoundingClientRect().width;
        };
        // Largeur du texte dans le champ, sans arrondi (clientWidth est entier : un titre entier passait pour coupé)
        const inner =
          i.getBoundingClientRect().width -
          parseFloat(cs.borderLeftWidth) -
          parseFloat(cs.borderRightWidth) -
          parseFloat(cs.paddingLeft) -
          parseFloat(cs.paddingRight);
        const full = w(i.value);
        const cut = full > inner + 0.5;
        let visible = i.value.length;
        if (cut) {
          const dots = w('…');
          visible = 0;
          while (visible < i.value.length && w(i.value.slice(0, visible + 1)) + dots <= inner) visible++;
        }
        span.remove();
        const r = i.getBoundingClientRect();
        const pen = document.querySelector('.ed-tt__pen').getBoundingClientRect();
        // Bord du texte : bordure comprise (transparente au repos, elle compte dans l'écart réel)
        const textEnd = cut
          ? r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth)
          : r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) + full;
        const tabs = [...document.querySelectorAll('.ed-tabs :is(button, a)')].map((e) => ({
          w: Math.round(e.getBoundingClientRect().width),
          icon: e.classList.contains('is-icon'),
          name: e.getAttribute('aria-label') || e.textContent.trim(),
          tip: e.getAttribute('data-tip'),
          text: e.textContent.trim(),
          active: e.getAttribute('aria-checked') === 'true',
        }));
        return { visible, cut, penGap: Math.round((pen.left - textEnd) * 10) / 10, tabs };
      });
      if (width < 1280) {
        const inactive = m.tabs.filter((x) => !x.active);
        const active = m.tabs.find((x) => x.active);
        ok(
          inactive.length === 4 &&
            inactive.every((x) => x.icon && x.w === 32 && x.text === '' && x.name && x.tip === x.name),
          `${tag} : onglets inactifs en icônes de 32 px, libellé en aria-label et en infobulle (${inactive.map((x) => `${x.name} ${x.w}`).join(', ')})`,
        );
        ok(
          !!active && !active.icon && active.text === active.name,
          `${tag} : l'onglet actif garde son libellé (« ${active?.text} »)`,
        );
        ok(m.visible >= 12, `${tag} : titre long, ${m.visible} caractères avant « … » (12 au moins)`);
      } else if (title !== LONG) {
        ok(!m.cut, `${tag} : titre entier, sans « … »`);
      } else {
        ok(
          m.tabs.every((x) => !x.icon && x.text),
          `${tag} : onglets avec leur libellé`,
        );
      }
      ok(Math.abs(m.penGap - 4) <= 0.5, `${tag} : crayon à ${m.penGap} px du titre (4)`);
      if (SHOTS)
        await p.locator('.ed-bar').screenshot({
          path: `${SHOTS}/entete-titre-${title === LONG ? 'long' : 'court'}-${lang}-${width}.png`,
        });
      await ctx.close();
    }
  }

  // ===== Lot F (F3) : le titre survolé ne touche plus la ligne d'état ; pastille compacte, dans sa ligne =====
  for (const theme of ['light', 'dark']) {
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' }, theme);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, seed());
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.locator('.ed-tt .ed-title').hover();
    const mesure = () =>
      p.evaluate(() => {
        const box = (e) => {
          const r = e.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, h: r.height };
        };
        const vue = (e) => e.getClientRects().length > 0;
        const pastille = [...document.querySelectorAll('.ed-tt .ed-state__st')].find(vue);
        return {
          titre: box(document.querySelector('.ed-tt .ed-title')),
          cadre: getComputedStyle(document.querySelector('.ed-tt .ed-title')).borderTopColor,
          pastille: box(pastille),
          ligne: box(pastille.closest('.ed-state, .ed-tt__line')),
          etat: box(document.querySelector('.ed-tt .ed-state')),
          barre: box(document.querySelector('.ed-bar')),
        };
      });
    const m = await mesure();
    const dans = (x, y) => x.top >= y.top - 0.5 && x.bottom <= y.bottom + 0.5;
    ok(
      m.cadre !== 'rgba(0, 0, 0, 0)' && m.pastille.top - m.titre.bottom >= 6,
      `lot F, ${theme} : ${m.pastille.top - m.titre.bottom} px entre le cadre du titre survolé et la pastille`,
    );
    ok(
      m.pastille.h === 18 && dans(m.pastille, m.ligne) && dans(m.etat, m.barre) && dans(m.titre, m.barre),
      `lot F, ${theme} : pastille de 18 px, dans sa ligne (${JSON.stringify(m)})`,
    );
    if (SHOTS)
      await p.screenshot({
        path: `${SHOTS}/entete-survol-${theme}.png`,
        clip: { x: 0, y: 0, width: 480, height: 64 },
      });
    // Repli : la pastille monte sur la ligne du titre
    await p.addStyleTag({ content: '.mk .ed-bar__l { max-width: 260px }' });
    await p.waitForFunction(() => document.querySelector('.ed-tt__badge')?.getClientRects().length > 0);
    const r = await mesure();
    ok(
      r.pastille.h === 18 && dans(r.pastille, r.ligne) && r.etat.top - r.pastille.bottom >= 6,
      `lot F, ${theme}, repli : pastille de 18 px, dans la ligne du titre (${JSON.stringify(r)})`,
    );
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
