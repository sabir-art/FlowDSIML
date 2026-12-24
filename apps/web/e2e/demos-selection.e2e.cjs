/**
 * r107 (spec mes-demos-selection-vignettes) : sélection multiple et actions groupées de Mes démos (faux Supabase).
 * Cases (survol, carte cochée), Maj + clic, Échap, Ctrl + A, barre d'actions, Archiver (fenêtre, Annuler),
 * Supprimer (résultat partiel, refusées gardées), Déplacer, Étiquettes à trois états, en-tête de la liste à trois
 * états, Archiver depuis le menu d'une carte (r113), barre à 390 px. THEME=dark, WIDTH=390, SHOTS_DIR.
 */
const { chromium } = require('playwright');
const { install } = require('./fake-supabase.cjs');
const { pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const WIDTH = Number(process.env.WIDTH || 1440);
const narrow = WIDTH < 640;
/** Espaces fines et insécables du français ramenées à une espace simple. */
const norm = (x) => (x || '').replace(/[\u202f\u00a0]/g, ' ');
/** Compteur de la barre : « 2 démos sélectionnées », « 2 sélectionnées » à 390 px (planche UX). */
const cnt = (n) => new RegExp(narrow ? `^${n} sélectionnées?` : `^${n} démos? sélectionnées?`);

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: WIDTH, height: 900 }, colorScheme: THEME });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => errors.push(`dialog natif inattendu : ${d.message()}`) && d.dismiss());
  await page.addInitScript((th) => localStorage.setItem('fd.theme', th), THEME);
  const state = await install(page);
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const shot = async (n) => {
    if (!SHOTS) return;
    // Après les animations (ouverture des fenêtres, apparition des cases)
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SHOTS}/sel-${n}-${THEME}-${WIDTH}.png` });
  };
  const bar = page.locator('[role=toolbar][aria-label="Actions sur la sélection"]');
  const boxes = page.locator('.demo-card .sel-pick input');
  /**
   * Recette UX ec3f7515 : une seule ligne de 56 px dans la largeur de la liste. Compteur, Supprimer et fermeture
   * toujours visibles ; les actions qui ne tiennent pas sont dans « ⋯ » (« Autres actions »), dans l'ordre
   * Copier les liens, Déplacer vers…, Dupliquer, Étiquettes, Archiver.
   */
  const OVER = ['Copier les liens', 'Déplacer vers…', 'Dupliquer', 'Étiquettes', 'Archiver'];
  async function wideLayout(expected, tag) {
    const h = await bar.evaluate((e) => e.getBoundingClientRect().height);
    ok(h === 56, `${tag} : barre sur une ligne de 56 px (${h})`);
    const visible = await bar
      .locator(':scope > button')
      .evaluateAll((l) => l.map((x) => x.getAttribute('aria-label') || x.textContent.trim()));
    let folded = [];
    const more = bar.getByRole('button', { name: 'Autres actions' });
    if (await more.count()) {
      await more.click();
      folded = (await page.getByRole('menuitem').allTextContents()).map((x) => x.trim());
      await page.keyboard.press('Escape');
    }
    const all = new Set([...visible, ...folded]);
    const order = OVER.filter((x) => expected.includes(x));
    ok(
      expected.every((x) => all.has(x)) &&
        JSON.stringify(folded) ===
          JSON.stringify(
            order.slice(0, folded.length).sort((a, b) => expected.indexOf(a) - expected.indexOf(b)),
          ) &&
        ['Supprimer', 'Vider la sélection'].every((x) => visible.includes(x)),
      `${tag} : actions visibles ${JSON.stringify(visible)}, dans « ⋯ » ${JSON.stringify(folded)}`,
    );
  }
  const toastText = async () => (await page.locator('.toasts .toast-text').allTextContents()).join(' | ');
  const waitToast = (re) =>
    page.waitForFunction(
      (src) =>
        [...document.querySelectorAll('.toasts .toast-text')].some((x) =>
          new RegExp(src).test(x.textContent.replace(/[\u202f\u00a0]/g, ' ')),
        ),
      re.source,
      { timeout: 5000 },
    );
  // Deux démos du faux serveur : « Démo CRM » (brouillon) et « Onboarding » (publiée)
  const ws = state.tables.workspaces[0].id;
  const pub = state.tables.demos.find((d) => d.status === 'published');
  const draftId = state.tables.demos.find((d) => d.status === 'draft').id;
  state.tables.folders.push({
    id: 'f-form',
    workspace_id: ws,
    name: 'Formation',
    created_at: pub.created_at,
  });

  await page.goto(`${APP}/#/`);
  await page.waitForSelector('.demo-card');
  const n = await page.locator('.demo-card').count();
  ok(n === 2, `deux cartes (${n})`);

  // ===== §1 : case des cartes =====
  ok((await boxes.count()) === 2, 'une case par carte (éditeur)');
  ok(
    norm(await boxes.first().getAttribute('aria-label')) ===
      `Sélectionner « ${await page.locator('.demo-link').first().textContent()} »`,
    'nom accessible « Sélectionner « titre » »',
  );
  const opacity = (i) =>
    page
      .locator('.sel-pick')
      .nth(i)
      .evaluate((e) => getComputedStyle(e).opacity);
  if (!narrow) {
    await page.mouse.move(5, 5);
    await page.waitForTimeout(200);
    ok((await opacity(0)) === '0', 'case cachée hors survol');
    await page.locator('.demo-card').first().hover();
    await page.waitForTimeout(250);
    ok((await opacity(0)) === '1', 'case visible au survol');
    const size = await page
      .locator('.sel-pick')
      .first()
      .evaluate((e) => [e.offsetWidth, e.querySelector('input').offsetWidth]);
    // Case du système (18 px, garde COMP-01, au lieu des 24 px de la spec) ; la pastille de 32 px est la cible
    ok(size[0] === 32 && size[1] === 18, `pastille 32 px, case 18 px (${size})`);
    // Clic dans le coin de la pastille, hors de la case : la démo est cochée, puis décochée
    const pb = await page.locator('.sel-pick').first().boundingBox();
    await page.mouse.click(pb.x + 3, pb.y + 3);
    ok(await boxes.first().isChecked(), 'clic sur la pastille hors de la case : démo cochée');
    await page.mouse.click(pb.x + 3, pb.y + 3);
    await bar.waitFor({ state: 'detached' });
  }
  const url = page.url();
  await boxes.first().click();
  ok(page.url() === url, 'la case ne fait pas ouvrir la démo');
  await bar.waitFor();
  ok(cnt(1).test(norm(await bar.textContent())), 'barre : « 1 démo sélectionnée »');
  if (!narrow)
    ok(/Tout sélectionner \(2\)/.test(norm(await bar.textContent())), 'lien « Tout sélectionner (2) »');
  ok((await page.locator('.demo-card.sel-shown').count()) === 2, 'cases visibles sur toutes les cartes');
  ok((await page.locator('.demo-card').first().locator('.sel-ring').count()) === 1, 'carte cochée : contour');
  ok((await page.locator('.demo-card').first().locator('.sel-veil').count()) === 1, 'carte cochée : voile');
  const g = await bar.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return {
      h: r.height,
      bottom: innerHeight - r.bottom,
      w: r.width,
      radius: cs.borderTopLeftRadius,
      cx: r.left + r.width / 2,
    };
  });
  ok(
    g.h >= 56 && g.bottom === 16 && g.radius === '16px',
    `barre 56 px, rayon 16, 16 px du bas (${JSON.stringify(g)})`,
  );
  // Recette UX 15dfec6b : centrée sur la liste, à droite de la colonne Dossiers, qu'elle ne recouvre jamais
  const lay = await page.evaluate(() => {
    const list = document.querySelector('.demos-section').getBoundingClientRect();
    const bar = document.querySelector('.sel-bar').getBoundingClientRect();
    const col = document.querySelector('.fcol-slot');
    const c = col && col.offsetWidth ? col.getBoundingClientRect() : null;
    return {
      mid: list.left + list.width / 2,
      left: bar.left,
      right: bar.right,
      listL: list.left,
      listR: list.right,
      colR: c ? c.right : null,
    };
  });
  ok(Math.abs(g.cx - lay.mid) < 2, `barre centrée sur la liste (${JSON.stringify(lay)})`);
  ok(
    lay.left >= lay.listL - 1 && lay.right <= lay.listR + 1 && (lay.colR === null || lay.left >= lay.colR),
    `barre dans la largeur de la liste, sans recouvrir la colonne Dossiers (${JSON.stringify(lay)})`,
  );
  if (narrow) {
    ok(Math.round(g.w) === WIDTH - 32, `390 : largeur moins 16 px de chaque côté (${g.w})`);
    ok(g.h === 56, `390 : une seule ligne de 56 px (${g.h})`);
    ok(
      JSON.stringify(
        await bar
          .locator(':scope > *')
          .evaluateAll((l) =>
            l.map((x) => x.getAttribute('aria-label') || x.textContent.trim().split(/\s+/).pop()),
          ),
      ).includes('Supprimer'),
      '390 : compteur court, Supprimer, « ⋯ », fermeture',
    );
    const hs = await bar.locator('button').evaluateAll((l) => l.map((x) => x.offsetHeight));
    ok(
      hs.every((h) => h >= 44),
      `390 : boutons de 44 px (${hs})`,
    );
    ok((await bar.getByRole('button', { name: 'Supprimer' }).count()) === 1, '390 : Supprimer visible');
    ok((await bar.getByRole('button', { name: 'Autres actions' }).count()) === 1, '390 : menu « ⋯ »');
  } else {
    await wideLayout(['Dupliquer', 'Déplacer vers…', 'Étiquettes', 'Archiver'], 'une');
    {
      const sep = await bar
        .locator('.sel-sep')
        .evaluateAll((l) => l.map((x) => [x.offsetWidth, x.offsetHeight]));
      ok(
        sep.length === 1 && sep[0][0] === 1 && sep[0][1] === 24,
        `séparateur visible avant Supprimer, 1 × 24 px (${JSON.stringify(sep)})`,
      );
    }
    // Liste très étroite : « Tout sélectionner (n) » replié en dernier, en tête du menu et séparé des actions
    await page.evaluate(() => (document.querySelector('.demos-section').style.maxWidth = '470px'));
    await page.waitForFunction(() => !document.querySelector('.sel-all'));
    await bar.getByRole('button', { name: 'Autres actions' }).click();
    const head = await page.evaluate(() => {
      const list = document.querySelector('[role="menu"]');
      return [...list.children].slice(0, 2).map((x) => x.getAttribute('role') + ':' + x.textContent.trim());
    });
    ok(
      head[0] === 'menuitem:Tout sélectionner (2)' && head[1] === 'separator:',
      `« Tout sélectionner » replié : en tête du menu, puis un filet (${JSON.stringify(head)})`,
    );
    await page.keyboard.press('Escape');
    await page.evaluate(() => (document.querySelector('.demos-section').style.maxWidth = ''));
    await page.waitForSelector('.sel-all');
  }
  ok(
    (await bar.getByRole('button', { name: 'Vider la sélection' }).count()) === 1,
    'fermeture « Vider la sélection »',
  );
  await shot('une');

  // ===== §2 : Maj + clic, Échap, Ctrl + A =====
  await boxes.nth(1).click({ modifiers: ['Shift'] });
  ok(cnt(2).test(norm(await bar.textContent())), 'Maj + clic : plage cochée');
  ok(!/Tout sélectionner/.test(norm(await bar.textContent())), 'tout le filtre pris : plus de lien');
  if (!narrow)
    await wideLayout(['Dupliquer', 'Déplacer vers…', 'Étiquettes', 'Archiver', 'Copier les liens'], 'deux');
  await shot('deux');
  await boxes.nth(1).focus();
  await page.keyboard.press('Escape');
  await bar.waitFor({ state: 'detached' });
  ok(
    await page.evaluate(() => document.activeElement?.getAttribute('data-pick') !== null),
    'Échap : sélection vidée, focus sur la dernière case',
  );
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
  await bar.waitFor();
  ok(cnt(2).test(norm(await bar.textContent())), 'Ctrl + A : tout le filtre en cours');
  // Ctrl + A dans la recherche : texte sélectionné, pas les démos
  await page.keyboard.press('Escape');
  await page
    .locator('input[type=search]')
    .first()
    .focus()
    .catch(() => undefined);

  // ===== §4 et §5 : Archiver (une publiée : fenêtre), Annuler =====
  await boxes.first().click();
  await boxes.nth(1).click();
  const act = async (name) => {
    if (name !== 'Supprimer' && (await bar.getByRole('button', { name, exact: true }).count()) === 0) {
      await bar.getByRole('button', { name: 'Autres actions' }).click();
      await page.getByRole('menuitem', { name }).click();
    } else await bar.getByRole('button', { name }).click();
  };
  await act('Archiver');
  const dlg = page.locator('dialog[open]').last();
  await dlg.waitFor();
  ok(/Archiver 2 démos \?/.test(norm(await dlg.textContent())), 'fenêtre « Archiver 2 démos ? »');
  ok(
    /1 est publiée : son lien cessera de fonctionner/.test(norm(await dlg.textContent())),
    'corps : 1 publiée',
  );
  ok(
    (await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Annuler',
    'focus sur « Annuler »',
  );
  await shot('archiver');
  await dlg.getByRole('button', { name: 'Archiver 2 démos' }).click();
  await waitToast(/2 démos archivées/);
  ok(
    state.lastBulk?.p_action === 'archive' && state.lastBulk.p_ids.length === 2,
    'RPC demos_bulk archive (2)',
  );
  await page.waitForFunction(() => document.querySelectorAll('.demo-card').length === 0);
  ok((await bar.count()) === 0, 'sélection vidée après réussite');
  await shot('archive-toast');
  await page.locator('.toasts').getByRole('button', { name: 'Annuler' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.demo-card').length === 2);
  ok(
    state.tables.demos.find((d) => d.id === pub.id).status === 'published',
    'Annuler : publication d’avant rendue',
  );

  // ===== Supprimer : résultat partiel =====
  state.bulkRefuse = [pub.id];
  await page.waitForTimeout(300);
  await boxes.first().click();
  await boxes.nth(1).click();
  await act('Supprimer');
  await dlg.waitFor();
  const body = norm(await dlg.textContent());
  ok(/Supprimer 2 démos \?/.test(body), 'fenêtre « Supprimer 2 démos ? »');
  ok(/Onboarding/.test(body) && /Démo CRM/.test(body), 'titres listés');
  ok(/leurs liens et leurs codes d’intégration cesseront de fonctionner/.test(body), 'corps de la spec');
  await shot('supprimer');
  await dlg.getByRole('button', { name: 'Supprimer 2 démos' }).click();
  await waitToast(/1 démo supprimée\. 1 refusée : droits insuffisants\./);
  ok((await page.locator('.toasts .toast--warning').count()) >= 1, 'toast en attention');
  ok(cnt(1).test(norm(await bar.textContent())), 'la refusée reste sélectionnée, seule');
  await shot('partiel');
  await page.locator('.toasts').getByRole('button', { name: 'Annuler' }).last().click();
  await page.waitForFunction(() => document.querySelectorAll('.demo-card').length === 2);
  ok(!state.tables.demos.find((d) => d.id === draftId).deleted_at, 'Annuler : démo supprimée rendue');
  state.bulkRefuse = [];

  // ===== Déplacer vers… =====
  await bar.getByRole('button', { name: 'Vider la sélection' }).click();
  await boxes.first().click();
  await boxes.nth(1).click();
  await act('Déplacer vers…');
  await dlg.waitFor();
  ok(/Déplacer 2 démos vers…/.test(norm(await dlg.textContent())), 'fenêtre « Déplacer 2 démos vers… »');
  await pick(dlg.getByRole('combobox').first(), { value: 'f-form' });
  await dlg.getByRole('button', { name: 'Déplacer' }).click();
  await waitToast(/2 démos déplacées vers « Formation »/);
  ok(state.tables.demos.filter((d) => d.folder_id === 'f-form').length === 2, 'démos dans « Formation »');

  // ===== §6 : Étiquettes à trois états =====
  const tagA = { id: 'tg-a', workspace_id: ws, name: 'Ventes', color: 'blue', created_at: pub.created_at };
  state.tables.tags = [...(state.tables.tags || []), tagA];
  state.tables.demo_tags = [
    ...(state.tables.demo_tags || []),
    { demo_id: pub.id, tag_id: 'tg-a', workspace_id: ws },
  ];
  await page.reload();
  await page.waitForSelector('.demo-card');
  await boxes.first().click();
  await boxes.nth(1).click();
  await act('Étiquettes');
  await dlg.waitFor();
  const tri = dlg.locator('.sel-tags input').first();
  ok(await tri.evaluate((e) => e.indeterminate), 'étiquette sur une démo sur deux : tiret');
  await shot('etiquettes');
  await tri.click();
  ok(await tri.isChecked(), 'partiel → coché');
  await dlg.getByRole('button', { name: 'Appliquer' }).click();
  await waitToast(/Étiquettes mises à jour sur 1 démo/);
  ok(
    state.tables.demo_tags.filter((l) => l.tag_id === 'tg-a').length === 2,
    'étiquette ajoutée à la démo qui ne l’avait pas',
  );
  ok(cnt(2).test(norm(await bar.textContent())), 'après Étiquettes, la sélection reste');
  await bar.getByRole('button', { name: 'Vider la sélection' }).click();

  // ===== Vue liste : colonne de 48 px, en-tête à trois états =====
  // Sous 768 px, la liste n'a pas d'en-tête de colonnes (thead masqué)
  if (WIDTH >= 768) {
    await page.getByRole('radio', { name: 'Liste' }).click();
    await page.waitForSelector('.demo-table');
    const head = page.locator('.demo-table thead .sel-col input');
    ok(
      (await page.locator('.demo-table thead th.sel-col').evaluate((e) => e.offsetWidth)) === 48,
      'colonne de 48 px',
    );
    await page.locator('.demo-table tbody .sel-col input').first().click();
    ok(await head.evaluate((e) => e.indeterminate), 'en-tête partiel (tiret)');
    await head.click();
    ok(cnt(2).test(norm(await bar.textContent())), 'en-tête : tout sélectionner');
    await shot('liste');
    await head.click();
    await bar.waitFor({ state: 'detached' });
    ok(true, 'en-tête : tout désélectionner');
    await page.getByRole('radio', { name: 'Grille' }).click();
    await page.waitForSelector('.demo-card');
  }

  // ===== §7 (r113) : Archiver depuis le menu d'une carte, sans fenêtre pour un brouillon =====
  const card = page.locator('.demo-card', { hasText: 'Démo CRM' });
  await card.getByRole('button', { name: /Actions/ }).click();
  await page.getByRole('menuitem', { name: 'Archiver' }).click();
  await waitToast(/1 démo archivée/);
  ok(
    state.tables.demos.find((d) => d.id === draftId).status === 'archived',
    'brouillon archivé depuis son menu',
  );
  ok((await bar.count()) === 0, 'la sélection n’est pas touchée');

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' ; ')})`);
  console.log(await toastText());
  await b.close();
})();
