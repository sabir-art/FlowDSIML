/**
 * SEL-M « Sélectionner plusieurs étapes » (spec docs/ux/specs/sel-m-selection-etapes.md) : case, souris et clavier, barre,
 * masquer, supprimer, rétablir et déplacer en groupe. Le canevas garde l'étape ouverte. Données fictives, faux Supabase.
 * Usage : [THEME=dark] [WIDTH=1280] [SHOTS_DIR=…] node e2e/selection-etapes.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const WIDTH = Number(process.env.WIDTH || 1440);
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plat = (s) => (s || '').replace(/\s+/g, ' ').trim();
const errors = [];

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 1000 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  await install(p, state);
  const T = state.tables;
  const base = T.steps.find((s) => s.id === 's1');
  T.steps = T.steps.filter((s) => s.demo_id !== DEMO);
  T.hotspots = T.hotspots.filter((h) => h.step_id === 's1');
  T.demo_agent_log = [];
  for (let n = 1; n <= 7; n++)
    T.steps.push({
      ...base,
      id: `s${n}`,
      position: n - 1,
      title: `Écran ${n}`,
      options: {},
      chapter_id: null,
    });
  T.steps.push({
    ...base,
    id: 'fin',
    position: 7,
    kind: 'text',
    title: 'Merci !',
    image_path: null,
    options: {},
  });
  const demo = T.demos.find((d) => d.id === DEMO);
  const etapes = () => T.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
  const ordre = () =>
    etapes()
      .map((s) => s.id.replace('s', ''))
      .join(' ');
  const masquees = () =>
    etapes()
      .filter((s) => s.options?.hidden)
      .map((s) => s.id.replace('s', ''))
      .join(' ');
  const vaut = async (lire, attendu, quoi) => {
    await jusqua(() => lire() === attendu).catch(() => {});
    ok(lire() === attendu, `${quoi} (${lire()})`);
  };
  const DEPART = '1 2 3 4 5 6 7 fin';

  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.waitForSelector('.canvas-frame img');
  const carte = (id) => p.locator(`.rail-li[data-flip="${id}"]`);
  const ligne = (n) => carte(`s${n}`).locator('.step');
  const coche = (n) => carte(`s${n}`).getByRole('checkbox');
  const cochees = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('.rail-li')]
        .filter((l) => l.querySelector('.stepsel-box input')?.checked)
        .map((l) => l.dataset.flip.replace('s', ''))
        .join(' '),
    );
  const sont = async (attendu, quoi) => {
    await jusqua(async () => (await cochees()) === attendu).catch(() => {});
    ok((await cochees()) === attendu, `${quoi} (${await cochees()})`);
  };
  const ouverte = () =>
    p.evaluate(() =>
      document.querySelector('.step[aria-current="step"]')?.closest('.rail-li').dataset.flip.replace('s', ''),
    );
  const focus = () =>
    p.evaluate(() => document.activeElement?.closest('.rail-li')?.dataset.flip.replace('s', '') ?? null);
  const barre = p.getByRole('toolbar', { name: 'Étapes sélectionnées' });
  const bouton = (nom) => barre.getByRole('button', { name: nom, exact: true });
  const zone = async () => plat(await p.locator('.rail [aria-live="polite"]').innerText());
  const toast = (t) => p.locator('.toast').filter({ hasText: t });
  const axe = async (zone1, quoi) => {
    const r = await new AxeBuilder({ page: p }).include(zone1).analyze();
    ok(
      !r.violations.length,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0].target}`)})`,
    );
  };
  const photo = async (nom) => {
    if (SHOTS)
      await p
        .locator('.rail')
        .first()
        .screenshot({ path: `${SHOTS}/selection-${nom}${sfx}.png` });
  };
  /** Haut de la première ligne : la barre ne décale pas la liste. */
  const haut = async () => (await p.locator('.rail-list').boundingBox()).y;

  // ===== La case =====
  await ligne(4).click();
  await p.mouse.move(700, 500);
  const vue = (n) => coche(n).evaluate((e) => getComputedStyle(e.parentElement).opacity);
  ok((await vue(2)) === '0', 'au repos : pas de case');
  await ligne(2).hover();
  ok((await vue(2)) === '1' && (await vue(3)) === '0', 'au survol : la case de cette ligne seulement');
  await photo('survol');
  ok((await carte('fin').getByRole('checkbox').count()) === 0, 'écran de fin : pas de case');
  ok(
    (await p.getByRole('checkbox', { name: 'Sélectionner l’étape 2 : Écran 2', exact: true }).count()) === 1,
    'nom : « Sélectionner l’étape 2 : Écran 2 »',
  );
  const cible = await coche(2).evaluate((e) => {
    const [l, i] = [e.parentElement.getBoundingClientRect(), e.getBoundingClientRect()];
    return [l.width, l.height, i.width].join('/');
  });
  ok(cible === '24/24/18', `case de 18 px dans une cible de 24 px (${cible})`);
  const avant = await haut();
  await coche(2).click();
  await sont('2', 'clic sur la case');
  ok((await ouverte()) === '4', 'le canevas garde l’étape ouverte');
  ok((await vue(6)) === '1', 'une étape cochée : toutes les cases se voient');
  ok(Math.abs((await haut()) - avant) < 1, `la barre ne décale pas la liste (${avant} → ${await haut()})`);
  ok((await zone()) === '1 étape sélectionnée', `annonce : « ${await zone()} »`);

  // ===== Souris =====
  await ligne(3).click({ modifiers: ['ControlOrMeta'] });
  await sont('2 3', 'Ctrl + clic sur une ligne');
  await ligne(6).click({ modifiers: ['Shift'] });
  await sont('2 3 4 5 6', 'Maj + clic : la plage depuis la dernière étape cochée');
  await coche(4).click();
  await sont('2 3 5 6', 'la case décoche');
  await ligne(1).click();
  ok((await ouverte()) === '1', 'clic simple : ouvre l’étape');
  await sont('2 3 5 6', '… sans toucher à la sélection');
  ok((await zone()) === '4 étapes sélectionnées', `annonce : « ${await zone()} »`);
  await photo('barre');
  await axe('.rail', 'liste et barre');
  await bouton('Tout désélectionner (Échap)').click();
  await sont('', '✕ : plus rien de coché');
  ok(
    (await zone()) === 'Sélection effacée' && (await focus()) === '1',
    `« ${await zone()} », focus sur l’étape ouverte`,
  );

  // ===== Clavier =====
  await ligne(3).focus();
  await p.keyboard.press('Shift+ArrowDown');
  await sont('3 4', 'Maj + ↓ : l’étape de départ et la suivante');
  await p.keyboard.press('Shift+ArrowDown');
  await sont('3 4 5', 'Maj + ↓ encore');
  ok((await focus()) === '5' && (await ouverte()) === '1', 'le focus suit, le canevas ne change pas');
  await p.keyboard.press('Control+Enter');
  await sont('3 4', 'Ctrl + Entrée décoche l’étape qui a le focus');
  ok(
    (await p.locator('.canvas-frame img').count()) > 0 && (await p.locator('dialog[open]').count()) === 0,
    'Ctrl + Entrée n’ouvre pas l’aperçu',
  );
  await p.keyboard.press('Control+a');
  await sont('1 2 3 4 5 6 7', 'Ctrl + A : toutes, sauf l’écran de fin');
  ok((await zone()) === '7 étapes sélectionnées', `annonce : « ${await zone()} »`);
  await p.keyboard.press('Escape');
  await sont('', 'Échap : sélection vide');
  ok((await zone()) === 'Sélection effacée' && (await focus()) === '5', 'Échap : annoncé, le focus reste');
  // Espace reste la saisie pour déplacer ; Échap pose d'abord l'étape
  await p.keyboard.press('Control+Enter');
  await p.keyboard.press(' ');
  await p.keyboard.press('Escape');
  await sont('5', 'Échap pendant une saisie : pose l’étape, la sélection reste');
  await p.keyboard.press('Escape');
  await sont('', '… et Échap encore la vide');
  // La case au clavier
  await coche(2).focus();
  await p.keyboard.press(' ');
  await sont('2', 'Espace sur la case');
  await p.keyboard.press('Shift+Tab');
  await coche(2).focus();
  await p.keyboard.press('Escape');

  // ===== Masquer et afficher =====
  for (const n of [2, 4, 5]) await coche(n).click();
  ok((await bouton('Afficher les 3 étapes').count()) === 0, 'rien de masqué : pas de bouton « Afficher »');
  ok(plat(await bouton('Masquer les 3 étapes').innerText()) === 'Masquer', 'à l’œil, le verbe seul');
  await bouton('Masquer les 3 étapes').click();
  await vaut(masquees, '2 4 5', 'trois étapes masquées');
  await toast('3 étapes masquées.').waitFor();
  await sont('2 4 5', 'la sélection reste');
  ok(
    await bouton('Afficher les 3 étapes').evaluate((e) => e === document.activeElement),
    'le focus passe à « Afficher »',
  );
  ok(
    (await p
      .getByRole('checkbox', { name: 'Sélectionner l’étape 4 : Écran 4, masquée', exact: true })
      .count()) === 1,
    'case d’une étape masquée : « …, masquée »',
  );
  await coche(6).click();
  await photo('trois-boutons');
  const debord = await barre.evaluate((e) => e.scrollWidth - e.clientWidth);
  ok(debord <= 0, `les trois boutons tiennent dans la colonne (${debord})`);
  await coche(6).click();
  await p.locator('.step[data-step-index="1"]').focus();
  await p.keyboard.press('Control+z');
  await vaut(masquees, '', 'Ctrl Z : le groupe entier revient d’un coup');
  await p.keyboard.press('Control+Shift+H');
  await vaut(masquees, '2 4 5', 'Ctrl Maj H sur une ligne cochée : toute la sélection');
  await bouton('Afficher les 3 étapes').click();
  await vaut(masquees, '', 'trois étapes affichées');
  await toast('3 étapes affichées.').getByRole('button', { name: 'Annuler' }).click();
  await vaut(masquees, '2 4 5', '« Annuler » de la notification');
  await bouton('Afficher les 3 étapes').click();
  await vaut(masquees, '', 'affichées de nouveau');
  await ligne(1).focus();
  await p.keyboard.press('Control+Shift+H');
  await vaut(masquees, '1', 'sur une ligne non cochée : elle seule');
  await p.keyboard.press('Control+Shift+H');
  await vaut(masquees, '', '… et affichée');

  // ===== Supprimer, jamais publiée =====
  await ligne(4).click();
  // Machine chargée : l'image demandée passe avant que React ait redessiné la liste
  await p.evaluate(() => {
    const vraie = window.requestAnimationFrame;
    let reste = 8;
    window.requestAnimationFrame = (f) => {
      if (reste-- > 0) return (queueMicrotask(() => f(performance.now())), 0);
      window.requestAnimationFrame = vraie;
      return vraie.call(window, f);
    };
  });
  await bouton('Supprimer les 3 étapes').click();
  await vaut(ordre, '1 3 6 7 fin', 'trois étapes non voisines supprimées');
  await toast('3 étapes supprimées.').waitFor();
  ok(
    plat(await toast('3 étapes supprimées.').locator('.toast-text').innerText()) === '3 étapes supprimées.',
    'un seul toast',
  );
  ok(T.demo_agent_log.length === 1, 'une seule ligne d’Historique');
  await sont('', 'la sélection est vide');
  await jusqua(async () => (await focus()) === '6').catch(() => {});
  ok(
    (await focus()) === '6' && (await ouverte()) === '6',
    `focus et canevas sur l’étape suivante (${await focus()}, ${await ouverte()})`,
  );
  await toast('3 étapes supprimées.').getByRole('button', { name: 'Annuler' }).click();
  await vaut(ordre, DEPART, '« Annuler » : chacune à sa place');
  ok(!T.demo_agent_log.length, 'annulée : aucune ligne');

  // ===== Supprimer, publiée ; Historique =====
  demo.status = 'published';
  demo.current_version_id = 'v-sel';
  demo.published_at = new Date().toISOString();
  T.demo_versions.push({
    id: 'v-sel',
    demo_id: DEMO,
    workspace_id: demo.workspace_id,
    version: 9,
    created_at: demo.published_at,
    manifest: { steps: etapes().map((s) => ({ id: s.id, title: s.title })) },
  });
  await p.reload();
  await p.waitForSelector('.canvas-frame img');
  await sont('', 'page rechargée : la sélection n’est pas gardée');
  for (const n of [2, 4, 5]) await coche(n).click();
  await ligne(4).focus();
  await p.keyboard.press('Delete');
  await vaut(ordre, '1 3 6 7 fin', 'Suppr sur une ligne cochée : toute la sélection');
  await toast('3 étapes supprimées. Encore en ligne jusqu’à la prochaine publication.').waitFor();
  ok(true, 'toast : encore en ligne');
  await p.getByRole('button', { name: /^Étapes supprimées/ }).click();
  const groupe = p.locator('.hi-panel .hi-it').first();
  await groupe.waitFor();
  ok(
    /^3 étapes supprimées par vous/.test(plat(await groupe.innerText())),
    'Historique : « 3 étapes supprimées »',
  );
  const voir = groupe.getByRole('button', { name: 'Voir' });
  ok(
    plat(await voir.getAttribute('aria-label')) === 'Voir le détail : 3 étapes supprimées' &&
      plat(await voir.innerText()) === 'Voir',
    'nom lu complet, « Voir » à l’œil',
  );
  const placeVoir = await voir.boundingBox();
  await voir.click();
  const replie = groupe.getByRole('button', { name: /^Replier le détail : / });
  ok(
    (await replie.getAttribute('aria-expanded')) === 'true',
    'détail ouvert : le bouton dit « Replier », pas « Masquer » comme pour les étapes',
  );
  const placeReplier = await replie.boundingBox();
  ok(placeReplier.x === placeVoir.x && placeReplier.y === placeVoir.y, 'et il reste sous le pointeur');
  const detail = plat(await p.locator('.hi-panel .hi-diff').innerText());
  ok(detail === 'Étape 2 · Écran 2 Étape 4 · Écran 4 Étape 5 · Écran 5', `« Voir » : ${detail}`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/selection-historique${sfx}.png` });
  const place = await groupe.evaluate((e) => {
    const [t, a] = [e.querySelector('.hi-itx b'), e.querySelector('.hi-acts')].map((x) =>
      x.getBoundingClientRect(),
    );
    return {
      large: e.querySelector('.hi-itx').clientWidth,
      dessous: a.top >= t.bottom,
      dedans: a.right <= e.getBoundingClientRect().right,
    };
  });
  ok(
    place.large > 180 && place.dessous && place.dedans,
    `Historique : le texte garde sa largeur, les boutons sont dessous (${JSON.stringify(place)})`,
  );
  await axe('.hi-panel', 'Historique');
  await groupe.getByRole('button', { name: 'Rétablir les 3 : 3 étapes supprimées' }).click();
  await vaut(ordre, DEPART, '« Rétablir les 3 » : à leur place');
  await toast('3 étapes rétablies.').waitFor();

  // Une partie seulement peut revenir
  await p.keyboard.press('Escape');
  for (const n of [2, 4, 5]) await coche(n).click();
  await bouton('Supprimer les 3 étapes').click();
  await vaut(ordre, '1 3 6 7 fin', 'supprimées de nouveau');
  state.trash = state.trash.filter((x) => x.id !== 's4');
  await p.getByRole('button', { name: /^Étapes supprimées/ }).click();
  await p
    .locator('.hi-panel')
    .getByRole('button', { name: /^Rétablir les 3/ })
    .first()
    .click();
  await toast('2 étapes rétablies sur 3.').waitFor();
  await jusqua(() => ordre().length === '1 2 3 5 6 7 fin'.length).catch(() => {});
  ok(
    /2/.test(ordre()) && /5/.test(ordre()),
    `toast « 2 étapes rétablies sur 3. », le reste est revenu (${ordre()})`,
  );
  // Suite sur une liste remise dans l'ordre
  for (const [n, id] of ['s1', 's2', 's3', 's5', 's6', 's7', 'fin'].entries())
    T.steps.find((s) => s.id === id).position = n;
  await p.reload();
  await p.waitForSelector('.canvas-frame img');

  // ===== Déplacer en bloc =====
  await p.keyboard.press('Escape');
  await ligne(1).click();
  await coche(2).click();
  await coche(6).click();
  await ligne(6).focus();
  await p.keyboard.press('Alt+ArrowUp');
  await vaut(
    ordre,
    '1 3 5 2 6 7 fin',
    'Alt + ↑, étapes non voisines : regroupées autour de celle qui a le focus',
  );
  await jusqua(async () => (await zone()).includes('déplacées')).catch(() => {});
  ok((await zone()).endsWith('2 étapes déplacées, position 4 à 5 sur 7.'), `annonce : « ${await zone()} »`);
  ok((await focus()) === '6' && (await ouverte()) === '1', 'le focus suit, le canevas ne change pas');
  await p.keyboard.press('Alt+ArrowUp');
  await vaut(ordre, '1 3 2 6 5 7 fin', 'Alt + ↑ encore : le bloc monte d’un rang');
  await p.keyboard.press('Control+z');
  await vaut(ordre, '1 3 5 2 6 7 fin', 'Ctrl Z : un déplacement à la fois');
  await p.keyboard.press('Control+z');
  await vaut(ordre, '1 2 3 5 6 7 fin', 'Ctrl Z encore : l’ordre d’avant');
  await sont('2 6', 'la sélection reste');
  await ligne(2).dragTo(ligne(5));
  await vaut(ordre, '1 3 5 2 6 7 fin', 'glisser une ligne cochée : toute la sélection se pose ensemble');
  ok((await p.locator('.stepsel-ghost').count()) === 0, 'le fantôme du glisser ne reste pas dans la page');
  await ligne(7).dragTo(ligne(1));
  await vaut(ordre, '7 1 3 5 2 6 fin', 'glisser une ligne non cochée : elle seule');

  // ===== Toutes les étapes visibles, liste repliée =====
  T.steps = T.steps.filter((s) => s.id !== 'fin' || s.demo_id !== DEMO);
  await p.reload();
  await p.waitForSelector('.canvas-frame img');
  await ligne(1).focus();
  await p.keyboard.press('Control+a');
  const total = etapes().length;
  const masquer = bouton(`Masquer les ${total} étapes`);
  ok(
    (await masquer.getAttribute('aria-disabled')) === 'true' &&
      (await masquer.evaluate(
        (e) => document.getElementById(e.getAttribute('aria-describedby'))?.textContent,
      )) === 'Au moins une étape doit rester visible.',
    'toutes les étapes : « Masquer » expliqué et sans effet',
  );
  await masquer.click({ force: true });
  await p.waitForTimeout(200);
  ok(masquees() === '', '… rien n’est masqué');
  await masquer.focus();
  await p.keyboard.press('ArrowRight');
  ok(
    await bouton(`Supprimer les ${total} étapes`).evaluate((e) => e === document.activeElement),
    'flèche droite : le bouton suivant de la barre',
  );
  await axe('.rail', 'barre, bouton désactivé');
  await p.keyboard.press('Escape');
  await sont('', 'Échap depuis la barre : sélection vide');
  ok((await focus()) !== null, 'le focus revient dans la liste');

  // ===== D'une démo à l'autre par l'adresse : la première étape, ou celle que l'adresse demande =====
  const AUTRE = '0b5c1f0e-0000-4000-8000-000000000002';
  for (const n of [1, 2, 3])
    T.steps.push({ ...base, id: `b${n}`, demo_id: AUTRE, position: n - 1, title: `Page ${n}`, options: {} });
  const enTete = () => p.locator('.stage-head .t-caption').first().innerText().then(plat);
  await p.locator('.rail-list .step').nth(1).click();
  await jusqua(async () => (await enTete()).startsWith('Étape 2 '));
  const deA = await enTete();
  await p.goto(`${APP}/#/demos/${AUTRE}/edit`);
  await p.locator('.rail-list .step', { hasText: 'Page 1' }).waitFor();
  await jusqua(async () => (await enTete()).includes('Page'));
  ok(
    deA.startsWith('Étape 2 ') && (await enTete()) === 'Étape 1 · Page 1',
    `démo A, étape 2, puis démo B par l’adresse : sa première étape (${deA} → ${await enTete()})`,
  );
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.locator('.rail-list .step', { hasText: 'Écran 1' }).waitFor();
  await p.goto(`${APP}/#/demos/${AUTRE}/edit?step=b3`);
  await p.locator('.rail-list .step', { hasText: 'Page 1' }).waitFor();
  await jusqua(async () => (await enTete()).includes('Page 3'));
  ok((await enTete()) === 'Étape 3 · Page 3', `étape demandée par l’adresse : ouverte (${await enTete()})`);

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
