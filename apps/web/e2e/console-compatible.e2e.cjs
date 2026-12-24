/**
 * r103 P2 (spec retours-proprietaire-1912 §r103) : Console › Modèles IA, fournisseur « compatible OpenAI ».
 * Faux backend, fausses clés, adresse api.example.com ; aucun appel réseau.
 *  - Admin : ligne en pointillés de 52 px « + Ajouter un fournisseur compatible » / « API compatible OpenAI » ;
 *    fenêtre de 440 px (plein écran sous 480 px) (titre, sous-titre, 4 champs, « Tester la connexion » à gauche) ; « Ajouter »
 *    inactif tant qu'un champ manque ; adresse http refusée ; clé refusée ; « Charger la liste », puce par Entrée ;
 *    ajout → ligne « Connecté », « Clé enregistrée », « Remplacer la clé » ; la clé n'apparaît jamais (page,
 *    réponses) ; « Remplacer la clé ».
 *  - Lecture seule : ni lignes ni « Ajouter un fournisseur compatible ».
 *  - axe ; 390 px sans défilement horizontal.
 * Usage : [THEME=dark] [WIDTH=390] [SHOTS_DIR=…] node e2e/console-compatible.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { optionsOf, pick, picked } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const WIDTH = Number(process.env.WIDTH || 1440);
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const BAD = 'sk-fictive-refusee-000111';
const GOOD = 'sk-fictive-bonne-000222';
const GOOD2 = 'sk-fictive-bonne-000333';
const norm = (s) => (s || '').replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const axe = async (p, label) => {
    const r = await new AxeBuilder({ page: p }).withTags(TAGS).analyze();
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    ok(
      bad.length === 0,
      `axe : ${label}${bad.length ? ` (${bad.map((v) => `${v.id} ${v.nodes[0]?.target}`).join(', ')})` : ''}`,
    );
  };
  const open = async (state) => {
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const bodies = [];
    p.on('response', async (r) => {
      if (r.url().includes('/functions/v1/ai')) bodies.push(await r.text().catch(() => ''));
    });
    await install(p, state);
    await p.goto(`${APP}/#/console/modeles`);
    await p.getByRole('heading', { name: 'Modèles IA', exact: true }).waitFor();
    return { ctx, p, bodies };
  };
  const noScroll = (p) =>
    p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

  // ===== Admin =====
  const state = seed();
  state.platformRole = 'admin';
  const { ctx, p, bodies } = await open(state);
  const add = p.getByRole('button', { name: /Ajouter un fournisseur compatible/ });
  await add.waitFor();
  const line = await add.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      h: Math.round(el.getBoundingClientRect().height),
      border: cs.borderTopStyle,
      text: el.innerText,
    };
  });
  ok(
    line.h === 52 &&
      line.border === 'dashed' &&
      /Ajouter un fournisseur compatible/.test(line.text) &&
      /API compatible OpenAI/.test(line.text),
    `ligne en pointillés de 52 px, « API compatible OpenAI » à droite (${JSON.stringify(line)})`,
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/r103-fournisseurs-${WIDTH}${sfx}.png`, fullPage: true });

  await add.click();
  const dlg = p.getByRole('dialog', { name: 'Ajouter un fournisseur compatible' });
  await dlg.waitFor();
  await p.waitForFunction(() => document.getAnimations().every((x) => x.playState !== 'running'));
  const box = await dlg.boundingBox();
  const submit = dlg.getByRole('button', { name: 'Ajouter', exact: true });
  ok(
    (await dlg.innerText()).includes('Toute API qui suit le format OpenAI (chat/completions).') &&
      Math.abs(box.width - (WIDTH < 480 ? WIDTH : 440)) < 2 &&
      (await dlg.getByLabel('Clé d’API').getAttribute('type')) === 'password' &&
      (await dlg.getByLabel('Adresse de l’API').getAttribute('placeholder')) ===
        'https://api.example.com/v1' &&
      (await submit.isDisabled()),
    `fenêtre : sous-titre, ${Math.round(box.width)} px, clé masquée, exemple d'adresse, « Ajouter » inactif`,
  );
  const foot = await dlg.evaluate((d) => {
    const bs = [...d.querySelectorAll('.fd-modal__foot button')].map((x) => ({
      t: x.innerText.trim(),
      l: x.getBoundingClientRect().left,
      v: x.getClientRects().length > 0,
      // Dans la fenêtre, sans déborder du pied
      inside:
        x.getBoundingClientRect().left >= d.getBoundingClientRect().left &&
        x.getBoundingClientRect().right <= d.getBoundingClientRect().right,
    }));
    return {
      first: bs[0]?.t,
      visible: bs.every((x) => x.v && x.inside),
      leftMost: Math.min(...bs.map((x) => x.l)) === bs[0]?.l,
    };
  });
  ok(
    foot.first === 'Tester la connexion' && foot.visible && foot.leftMost,
    `« Tester la connexion » visible, à gauche du pied (${JSON.stringify(foot)})`,
  );
  ok(
    norm(await dlg.locator('#cmp-url-h').innerText()) === 'En https. Les adresses internes sont refusées.' &&
      norm(await dlg.locator('#cmp-key-h').innerText()) ===
        'Gardée côté serveur. Elle ne sera plus affichée.',
    'aides de l’adresse et de la clé',
  );

  await dlg.getByLabel('Nom affiché').fill('Mistral');
  await dlg.getByLabel('Adresse de l’API').fill('http://api.example.com/v1');
  await dlg.getByLabel('Clé d’API').fill(BAD);
  await dlg.getByRole('button', { name: 'Tester la connexion' }).click();
  await dlg.getByRole('alert').waitFor();
  ok(
    /adresse https publique/.test(await dlg.getByRole('alert').innerText()),
    'adresse http : refusée en mots',
  );
  await dlg.getByLabel('Adresse de l’API').fill('https://api.example.com/v1/');
  await dlg.getByRole('button', { name: 'Tester la connexion' }).click();
  await dlg.locator('.console-ai-cmp-probe').waitFor();
  ok(
    norm(await dlg.locator('.console-ai-cmp-probe').innerText()) === 'Clé refusée par le fournisseur',
    'clé refusée : « Clé refusée par le fournisseur »',
  );
  await dlg.getByLabel('Clé d’API').fill(GOOD);
  await dlg.getByRole('button', { name: 'Charger la liste' }).click();
  await dlg.locator('.console-ai-cmp-probe.is-ok').waitFor();
  ok(
    norm(await dlg.locator('.console-ai-cmp-probe').innerText()) ===
      'Connexion réussie · 3 modèles trouvés' && (await dlg.locator('.console-ai-cmp-pick').count()) === 3,
    '« Charger la liste » : « Connexion réussie · 3 modèles trouvés », 3 modèles proposés',
  );
  await dlg.locator('.console-ai-cmp-pick', { hasText: 'mistral-large' }).click();
  const input = dlg.getByLabel('Ajouter un modèle');
  await input.fill('mistral-small');
  await input.press('Enter');
  ok(
    (await dlg.locator('.console-ai-cmp-chip').allInnerTexts()).map(norm).join() ===
      'mistral-large,mistral-small' &&
      (await input.inputValue()) === '' &&
      !(await submit.isDisabled()),
    'puces : choix dans la liste et saisie par Entrée ; « Ajouter » actif',
  );
  await dlg.getByRole('button', { name: 'Retirer mistral-small' }).click();
  ok((await dlg.locator('.console-ai-cmp-chip').count()) === 1, 'une puce se retire');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/r103-fenetre-${WIDTH}${sfx}.png` });
  ok(await noScroll(p), `${WIDTH} px : fenêtre sans défilement horizontal`);
  await axe(p, 'fenêtre « Ajouter un fournisseur compatible »');
  await submit.click();
  await dlg.waitFor({ state: 'hidden' });
  const row = p.locator('.console-ai-row').filter({ has: p.locator('b', { hasText: 'Mistral' }) });
  await row.waitFor();
  ok(
    /Connecté/.test(await row.innerText()) &&
      /Clé enregistrée/.test(await row.innerText()) &&
      norm(await row.locator('.console-ai-cmp-url').innerText()) ===
        'https://api.example.com/v1 · 1 modèle' &&
      (await row.getByRole('button', { name: 'Remplacer la clé de Mistral' }).count()) === 1,
    'ligne du fournisseur : Connecté, « Clé enregistrée », adresse et modèles, « Remplacer la clé »',
  );
  ok(
    (await p.getByText('Fournisseur « Mistral » ajouté').count()) >= 1,
    'toast « Fournisseur « Mistral » ajouté »',
  );

  // Remplacer la clé : nom et adresse gardés, nouvelle clé obligatoire
  await row.getByRole('button', { name: 'Remplacer la clé de Mistral' }).click();
  const rep = p.getByRole('dialog', { name: 'Remplacer la clé de Mistral' });
  await rep.waitFor();
  const save = rep.getByRole('button', { name: 'Enregistrer', exact: true });
  ok(
    (await rep.getByLabel('Nom affiché').inputValue()) === 'Mistral' &&
      (await rep.getByLabel('Clé d’API').inputValue()) === '' &&
      (await save.isDisabled()),
    'remplacer : nom gardé, clé vide, « Enregistrer » inactif',
  );
  await rep.getByLabel('Clé d’API').fill(GOOD2);
  await save.click();
  await rep.waitFor({ state: 'hidden' });
  ok(
    (await p.getByText('Clé de « Mistral » remplacée').count()) >= 1,
    'toast « Clé de « Mistral » remplacée »',
  );

  // ===== r103 P3 : le modèle compatible dans les choix =====
  // Fonctions de texte : choisissable, avec le fournisseur sous le nom ; l'assistant (agent, Auto) ne le propose pas
  const write = p.locator('#ai-fn-write');
  await write.scrollIntoViewIfNeeded();
  const wopts = await optionsOf(write, { raw: true });
  const mine = wopts.find((o) => o.label === 'mistral-large');
  ok(
    !!mine && !mine.disabled && /^custom-/.test(mine.value),
    `Rédaction : « mistral-large » choisissable (${JSON.stringify(mine)})`,
  );
  await write.click();
  const desc = await p
    .locator('.fd-sel-pop [role="option"]', { hasText: 'mistral-large' })
    .innerText()
    .then(norm);
  await p.keyboard.press('Escape');
  ok(
    desc.includes('Fournisseur compatible : Mistral'),
    `sous le nom : « Fournisseur compatible : Mistral » (${desc})`,
  );
  await pick(write, { value: mine.value });
  await p.waitForTimeout(400);
  ok(
    (await picked(write)) === mine.value &&
      /Actif|actif|Utilisé/.test(norm(await p.locator('#ai-fn-write-s').innerText())),
    `Rédaction : modèle compatible choisi et actif (${norm(await p.locator('#ai-fn-write-s').innerText())})`,
  );
  const translateOrSuggest = p.locator('#ai-fn-suggest');
  ok(
    (await optionsOf(translateOrSuggest)).includes('mistral-large'),
    'Vérification de cohérence : « mistral-large » aussi proposé',
  );
  // Assistant : liste et règles d'Auto le montrent grisé, avec la raison sous l'entrée
  const asRow = p.locator('.console-ai-asrow', { has: p.locator('b', { hasText: 'mistral-large' }) });
  await asRow.scrollIntoViewIfNeeded();
  ok(
    (await asRow.count()) === 1 &&
      (await asRow.locator('input[type=checkbox]').isDisabled()) &&
      norm(await asRow.locator('small').innerText()) ===
        'Mistral · pas encore utilisable par l’assistant ni par Auto',
    'liste de l’assistant : « mistral-large » grisé, raison sous le nom',
  );
  const ruleOpts = await optionsOf(p.locator('#ai-rule-balanced'), { raw: true });
  const inRule = ruleOpts.find((o) => o.label === 'mistral-large');
  ok(
    !!inRule && inRule.disabled,
    'règle d’Auto « Équilibré » : « mistral-large » visible et non choisissable',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/r103-p3-${WIDTH}${sfx}.png`, fullPage: true });

  // ===== Recette UX (20/12) : fournisseur sans liste /models, saisie à la main vérifiée par le serveur =====
  await add.click();
  const nl = p.getByRole('dialog', { name: 'Ajouter un fournisseur compatible' });
  await nl.waitFor();
  ok(
    (await nl.getByLabel('Ajouter un modèle').getAttribute('placeholder')) === 'Nom du modèle',
    'champ des modèles : exemple « Nom du modèle »',
  );
  await nl.getByLabel('Nom affiché').fill('Serveur local');
  await nl.getByLabel('Adresse de l’API').fill('https://sans-liste.example.com/v1');
  await nl.getByLabel('Clé d’API').fill(GOOD);
  await nl.getByRole('button', { name: 'Charger la liste' }).click();
  await nl.locator('.console-ai-cmp-probe').waitFor();
  const info = nl.locator('.console-ai-cmp-probe');
  ok(
    norm(await info.innerText()) ===
      'Ce fournisseur ne donne pas sa liste : saisissez le nom exact du modèle. À l’ajout, chaque modèle est vérifié par une très courte demande (1 jeton), facturée sur cette clé.' &&
      !(await info.getAttribute('class')).includes('is-bad') &&
      (await nl.locator('.console-ai-cmp-pick').count()) === 0,
    'sans liste : aide « saisissez le nom exact du modèle », sans erreur',
  );
  const mi = nl.getByLabel('Ajouter un modèle');
  await mi.fill('inconnu-7b');
  await mi.press('Enter');
  await nl.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await nl.getByRole('alert').waitFor();
  ok(
    norm(await nl.getByRole('alert').innerText()) ===
      'Le fournisseur refuse le modèle « inconnu-7b » : nom de modèle inconnu',
    `modèle saisi refusé, nommé (${norm(await nl.getByRole('alert').innerText())})`,
  );
  await nl.getByRole('button', { name: 'Retirer inconnu-7b' }).click();
  await nl.getByLabel('Clé d’API').fill(GOOD);
  await mi.fill('llama-local');
  await mi.press('Enter');
  await nl.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await nl.waitFor({ state: 'hidden' });
  const local = p.locator('.console-ai-row').filter({ has: p.locator('b', { hasText: 'Serveur local' }) });
  await local.waitFor();
  ok(
    norm(await local.locator('.console-ai-cmp-url').innerText()) ===
      'https://sans-liste.example.com/v1 · 1 modèle',
    'sans liste : fournisseur ajouté avec le modèle saisi',
  );
  await p.waitForTimeout(400);
  ok(
    (await optionsOf(p.locator('#ai-fn-write'))).includes('llama-local'),
    'llama-local dans « Modèle par fonction »',
  );
  ok(
    (await optionsOf(p.locator('#ai-rule-fast'), { disabled: true })).includes('llama-local'),
    'llama-local dans les règles d’Auto, non choisissable',
  );

  // La clé ne revient jamais au navigateur
  const page = await p.content();
  ok(
    ![BAD, GOOD, GOOD2].some((k) => page.includes(k) || bodies.some((x) => x.includes(k))),
    'aucune clé dans la page ni dans les réponses',
  );
  ok(await noScroll(p), `${WIDTH} px : page sans défilement horizontal`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/r103-ajoute-${WIDTH}${sfx}.png`, fullPage: true });
  await axe(p, 'carte Fournisseurs avec un fournisseur compatible');
  await ctx.close();

  // ===== Lecture seule : rien de r103 =====
  {
    const st = seed();
    st.platformRole = 'read_only';
    const v = await open(st);
    await v.p.locator('.console-ai-row').first().waitFor();
    await v.p.waitForTimeout(500);
    ok(
      (await v.p.getByRole('button', { name: /Ajouter un fournisseur compatible/ }).count()) === 0,
      'lecture seule : pas de « Ajouter un fournisseur compatible »',
    );
    await v.ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
