/**
 * Recette L48-F (spec docs/ux/specs/l48f-integrations.md §5). Données fictives (acme.example).
 *  - « Toutes » : Webhooks, Clés d'API et Slack ; les intégrations « Bientôt » sont cachées (r113)
 *    ni clic ; Slack (ALERT-01) : webhook entrant, test, état « Connecté », retrait ;
 *  - « Connectées » vide puis avec 2 webhooks actifs ; « Connecter » ouvre « Ajouter un webhook » ;
 *  - demande à la DSI (mailto avec sujet) ; rien sans lien du support ; page Webhooks et détail ;
 *  - 390 px : select « Catégorie », pas de défilement horizontal ; segmenté aux flèches ; axe.
 * Usage : node e2e/l48f-integrations.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { optionsOf, pick } = require('./_select.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

const hook = (id, state, ws) => ({
  id,
  workspace_id: ws,
  url: `https://hooks.acme.example/${id}`,
  name: null,
  events: ['demo.completed'],
  state,
  failures: state === 'paused_auto' ? 6 : 0,
  secret_hint: 'b58b',
  created_by: null,
  created_at: new Date(Date.now() - 86400_000).toISOString(),
  updated_at: new Date(Date.now() - 86400_000).toISOString(),
});

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const open = async (data, path = '/settings/integrations', width = 1440) => {
    const page = await (await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, data);
    // Vérification locale de la CI lente : SLOW_ANIM=0.05 ralentit les animations (CDP)
    if (process.env.SLOW_ANIM) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Animation.enable');
      await cdp.send('Animation.setPlaybackRate', { playbackRate: Number(process.env.SLOW_ANIM) });
    }
    await page.goto(`${APP}/#${path}`);
    return page;
  };
  const axe = async (page, label) => {
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    const bad = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    ok(bad.length === 0, `axe ${label} : ${bad.map((v) => v.id).join(', ') || '0 violation grave'}`);
  };

  // ===== Sans webhook, lien du support en mailto =====
  const s = seed();
  s.tables.webhooks = [];
  s.tables.workspaces[0].settings = {
    ...(s.tables.workspaces[0].settings ?? {}),
    helpContact: 'dsi@acme.example',
  };
  const p = await open(s);
  await p.locator('.int-list').first().waitFor();
  // r113 : les intégrations « Bientôt » sont cachées ; un groupe vide disparaît
  const groups = await p.locator('.int-group__t').allTextContents();
  ok(
    !groups.includes('Mesure d’audience') &&
      !groups.includes('Relation usagers') &&
      (await p.locator('.int-group').evaluateAll((l) => l.every((g) => g.querySelector('.int-list > li')))),
    `« Toutes » : seulement les groupes qui ont une intégration (${groups.join(', ')})`,
  );
  const rows = p.locator('.int-list > li');
  const soon = p.locator('.int-list > li .int-soon');
  ok(
    (await rows.count()) === 3 && (await soon.count()) === 0,
    `3 lignes, aucune « Bientôt » : Webhooks, Clés d’API et Slack (${await rows.count()}, ${await soon.count()})`,
  );
  ok(
    (await p.locator('.int-list > li[aria-disabled="true"]').count()) === 0,
    `r113 : aucune ligne désactivée (${await p.locator('.int-list > li[aria-disabled="true"]').count()})`,
  );
  ok(
    (await p
      .locator('.int-list > li[aria-disabled="true"] a, .int-list > li[aria-disabled="true"] button')
      .count()) === 0,
    'lignes « Bientôt » : rien de focalisable',
  );
  ok((await p.locator('.int-list .badge').count()) === 0, 'aucun badge');
  const wh = rows.first();
  ok((await wh.innerText()).startsWith('Webhooks'), 'Webhooks en tête d’Automatisation');
  // Connecter : la boîte « Ajouter un webhook »
  await wh.getByRole('button', { name: 'Connecter' }).click();
  await p.getByRole('dialog', { name: 'Ajouter un webhook' }).waitFor();
  ok(true, '« Connecter » ouvre « Ajouter un webhook »');
  await p.keyboard.press('Escape');
  // Demande à la DSI
  const href = await p.getByRole('link', { name: 'Écrivez-nous' }).getAttribute('href');
  ok(
    href === 'mailto:dsi@acme.example?subject=Demande%20de%20connexion' &&
      /Besoin d’une autre connexion\s\?\s*Écrivez-nous\./.test(await p.locator('.int-need').innerText()),
    `demande à la DSI : « Besoin d’une autre connexion ? Écrivez-nous. » (${href})`,
  );
  // Connectées, vide
  await p.getByRole('radio', { name: 'Connectées' }).click();
  await p.waitForURL(/categorie=connectees/);
  await p.getByText('Aucune connexion active').waitFor();
  ok(true, '« Connectées » : état vide');
  ok(
    (await p.getByRole('button', { name: 'Ajouter un webhook' }).count()) === 0 &&
      (await p.locator('.fd-es').getByRole('button', { name: 'Voir les intégrations' }).count()) === 1,
    '« Connectées » : pas d’« Ajouter un webhook » répété, « Voir les intégrations » (EMPTY-01)',
  );
  // Clavier : flèches dans le segmenté
  await p.getByRole('radio', { name: 'Connectées' }).focus();
  await p.keyboard.press('ArrowRight');
  await p.waitForURL(/categorie=communication/);
  await p.locator('.int-list > li', { hasText: 'Slack' }).waitFor();
  ok(
    (await p.getByRole('radio', { name: 'Communication' }).evaluate((el) => el === document.activeElement)) &&
      (await p.locator('.int-group__t').count()) === 0,
    'flèche droite : Communication, sans titre de groupe',
  );
  await axe(p, 'Intégrations (aucune connexion)');

  // ===== ALERT-01 §7-8 : Slack par webhook entrant (adresse fictive, aucun appel réel) =====
  const FAKE_HOOK = 'https://hooks.slack.com/services/T000FICTIF/B000FICTIF/cle-factice';
  const slackLi = p.locator('.int-list > li', { hasText: 'Slack' });
  ok(
    /Recevoir les alertes analytics dans un canal\./.test(await slackLi.innerText()) &&
      (await slackLi.locator('.int-soon').count()) === 0,
    'Slack : ligne disponible, plus de « Bientôt »',
  );
  await slackLi.getByRole('button', { name: 'Connecter Slack' }).click();
  // Planche 4 : en-tête standard, événements en lignes, lien d'aide, Connecter (test), état masqué
  const sd = p.getByRole('dialog', { name: 'Slack' });
  await sd.waitFor();
  // Mesures après l'animation d'ouverture (scale 0,98) : sur une machine lente, elle est encore en cours
  await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  const field = sd.getByLabel('Adresse du webhook entrant');
  ok(
    (await sd.locator('.fd-modal__sub').innerText()) === 'Les alertes de l’espace dans un canal.' &&
      (await field.getAttribute('placeholder')) === 'https://hooks.slack.com/services/…' &&
      (await field.evaluate((el) => el === document.activeElement)) &&
      Math.round((await field.boundingBox()).height) === 40,
    'fenêtre Slack : sous-titre d’une ligne, champ de 40 px avec l’exemple, focus dessus',
  );
  ok(
    (await sd.locator('.fd-modal__foot button').allInnerTexts()).map((x) => x.trim()).join(' | ') ===
      'Annuler | Connecter',
    'non connecté : « Annuler » et « Connecter »',
  );
  const evRows = sd.locator('.int-slack__ev > li');
  const rowGeo = await evRows.evaluateAll((l) =>
    l.map((x) => ({
      h: Math.round(x.getBoundingClientRect().height),
      state: Math.round(x.querySelector('.int-slack__state').getBoundingClientRect().width),
      tile: Math.round(x.querySelector('.int-slack__tile').getBoundingClientRect().width),
    })),
  );
  ok(
    (await evRows.count()) >= 1 &&
      rowGeo.every((g) => g.h >= 56 && g.state === 64 && g.tile === 32) &&
      (await sd.getByRole('switch', { name: 'Alertes analytics' }).isChecked()) &&
      (await sd.locator('.int-slack__soon').count()) === 0 &&
      (await sd.locator('.int-slack__ev').evaluate((e) => getComputedStyle(e).borderRadius)) === '12px',
    `événements : liste encadrée (rayon 12), lignes de 56 px, tuile 32, colonne d’état 64 ; interrupteur des alertes, leads et commentaires « Bientôt » cachés (r113) (${JSON.stringify(rowGeo)})`,
  );
  const how = sd.getByRole('link', { name: 'Comment obtenir l’adresse ?' });
  ok(
    (await how.getAttribute('target')) === '_blank' &&
      /^https:\/\/api\.slack\.com\//.test(await how.getAttribute('href')) &&
      (await sd.locator(`#${await field.getAttribute('aria-describedby')}`).innerText()) ===
        'Elle est masquée une fois enregistrée.',
    'lien « Comment obtenir l’adresse ? » (nouvel onglet) ; aide sans l’exemple répété',
  );
  const helpGap = await field.evaluate((f) =>
    Math.round(
      document.getElementById(f.getAttribute('aria-describedby')).getBoundingClientRect().top -
        f.getBoundingClientRect().bottom,
    ),
  );
  ok(helpGap === 8, `aide à 8 px sous le champ (${helpGap} px)`);
  // Adresse refusée : autre hôte
  await field.fill('https://hooks.slack.com.evil.example/services/T000FICTIF/B000FICTIF/cle-factice');
  await sd.getByRole('button', { name: 'Connecter' }).click();
  await sd.getByText('Indiquez une adresse https://hooks.slack.com/services/…').waitFor();
  ok(
    (await field.getAttribute('aria-invalid')) === 'true' && !s.slack,
    'autre hôte que hooks.slack.com : erreur sous le champ, rien n’est enregistré',
  );
  await axe(p, 'Intégrations, fenêtre Slack (erreur)');
  // Slack refuse le message de test : erreur sous le champ, rien n'est gardé
  s.slackTestFails = true;
  await field.fill(FAKE_HOOK);
  await sd.getByRole('button', { name: 'Connecter' }).click();
  await sd.getByText('Slack n’a pas accepté le message de test. Vérifiez l’adresse.').waitFor();
  ok(!s.slack, 'Connecter : test refusé, erreur sous le champ, rien n’est gardé');
  s.slackTestFails = false;
  // Connecter : adresse vérifiée par un test
  await field.fill(FAKE_HOOK);
  await sd.getByRole('button', { name: 'Connecter' }).click();
  await p.getByText('Slack connecté').waitFor();
  ok(
    s.slack?.url === FAKE_HOOK && s.slack.tests === 1 && !('app_url' in s.slack),
    'Connecter : adresse enregistrée, un message de test envoyé ; le navigateur n’envoie pas l’adresse de l’app',
  );
  await sd.locator('.int-slack__on').waitFor();
  const tb = await sd.locator('.fd-modal__titlerow h2').boundingBox();
  const bb = await sd.locator('.int-slack__on').boundingBox();
  ok(Math.round(bb.x - (tb.x + tb.width)) === 8, 'étiquette « Connecté » à côté du titre (8 px)');
  ok(
    (await sd.locator('.int-slack__on').innerText()) === 'Connecté' &&
      (await sd.locator('.int-slack__ro').innerText()).trim() === 'hooks.slack.com/services/T000…/••••' &&
      (await sd.getByLabel('Adresse du webhook entrant').count()) === 0 &&
      !(await sd.innerText()).includes('cle-factice') &&
      (await sd.getByText('Pour changer de canal, déconnectez Slack puis reconnectez-le.').count()) === 1,
    'connecté : étiquette « Connecté » près du titre, adresse masquée en lecture seule, aide pour changer de canal',
  );
  const save = sd.getByRole('button', { name: 'Enregistrer' });
  const foot = await sd.evaluate((d) => {
    const [rm, test, sv] = [...d.querySelectorAll('.fd-modal__foot button')];
    return {
      order: [rm, test, sv].map((b) => b.textContent.trim()).join(' | '),
      left: rm.getBoundingClientRect().right < test.getBoundingClientRect().left - 40,
      danger: getComputedStyle(rm).color,
    };
  });
  ok(
    foot.order === 'Déconnecter | Envoyer un test | Enregistrer' && foot.left && (await save.isDisabled()),
    `connecté : « Déconnecter » à gauche, « Envoyer un test » et « Enregistrer » (désactivé) à droite (${foot.order})`,
  );
  await axe(p, 'Intégrations, fenêtre Slack (connecté)');
  // Pied mobile : « Déconnecter » est une cible tactile de 32 px de haut au moins
  const vp = p.viewportSize();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(200);
  const rmH = await sd
    .getByRole('button', { name: 'Déconnecter' })
    .evaluate((b) => b.getBoundingClientRect().height);
  ok(rmH >= 32, `390 px : « Déconnecter » fait ${Math.round(rmH)} px de haut (32 au moins)`);
  await p.setViewportSize(vp);
  await p.waitForTimeout(200);
  // Interrupteur : Enregistrer s'active, puis enregistre
  await sd.getByRole('switch', { name: 'Alertes analytics' }).click({ force: true });
  ok(!(await save.isDisabled()), 'interrupteur changé : « Enregistrer » actif');
  await save.click();
  await p.waitForFunction(() => true);
  for (let i = 0; i < 30 && s.slack.alerts !== false; i++) await p.waitForTimeout(100);
  ok(
    s.slack.alerts === false && (await save.isDisabled()),
    'Enregistrer : alertes coupées, bouton à nouveau désactivé',
  );
  await p.keyboard.press('Escape');
  await sd.waitFor({ state: 'detached' });
  ok(/Connecté/.test(await slackLi.innerText()), 'ligne Slack : « Connecté »');
  await p.getByRole('radio', { name: 'Connectées' }).click();
  await p.waitForURL(/categorie=connectees/);
  await p.locator('.int-list--bare > li').first().waitFor();
  ok(
    (await p.locator('.int-list > li').count()) === 1 &&
      /Slack/.test(await p.locator('.int-list > li').innerText()),
    `« Connectées » : Slack y figure (${await p.locator('.int-list > li').count()} : ${(await p.locator('.int-list').innerText()).replace(/\n/g, ' ')})`,
  );
  // Slack refuse le test : le message le dit
  await p.getByRole('button', { name: 'Ouvrir Slack' }).click();
  await sd.locator('.int-slack__on').waitFor();
  s.slackTestFails = true;
  await sd.getByRole('button', { name: 'Envoyer un test' }).click();
  await p.getByText('Le test n’a pas pu être envoyé').waitFor();
  ok(s.slack.tests === 1, 'test refusé par Slack : « Le test n’a pas pu être envoyé »');
  s.slackTestFails = false;
  // Déconnexion, avec confirmation
  await sd.getByRole('button', { name: 'Déconnecter' }).click();
  await p
    .getByRole('dialog', { name: 'Déconnecter Slack ?' })
    .getByRole('button', { name: 'Déconnecter' })
    .click();
  await p.getByText('Slack déconnecté').waitFor();
  ok(s.slack === null, '« Déconnecter » (confirmé) : webhook retiré');
  await p.keyboard.press('Escape');
  await p.context().close();

  // ===== Avec webhooks, sans lien du support =====
  const s2 = seed();
  const ws = s2.tables.workspaces[0].id;
  s2.tables.webhooks = [
    hook('wh-1', 'active', ws),
    hook('wh-2', 'active', ws),
    hook('wh-3', 'paused_auto', ws),
  ];
  s2.tables.workspaces[0].settings = { ...(s2.tables.workspaces[0].settings ?? {}), helpContact: null };
  const q = await open(s2, '/settings/integrations?categorie=connectees');
  await q.locator('.int-list').waitFor();
  const line = q.locator('.int-list > li');
  ok(
    (await line.count()) === 1 && /2 actifs/.test(await line.innerText()),
    '« Connectées » : Webhooks · 2 actifs',
  );
  ok(
    /1 suspendu après des échecs/.test(await line.innerText()) &&
      (await line.locator('.int-row__warn').evaluate((el) => {
        const probe = document.createElement('i');
        probe.style.color = 'var(--fd-color-text-muted)';
        document.body.append(probe);
        const muted = getComputedStyle(probe).color;
        probe.remove();
        return getComputedStyle(el).color === muted && !el.classList.contains('fd-status-badge');
      })),
    '« 1 suspendu après des échecs » en texte gris (recette BADGE-01)',
  );
  ok(
    (await q.locator('.int-need').count()) === 0 &&
      (await q.getByRole('link', { name: 'Renseigner le lien du support' }).count()) === 0,
    'recette r113 : sans lien du support, aucune ligne « Besoin d’une autre connexion »',
  );
  await q.locator('.int-row--link', { hasText: 'Webhooks' }).click();
  await q.waitForURL(/settings\/integrations\/webhooks$/);
  await q.locator('.l23 tbody tr').first().waitFor();
  ok((await q.locator('.l23 tbody tr').count()) === 3, 'page Webhooks : la liste');
  ok(
    (await q.locator('.fd-crumb').innerText()).includes('Intégrations') &&
      (await q.getByRole('heading', { level: 1 }).innerText()) === 'Webhooks',
    'page Webhooks : fil « … › Intégrations », titre « Webhooks »',
  );
  ok(
    (await q.locator('.l23 tbody .badge-success, .l23 tbody .badge-warning').count()) === 0,
    'état en texte avec un point (T4)',
  );
  await axe(q, 'page Webhooks');
  await q.goto(`${APP}/#/settings/integrations/wh-1`);
  await q.locator('.fd-crumb').getByRole('link', { name: 'Webhooks' }).waitFor();
  ok(true, 'détail : fil « … › Intégrations › Webhooks »');
  await q.goto(`${APP}/#/settings/integrations#webhooks`);
  await q.waitForURL(/settings\/integrations\/webhooks$/);
  ok(true, 'ancien lien #webhooks : page Webhooks');
  await q.context().close();

  // ===== 390 px =====
  const m = await open(seed(), '/settings/integrations', 390);
  await m.locator('.int-list').first().waitFor();
  // Point 10 du parcours d'un auteur régulier : sous 480 px, le filtre est une liste déroulante (maison, jamais native)
  const cat = m.getByRole('combobox', { name: 'Catégorie' });
  ok(
    (await cat.isVisible()) &&
      (await m.locator('.int select').count()) === 0 &&
      (await optionsOf(cat)).includes('Communication'),
    '390 px : filtre en liste déroulante, aucun select natif',
  );
  ok(
    await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    '390 px : pas de défilement horizontal',
  );
  await pick(cat, 'Automatisation');
  await m.waitForURL(/categorie=automatisation/);
  // Attendre que la liste soit stable (l'ancienne liste disparaît après le changement de catégorie)
  const two = await m
    .waitForFunction(() => document.querySelectorAll('.int-list > li').length === 2, null, { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  ok(two, '390 px : Automatisation, 2 lignes (Webhooks, Clés d’accès)');
  await axe(m, '390 px');
  await m.context().close();

  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' / ')}` : ''}`);
  await b.close();
})();
