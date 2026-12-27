/**
 * Recette L48-G (spec docs/ux/specs/l48g-types.md §6), parties création et navigation. Données fictives.
 *  - « Nouvelle démo » en deux étapes : 3 types illustrés, flèches, sources filtrées, Retour sans perte,
 *    « Bientôt » pour les modèles absents ; type gardé dans le compte (préremplissage de l'extension) ;
 *  - barre latérale : Démos et Sandbox séparés ; filtre Type et badges ; page Sandbox ;
 *  - 390 px : cartes en liste ; axe (clair et sombre).
 * Usage : node e2e/l48g-types.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { pick, picked } = require('./_select.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

/** Trois démos : captures (seed), HTML (2 étapes html), Sandbox. */
function data() {
  const s = seed();
  const base = s.tables.demos[1];
  const ws = s.tables.workspaces[0].id;
  const html = {
    ...base,
    id: '0b5c1f0e-0000-4000-8000-0000000000f1',
    title: 'Fiche usager HTML',
    kind: 'guided',
  };
  const sb = {
    ...base,
    id: '0b5c1f0e-0000-4000-8000-0000000000f2',
    title: 'Portail à explorer',
    kind: 'sandbox',
  };
  // EXT-02 §4.1 : démo vidéo (une étape vidéo)
  const video = {
    ...base,
    id: '0b5c1f0e-0000-4000-8000-0000000000f3',
    title: 'Visite filmée',
    kind: 'guided',
  };
  s.tables.demos.push(html, sb, video);
  const st = (id, demo, i, kind) => ({
    id,
    demo_id: demo,
    workspace_id: ws,
    position: i,
    kind,
    title: `Page ${i + 1}`,
    image_path: null,
  });
  s.tables.steps.push(
    st('st-h1', html.id, 0, 'html'),
    st('st-h2', html.id, 1, 'html'),
    st('st-s1', sb.id, 0, 'html'),
    st('st-s2', sb.id, 1, 'html'),
    st('st-s3', sb.id, 2, 'html'),
    st('st-v1', video.id, 0, 'video'),
  );
  return s;
}

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const open = async (s, path = '/', width = 1440, scheme = 'light') => {
    const page = await (
      await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR', colorScheme: scheme })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    await page.goto(`${APP}/#${path}`);
    return page;
  };
  const axe = async (page, label) => {
    // Menu refermé et animations terminées avant de mesurer : le contraste est faussé pendant un fondu (CI chargée)
    await page.waitForFunction(() => document.getAnimations().every((x) => x.playState !== 'running'));
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    ok(bad.length === 0, `axe ${label} : ${bad.map((v) => v.id).join(', ') || '0 violation grave'}`);
  };

  // ===== Dialogue en deux étapes =====
  const s = data();
  const p = await open(s);
  await demosPretes(p);
  await p.getByRole('button', { name: 'Nouvelle démo' }).first().click();
  const nd = p.locator('dialog.new-demo-dialog[open]');
  await nd.waitFor();
  ok(
    await nd.evaluate((d) => {
      const ids = (d.getAttribute('aria-labelledby') || '').split(' ');
      const name = ids.map((i) => document.getElementById(i)?.textContent ?? '').join(' ');
      return ids.length === 2 && name.includes('Nouvelle démo') && name.includes('Étape 1 sur\u00a02');
    }),
    'titre annoncé avec « Étape 1 sur 2 »',
  );
  ok((await nd.locator('.fd-modal__sub').innerText()).includes('Étape 1 sur\u00a02'), 'Étape 1 sur 2');
  const radios = nd.getByRole('radio');
  ok(
    (await radios.count()) === 4 &&
      (await nd.locator('.nd-type b').allInnerTexts()).join('|') ===
        'Démo par captures|Page interactive|Sandbox|Démo vidéo',
    '4 types, « Démo vidéo » en dernier (EXT-02 §4.1)',
  );
  ok(
    (await nd.locator('.nd-type .nd-type__tile[aria-hidden="true"] > svg').count()) === 4,
    'tuiles d’icône aria-hidden (lot 2 : un choix par ligne, MODAL-01)',
  );
  ok((await nd.locator('.nd-type li').count()) === 0, 'écart 1 : aucun point fort');
  {
    // T5 (recette UX d991af6a, remplace le fond teinté de CHOIX-01) : type choisi avec un contour de 2 px couleur du
    // texte, fond surface, sans contour de couleur principale ; pastille cochée de 16 px sur la tuile ; aucune colonne
    // réservée : les tuiles s'alignent, choisies ou non
    const sel = await nd.locator('.nd-types__grid').evaluate((grid) => {
      const probe = (css) => {
        const i = document.createElement('i');
        i.style.background = css;
        grid.append(i);
        const c = getComputedStyle(i).backgroundColor;
        i.remove();
        return c;
      };
      const cards = [...grid.querySelectorAll('.nd-type')];
      const on = grid.querySelector('.nd-type.is-selected');
      const c = getComputedStyle(on);
      const check = on.querySelector('.nd-type__tile .nd-type__check');
      const tile = on.querySelector('.nd-type__tile').getBoundingClientRect();
      const cr = check?.getBoundingClientRect();
      return {
        bg: c.backgroundColor,
        surface: probe('var(--fd-color-surface)'),
        text: probe('var(--fd-color-text)'),
        bw: c.borderTopWidth,
        primary: probe('var(--fd-color-primary)'),
        bc: c.borderTopColor,
        bs: c.boxShadow,
        checks: grid.querySelectorAll('.nd-type__check').length,
        size: cr ? [Math.round(cr.width), Math.round(cr.height)] : null,
        // −3 px : la pastille déborde de 3 px en bas à droite de la tuile
        offset: cr ? [Math.round(cr.right - tile.right), Math.round(cr.bottom - tile.bottom)] : null,
        lefts: [...new Set(cards.map((x) => Math.round(x.firstElementChild.getBoundingClientRect().left)))],
        checked: on.querySelector('input').checked,
        radioVisible: getComputedStyle(on.querySelector('input')).opacity !== '0',
      };
    });
    ok(
      sel.bg === sel.surface &&
        sel.bc === sel.text &&
        sel.bw === '1px' &&
        sel.bs.includes(sel.text) &&
        sel.bs.includes('inset') &&
        sel.bs.includes(' 1px') &&
        sel.bc !== sel.primary &&
        !sel.bs.includes(sel.primary),
      `T5 : contour de 2 px couleur du texte (1 px + 1 px intérieur), fond surface, sans rose (${sel.bg} ; ${sel.bc} ; ${sel.bs})`,
    );
    ok(
      sel.checks === 1 && sel.size?.join() === '16,16' && sel.offset?.join() === '3,3',
      `CHOIX-01 : une pastille de 16 px en bas à droite de la tuile (${sel.size} ; ${sel.offset})`,
    );
    ok(sel.lefts.length === 1, `CHOIX-01 : tuiles alignées, choisies ou non (${sel.lefts.join(', ')})`);
    ok(sel.checked && !sel.radioVisible, 'CHOIX-01 : état porté par le bouton radio, sans colonne visible');
  }
  ok(await radios.first().isChecked(), 'par défaut : Démo par captures');
  await axe(p, 'nouvelle démo · étape 1');
  await radios.first().focus();
  await p.keyboard.press('ArrowRight');
  ok(
    await nd.getByRole('radio', { name: /Page interactive/ }).isChecked(),
    'flèche droite : Page interactive',
  );
  await p.keyboard.press('ArrowRight');
  ok(await nd.getByRole('radio', { name: /Sandbox/ }).isChecked(), 'flèche droite : Sandbox');
  await nd.getByRole('button', { name: 'Continuer', exact: true }).click();
  ok(
    (await nd.locator('.fd-modal__head h2').innerText()).includes('Nouveau Sandbox'),
    'étape 2 : « Nouveau Sandbox »',
  );
  ok(
    (await nd.getByRole('group', { name: 'Importer des images' }).count()) === 0 &&
      (await nd.getByRole('button', { name: /Générer avec/ }).count()) === 0 &&
      (await nd.getByRole('button', { name: /démo vide/ }).count()) === 0,
    'Sandbox : ni images, ni IA, ni démo vide',
  );
  ok(
    (await nd.locator('.nd-src', { hasText: 'Partir d’un modèle' }).count()) === 0 &&
      (await nd.locator('.nd-src.is-soon').count()) === 0,
    'Sandbox : « Partir d’un modèle » absent (r113)',
  );
  await p.waitForTimeout(200);
  ok(s.user.user_metadata.content_type === 'sandbox', 'type gardé dans le compte (extension)');
  await axe(p, 'nouvelle démo · étape 2');
  // Retour sans perte
  await pick(nd.getByLabel('Dossier'), { index: 1 }).catch(() => nd.page().keyboard.press('Escape'));
  const folderVal = await picked(nd.getByLabel('Dossier'));
  await nd.getByRole('button', { name: 'Retour' }).click();
  ok(await nd.getByRole('radio', { name: /Sandbox/ }).isChecked(), 'Retour : type conservé');
  await nd.getByRole('radio', { name: /captures/ }).check();
  await nd.getByRole('button', { name: 'Continuer', exact: true }).click();
  ok((await picked(nd.getByLabel('Dossier'))) === folderVal, 'Retour : dossier conservé');
  ok(
    (await nd.getByRole('group', { name: 'Importer des images' }).count()) === 1 &&
      (await nd.getByRole('button', { name: /Partir d’un modèle/ }).count()) === 1,
    'Captures : images et modèle',
  );
  // §18.4 : la source « Capturer avec l'extension » suit la publication de l'extension
  // (VITE_EXTENSION_URL) ; le test lit cet état au lieu de le supposer
  const ext = nd.locator('.nd-src', { hasText: 'Capturer avec l’extension' });
  // r113 : non publiée, la source est cachée (plus de ligne « Bientôt »)
  const published = (await ext.count()) === 1;
  ok(
    // Le modèle a un chevron ; la ligne de l'IA aussi, sauf désactivée (comme une ligne « Bientôt ») ;
    // « Partir d'une démo vide » aussi (dernière ligne, retours client du 24/11 §7) ;
    // les images sont une zone d'envoi (MEDIA-01 §18.3), sans chevron ; l'extension en a un
    // quand elle est publiée (sinon c'est une ligne « Bientôt », sans chevron)
    (await nd.locator('.nd-sources .nd-src__go').count()) +
      (await nd.locator('.nd-sources .nd-ai .nd-src[aria-disabled="true"]').count()) ===
      (published ? 4 : 3) &&
      (await nd
        .locator('.nd-sources > li')
        .last()
        .getByRole('button', { name: /Partir d’une démo vide/ })
        .count()) === 1 &&
      (await nd.locator('.nd-sources .nd-zone .fd-dz').count()) === 1 &&
      (await nd.getByRole('button', { name: 'Annuler' }).count()) === 1,
    'écart 2 : sources en liste avec chevron, Retour et Annuler',
  );
  // §18.4 : publiée, un bouton ; sinon, visible, désactivée, « Bientôt »
  ok(
    published
      ? (await ext.evaluate((el) => el.tagName)) === 'BUTTON' && !(await ext.innerText()).includes('Bientôt')
      : (await nd.getByText('Bientôt').count()) === 0,
    published
      ? '§18.4 : extension publiée, « Capturer avec l’extension » active'
      : '§18.4 : extension non publiée, source absente, aucun « Bientôt » (r113)',
  );
  await p.keyboard.press('Escape');

  // ===== Navigation, filtre Type et badges =====
  const nav = p.getByRole('navigation', { name: 'Navigation principale' });
  ok(
    (await nav.getByRole('link', { name: 'Démos' }).count()) === 1 &&
      (await nav.getByRole('link', { name: 'Sandbox' }).count()) === 1,
    'barre latérale : Démos et Sandbox',
  );
  // ICON-01 : un concept, une icône. « Sandbox » de la barre latérale porte l'icône du type (Box)
  ok(
    (await nav.getByRole('link', { name: 'Sandbox' }).locator('svg.lucide-box').count()) === 1,
    'ICON-01 : entrée « Sandbox » avec l’icône du type',
  );
  const titles = async () => p.locator('.demo-card h3').allInnerTexts();
  ok(!(await titles()).includes('Portail à explorer'), 'Démos : pas de Sandbox');
  const card = (title) => p.locator('.demo-card', { hasText: title });
  ok(
    (await card('Fiche usager HTML').locator('.ct-badge').innerText()).includes('Page interactive'),
    'badge « Page interactive »',
  );
  ok((await card('Onboarding').locator('.ct-badge').innerText()).includes('Captures'), 'badge « Captures »');
  // Retours client du 24/11 §5 (maquette retours-2411/pastilles) : pastilles colorées par type, aux
  // jetons --fd-type-*, 24 px, rayon 12, icône 16, libellé 12 en 600, bordure de 1 px, fond opaque
  {
    const tone = (title) =>
      card(title)
        .locator('.ct-badge')
        .evaluate((el) => {
          const cs = getComputedStyle(el);
          const type = [...el.classList]
            .find((c) => /^ct-badge--(captures|video|html|sandbox)$/.test(c))
            ?.slice(10);
          const probe = (v) => {
            const s = document.createElement('span');
            s.style.color = `var(${v})`;
            document.body.append(s);
            const c = getComputedStyle(s).color;
            s.remove();
            return c;
          };
          const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
          const lum = ([r, g, b]) => {
            const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const [hi, lo] = [lum(rgb(cs.color)), lum(rgb(cs.backgroundColor))].sort((a, b) => b - a);
          const svg = el.querySelector('svg');
          return {
            type,
            tokens:
              cs.backgroundColor === probe(`--fd-type-${type}-bg`) &&
              cs.color === probe(`--fd-type-${type}-fg`) &&
              cs.borderTopColor === probe(`--fd-type-${type}-border`),
            opaque: rgb(cs.backgroundColor).length === 3,
            ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10,
            h: el.getBoundingClientRect().height,
            radius: cs.borderTopLeftRadius,
            border: cs.borderTopWidth,
            font: `${cs.fontSize} ${cs.fontWeight}`,
            icon: svg.getBoundingClientRect().width,
            lucide: [...svg.classList].find((c) => c.startsWith('lucide-')),
            label: el.querySelector('span[aria-hidden]').textContent,
          };
        });
    const want = [
      ['Onboarding', 'captures', 'Captures', /^lucide-images$/],
      ['Fiche usager HTML', 'html', 'Page interactive', /^lucide-code/],
      ['Visite filmée', 'video', 'Vidéo', /^lucide-video$/],
    ];
    for (const [title, type, label, icon] of want) {
      const g = await tone(title);
      ok(
        g.type === type && g.tokens && g.opaque && g.label === label && icon.test(g.lucide),
        `pastille « ${label} » : jetons --fd-type-${type}-*, fond opaque, icône ${g.lucide}`,
      );
      ok(
        g.h === 24 && g.radius === '12px' && g.border === '1px' && g.font === '12px 600' && g.icon === 16,
        `pastille « ${label} » : 24 px, rayon 12, bordure 1 px, 12 px en 600, icône 16 (${JSON.stringify(g)})`,
      );
      ok(g.ratio >= 5.3, `pastille « ${label} » : contraste ${g.ratio}:1 (5,3 au moins)`);
    }
  }
  ok(
    (await card('Visite filmée').locator('.ct-badge').innerText()).includes('Vidéo') &&
      (await card('Visite filmée').locator('.ct-badge svg.lucide-video').count()) === 1,
    'badge « Vidéo » avec l’icône Video (EXT-02 §4.1)',
  );
  await p.getByRole('button', { name: /^Type\s*:/ }).click();
  ok(
    (await p.getByRole('menuitemradio').allInnerTexts()).map((x) => x.trim()).join('|') ===
      'Tous|Captures|Page interactive|Vidéo',
    'filtre Type : Tous, Captures, Page interactive, Vidéo',
  );
  // CHOIX-01 : pas de colonne de coche ; texte aligné à gauche sur chaque ligne, coche à droite de « Tous »
  {
    const rows = await p.getByRole('menuitemradio').evaluateAll((l) =>
      l.map((r) => {
        const range = document.createRange();
        range.selectNodeContents(r);
        const text = [...r.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        const tr = document.createRange();
        if (text) tr.selectNodeContents(text);
        return {
          checked: r.getAttribute('aria-checked'),
          left: text ? Math.round(tr.getBoundingClientRect().left - r.getBoundingClientRect().left) : -1,
          end: !!r.querySelector('.menu-item__end .menu-check'),
          vide: !!r.querySelector(':scope > span:empty, .menu-item__icon:empty'),
        };
      }),
    );
    ok(
      rows.every((r) => r.left === rows[0].left && !r.vide) &&
        rows[0].checked === 'true' &&
        rows[0].end &&
        rows.slice(1).every((r) => r.checked === 'false' && !r.end),
      `CHOIX-01, filtre Type : textes alignés, « Tous » coché avec la coche à droite (${JSON.stringify(rows)})`,
    );
  }
  await p.getByRole('menuitemradio', { name: 'Vidéo' }).click();
  ok(JSON.stringify(await titles()) === JSON.stringify(['Visite filmée']), 'filtre Type : Vidéo');
  await p.getByRole('button', { name: /^Type\s*:/ }).click();
  await p.getByRole('menuitemradio', { name: 'Page interactive' }).click();
  ok(
    JSON.stringify(await titles()) === JSON.stringify(['Fiche usager HTML']),
    'filtre Type : Page interactive',
  );
  await p.getByRole('button', { name: /^Type\s*:/ }).click();
  await p.getByRole('menuitemradio', { name: 'Captures' }).click();
  ok(!(await titles()).includes('Fiche usager HTML'), 'filtre Type : Captures');
  await axe(p, 'Démos (filtre Type)');

  // ===== Page Sandbox =====
  await nav.getByRole('link', { name: 'Sandbox' }).click();
  await p.getByRole('heading', { level: 1, name: 'Sandbox' }).waitFor();
  // La liste de la page Démos peut rester affichée un instant : on attend celle de la page Sandbox
  await card('Portail à explorer').waitFor();
  await p.waitForFunction(() => document.querySelectorAll('.demo-card').length === 1);
  ok(
    JSON.stringify(await titles()) === JSON.stringify(['Portail à explorer']),
    'Sandbox : seulement les Sandbox',
  );
  ok((await card('Portail à explorer').innerText()).includes('3 pages'), 'carte : « 3 pages »');
  ok((await p.getByRole('button', { name: /^Type\s*:/ }).count()) === 0, 'Sandbox : pas de filtre Type');
  {
    const head = await p.locator('.fd-page-header').boundingBox();
    ok(head.height < 70, `écart 4 : en-tête Sandbox sur une ligne (${Math.round(head.height)} px)`);
  }
  ok((await p.locator('.demo-new').count()) === 0, 'écart 5 : pas de carte « Nouvelle démo » fantôme');
  ok(
    (await p.getByRole('heading', { level: 2, name: 'Tous les Sandbox' }).count()) === 1 &&
      (await p.getByPlaceholder('Rechercher un Sandbox').count()) === 1,
    'écart 6 : « Tous les Sandbox », « Rechercher un Sandbox »',
  );
  await p.locator('.fd-page-header__actions').getByRole('button', { name: 'Nouveau Sandbox' }).click();
  await nd.waitFor();
  ok(
    (await nd.locator('.fd-modal__sub').innerText()).includes('Étape 2 sur\u00a02') &&
      (await nd.locator('.fd-modal__head h2').innerText()).includes('Nouveau Sandbox'),
    '« Nouveau Sandbox » : directement l’étape 2',
  );
  await p.keyboard.press('Escape');
  await axe(p, 'page Sandbox');
  await p.context().close();

  // ===== Sombre et 390 px =====
  const m = await open(data(), '/', 390, 'dark');
  await demosPretes(m);
  await m.getByRole('button', { name: 'Nouvelle démo' }).first().click();
  await m.locator('dialog.new-demo-dialog[open] .nd-type').first().waitFor();
  // Fin de l'animation d'ouverture avant de mesurer
  await m.waitForFunction(() => document.getAnimations().every((x) => x.playState !== 'running'));
  const box = await m.locator('.nd-type__tile').first().boundingBox();
  ok(box && Math.round(box.width) === 40, `390 px : tuile de 40 px (${box && box.width})`);
  ok(
    await m.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      return d.scrollWidth <= d.clientWidth;
    }),
    '390 px : pas de défilement horizontal dans la modale',
  );
  await axe(m, 'nouvelle démo · sombre 390 px');
  await m.context().close();

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' / ')}` : ''}`);
  await b.close();
})();
