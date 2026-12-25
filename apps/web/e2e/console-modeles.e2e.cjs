/**
 * L41 étape 2 : Console › Modèles IA, section Fournisseurs (spec UX l41-console-modeles-ia §2 et §7).
 * Faux backend, données et clés fictives ; aucun appel réseau.
 *  - Client : pas d'onglet ; #/console/modeles renvoie à l'accueil.
 *  - Admin : état vide, puis clé de déploiement (« Clé définie au déploiement ») ; Tester et enregistrer :
 *    échec → erreur sous le champ, rien n'est gardé ; succès → Connecté, « Clé ajoutée le … », toast ;
 *    la clé n'apparaît JAMAIS (DOM, réponses du faux serveur) ; Tester → toast « Anthropic répond (320 ms) » ;
 *    clé refusée → « Clé refusée » et sa cause ; journal.
 *  - Lecture seule : tout visible, actions désactivées.
 *  - axe sans violation sérieuse. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/console-modeles.e2e.cjs
 */
const fs = require('fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const BAD = 'sk-fictive-refusee-000111';
const GOOD = 'sk-fictive-bonne-000222';
const GOOD2 = 'sk-fictive-bonne-000333';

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
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const bodies = [];
    p.on('response', async (r) => {
      if (r.url().includes('/functions/v1/ai')) bodies.push(await r.text().catch(() => ''));
    });
    await install(p, state);
    return { ctx, p, bodies };
  };

  // ===== Client : rien =====
  {
    const { ctx, p } = await open(seed());
    await p.goto(`${APP}/#/console/modeles`);
    // La redirection suit la lecture du profil : on l'attend (10 s au plus) au lieu d'un délai fixe
    await p.waitForURL((u) => !/console/.test(u.hash), { timeout: 10000 }).catch(() => {});
    ok(!/console/.test(p.url()), `client : #/console/modeles renvoie à l’accueil (${p.url().split('#')[1]})`);
    await ctx.close();
  }

  // ===== Admin de la plateforme =====
  const state = seed();
  state.platformRole = 'admin';
  const { ctx, p, bodies } = await open(state);
  await p.goto(`${APP}/#/console/modeles`);
  await p.getByRole('heading', { name: 'Modèles IA', exact: true }).waitFor();
  const tab = p.locator('.console-top nav').getByRole('link', { name: 'Modèles IA' });
  ok(
    (await tab.count()) === 1 && (await tab.getAttribute('aria-current')) === 'page',
    'onglet « Modèles IA », actif',
  );
  const tabs = await p.locator('.console-top nav a').allInnerTexts();
  ok(
    tabs.at(-1).trim() === 'Modèles IA',
    `onglet après « Équipe et journal » (${tabs.map((x) => x.trim().replace(/\s+/g, ' ')).join(' · ')})`,
  );
  ok(
    await p.getByRole('heading', { name: 'Aucun fournisseur connecté' }).isVisible(),
    'aucune clé : état vide',
  );
  const row = (name) => p.locator('.console-ai-row').filter({ has: p.locator('b', { hasText: name }) });
  ok(
    (await row('OpenAI').locator('.console-ai-pill').innerText()).trim() === 'Clé manquante' &&
      (await p.locator('.console-ai-row.is-soon').count()) === 0 &&
      (await p.getByText('Bientôt').count()) === 0,
    'Fournisseurs : « Clé manquante » ; « Autres fournisseurs » caché (r113)',
  );
  ok(
    (await p.locator('main .fd-btn--primary').count()) === 1 &&
      (await p.locator('main .fd-btn--primary').innerText()).includes('Ajouter une clé'),
    'état vide : un seul bouton primaire, « Ajouter une clé » (les lignes en secondaire)',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/console-modeles-vide${sfx}.png`, fullPage: true });
  await axe(p, 'état vide');

  // Échec : erreur sous le champ, rien n'est gardé
  await p.getByRole('button', { name: 'Ajouter la clé OpenAI' }).click();
  const dlg = p.getByRole('dialog', { name: 'Ajouter la clé OpenAI' });
  await dlg.waitFor();
  const field = dlg.getByLabel('Clé d’API');
  ok(
    (await field.getAttribute('type')) === 'password' &&
      (await dlg.getByRole('button', { name: /Afficher/ }).count()) === 0 &&
      (await dlg.innerText()).includes('Collée une seule fois'),
    'fenêtre : champ mot de passe sans « Afficher », aide « Collée une seule fois »',
  );
  await field.fill(BAD);
  await dlg.getByRole('button', { name: 'Tester et enregistrer' }).click();
  await dlg.getByRole('alert').waitFor();
  ok(
    (await dlg.getByRole('alert').innerText()).includes('Le fournisseur refuse la clé (401)') &&
      !state.aiKeys?.openai &&
      (await field.inputValue()) === '',
    'échec du test : erreur sous le champ, rien n’est enregistré, champ vidé',
  );
  ok(
    await dlg.evaluate(() => {
      const e = document.getElementById('ai-key-e');
      const h = document.getElementById('ai-key-h');
      return (
        document.getElementById('ai-key').closest('.fd-pw').nextElementSibling === e &&
        e.nextElementSibling === h
      );
    }),
    'erreur juste sous le champ, avant l’aide',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/console-modeles-echec${sfx}.png` });
  await axe(p, 'fenêtre en erreur');
  await dlg.getByRole('button', { name: 'Annuler' }).click();

  // Succès : Anthropic
  await p.getByRole('button', { name: 'Ajouter la clé Anthropic' }).click();
  const dlg2 = p.getByRole('dialog', { name: 'Ajouter la clé Anthropic' });
  await dlg2.getByLabel('Clé d’API').fill(GOOD);
  await dlg2.getByRole('button', { name: 'Tester et enregistrer' }).click();
  await p.getByText('Clé Anthropic ajoutée : le fournisseur répond (320 ms)').waitFor();
  await p.waitForTimeout(300);
  ok(
    (await row('Anthropic').locator('.console-ai-pill').innerText()).trim() === 'Connecté' &&
      /Clé ajoutée le /.test(await row('Anthropic').innerText()) &&
      (await p.getByRole('heading', { name: 'Aucun fournisseur connecté' }).count()) === 0,
    'succès : « Connecté », « Clé ajoutée le … », toast, plus d’état vide',
  );

  // Tester
  await p.getByRole('button', { name: 'Tester la clé Anthropic' }).click();
  await p.getByText('Anthropic répond (320 ms)').waitFor();
  const toasts = await p.locator('.toast').allInnerTexts();
  ok(
    toasts.some((x) => x.includes('320\u00a0ms')) &&
      !toasts.some((x) => / ms\)/.test(x.replace(/\u00a0/g, '·'))),
    'Tester : toast « Anthropic répond (320 ms) », espace insécable avant « ms » (NUM-01)',
  );

  // Remplacer
  await p.getByRole('button', { name: 'Remplacer la clé Anthropic' }).click();
  const dlg3 = p.getByRole('dialog', { name: 'Remplacer la clé Anthropic' });
  await dlg3.getByLabel('Clé d’API').fill(GOOD2);
  await dlg3.getByRole('button', { name: 'Tester et enregistrer' }).click();
  await p.getByText('Clé Anthropic remplacée : le fournisseur répond (320 ms)').waitFor();
  ok(state.aiKeys.anthropic === GOOD2, 'Remplacer : la nouvelle clé prend la place');

  // Clé de déploiement et clé refusée (état serveur)
  state.aiEnvKeys = ['elevenlabs'];
  state.aiEnvKeyValue = 'xi-fictive-deploiement-refusee';
  await p.reload();
  await p.getByRole('heading', { name: 'Modèles IA', exact: true }).waitFor();
  ok(
    /Clé définie au déploiement/.test(await row('ElevenLabs').innerText()),
    'clé de déploiement : « Clé définie au déploiement »',
  );
  await p.getByRole('button', { name: 'Tester la clé ElevenLabs' }).click();
  await p.getByText('ElevenLabs : Le fournisseur refuse la clé (401)').waitFor();
  await p.waitForTimeout(400);
  ok(
    (await row('ElevenLabs').locator('.console-ai-pill').innerText()).trim() === 'Clé refusée' &&
      (await row('ElevenLabs').innerText()).includes('Le fournisseur refuse la clé (401)'),
    'test refusé : « Clé refusée » et sa cause',
  );
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/console-modeles-fournisseurs${sfx}.png`, fullPage: true });
  await axe(p, 'fournisseurs (connecté, manquante, refusée)');

  // La clé n'apparaît jamais
  const html = await p.content();
  const all = bodies.join('\n');
  ok(
    ![BAD, GOOD, GOOD2, 'xi-fictive-deploiement-refusee'].some((k) => html.includes(k) || all.includes(k)),
    `aucune clé dans le DOM ni dans les ${bodies.length} réponses du serveur`,
  );

  // Journal
  await p.goto(`${APP}/#/console/equipe`);
  await p.getByRole('table', { name: 'Journal d’audit' }).or(p.locator('table').nth(1)).waitFor();
  const journal = await p.locator('table').nth(1).innerText();
  ok(
    ['Clé IA ajoutée', 'Clé IA remplacée', 'Clé IA testée'].every((x) => journal.includes(x)) &&
      ![GOOD, GOOD2].some((k) => journal.includes(k)),
    'journal : ajoutée, remplacée, testée, sans la clé',
  );
  // L41 étape 6 : colonnes Avant et Après ; pour une clé, un état, jamais la clé
  const heads = (await p.locator('table').nth(1).locator('thead th').allInnerTexts()).map((x) => x.trim());
  const cells = await p
    .locator('table')
    .nth(1)
    .locator('tbody tr')
    .evaluateAll((trs) => trs.map((tr) => [...tr.cells].map((c) => c.textContent.trim())));
  const added = cells.find((r) => r[2] === 'Clé IA ajoutée');
  const replaced = cells.find((r) => r[2] === 'Clé IA remplacée');
  ok(
    heads.join('|') === 'Date|Personne|Action|Objet|Avant|Après' &&
      added?.slice(3).join(' | ') === 'Anthropic | Aucune clé | Clé enregistrée, test réussi' &&
      replaced?.slice(3).join(' | ') === 'Anthropic | Clé enregistrée | Clé remplacée, test réussi' &&
      cells.some((r) => r[2] === 'Clé IA testée' && r[4] && r[5]),
    `journal : objet, avant, après (${JSON.stringify([added?.slice(3), replaced?.slice(3)])})`,
  );
  await ctx.close();

  // ===== 390 px : en-tête en colonne, bouton sous le texte à 12 px (recette UX) =====
  {
    const s390 = seed();
    s390.platformRole = 'admin';
    const c = await themedContext(b, { viewport: { width: 390, height: 844 }, locale: 'fr-FR' });
    const pg = await c.newPage();
    await install(pg, s390);
    await pg.goto(`${APP}/#/console/modeles`);
    await pg.getByRole('heading', { name: 'Modèles IA', exact: true }).waitFor();
    const m = await pg.evaluate(() => {
      const t = document.querySelector('.console-ai-title').getBoundingClientRect();
      const sub = document.querySelector('.console-ai-head p').getBoundingClientRect();
      const btn = document.querySelector('.console-ai-head > a').getBoundingClientRect();
      return {
        titleH: Math.round(t.height),
        gap: Math.round(btn.top - sub.bottom),
        left: Math.round(btn.left - t.left),
        subLines: Math.round(sub.height / 18),
      };
    });
    ok(
      m.titleH <= 32 && Math.abs(m.gap - 12) <= 1 && Math.abs(m.left) <= 1 && m.subLines <= 3,
      `390 px : titre sur une ligne, bouton sous le texte à 12 px, aligné à gauche (${JSON.stringify(m)})`,
    );
    // Règles d'Auto empilées : 8 px entre deux règles (décision du chef)
    await pg.locator('.console-ai-rule').first().waitFor();
    const rg = await pg.evaluate(() => {
      const rs = [...document.querySelectorAll('.console-ai-rule')].map((r) => r.getBoundingClientRect());
      return rs.slice(1).map((r, i) => Math.round(r.top - rs[i].bottom));
    });
    ok(
      // L41 §4 (07/12) : quatre règles (Rapide, Équilibré, Approfondi, repli)
      rg.length === 3 && rg.every((g) => g === 8),
      `390 px : 8 px entre deux règles d’Auto (${rg.join(', ')})`,
    );
    if (SHOTS) await pg.screenshot({ path: `${SHOTS}/console-modeles-390${sfx}.png`, fullPage: true });
    await c.close();
  }

  // ===== Lecture seule =====
  {
    const s = seed();
    s.platformRole = 'read_only';
    s.aiEnvKeys = ['anthropic'];
    const { ctx: c2, p: p2 } = await open(s);
    await p2.goto(`${APP}/#/console/modeles`);
    await p2.getByRole('heading', { name: 'Modèles IA', exact: true }).waitFor();
    const acts = p2.locator('.console-ai-acts button');
    const n = await acts.count();
    const disabled = await acts.evaluateAll((els) =>
      els.every((e) => e.getAttribute('aria-disabled') === 'true'),
    );
    ok(n >= 3 && disabled, `Lecture seule : ${n} actions visibles, toutes désactivées`);
    await acts.first().click({ force: true });
    await p2.waitForTimeout(300);
    ok(
      (await p2.getByRole('dialog').count()) === 0 && !Object.keys(s.aiKeys ?? {}).length,
      'Lecture seule : aucune fenêtre, rien d’écrit',
    );
    await c2.close();
  }

  // ===== Étape 3 : modèle par fonction =====
  {
    const s3 = seed();
    s3.platformRole = 'admin';
    s3.aiEnvKeys = ['elevenlabs'];
    s3.aiKeys = { anthropic: 'sk-fictive-bonne-000444' };
    s3.ai = { ...(s3.ai ?? {}), enabled: true };
    // Décision du chef (07/12, option a) : Haiku proposé ici, pour que ce passage ne vérifie que les fonctions.
    // Par défaut, Haiku n'est pas proposé et la règle Rapide le vise : le bandeau le signale, à raison (testé à
    // l'étape 4, « départ réel »)
    s3.aiAssistant = [
      { model: 'claude-sonnet-5-5', position: 1, proposed: true, tag: 'recommended' },
      { model: 'claude-opus-5-5', position: 2, proposed: true, tag: 'recommended' },
      { model: 'claude-haiku-5-5', position: 3, proposed: true, tag: 'none' },
    ];
    const { ctx: c3, p: p3 } = await open(s3);
    await p3.goto(`${APP}/#/console/modeles`);
    await p3.getByRole('heading', { name: 'Modèle par fonction' }).waitFor();
    const FN = {
      'Assistant IA de l’éditeur': 'assistant',
      'Rédaction automatique': 'write',
      Voix: 'voice',
    };
    const fnRow = (name) =>
      p3.locator('.console-ai-fns .console-ai-row').filter({ has: p3.locator(`#ai-fn-${FN[name]}`) });
    const states = await p3.locator('.console-ai-fns .console-ai-fstate').allInnerTexts();
    ok(
      // D23 (r105) : une seule langue, la fonction « Traduction » n'est plus montrée (5 fonctions)
      states.length === 5 &&
        states.every((x) => x.trim() === 'Actif') &&
        (await p3.locator('.console-ai-attention').count()) === 0 &&
        (await p3.locator('#ai-fn-translate').count()) === 0,
      `5 fonctions (sans « Traduction », D23), toutes « Actif », pas de bandeau (${states.map((x) => x.trim()).join(', ')})`,
    );
    ok(
      (await fnRow('Assistant IA de l’éditeur').locator('.fd-sel').innerText()).includes('Auto · voir') &&
        (await fnRow('Rédaction automatique').locator('.fd-sel').innerText()).includes('Claude Haiku') &&
        (await fnRow('Voix').locator('.fd-sel').innerText()).includes('ElevenLabs · voix multilingue'),
      'défauts : Auto pour l’assistant, Claude Haiku pour la rédaction, ElevenLabs pour la voix',
    );
    // Changement : Rédaction automatique → Claude Opus, toast avec Annuler (avant D23 : sur la Traduction)
    await fnRow('Rédaction automatique').locator('.fd-sel').click();
    await p3.getByRole('option', { name: /Claude Opus/ }).click();
    await p3.getByText('Rédaction automatique : Claude Opus').waitFor();
    ok(s3.aiFnModels.write === 'claude-opus-5-5', 'Rédaction automatique : Claude Opus enregistré');
    await p3.waitForTimeout(200);
    ok(
      (await p3.evaluate(() => document.activeElement?.id)) === 'ai-fn-write',
      'souris : le focus reste sur la liste de la fonction changée (WCAG 2.4.3)',
    );
    await p3.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
    await p3.waitForTimeout(500);
    // Clavier : Entrée, Flèche bas, Entrée sur « Vérification de cohérence »
    await p3.locator('#ai-fn-suggest').focus();
    await p3.keyboard.press('Enter');
    await p3.getByRole('option', { name: /Claude Opus/ }).waitFor();
    await p3.keyboard.press('ArrowDown');
    await p3.keyboard.press('Enter');
    await p3.waitForFunction(() =>
      /Claude Opus/.test(document.getElementById('ai-fn-suggest')?.textContent ?? ''),
    );
    await p3.waitForTimeout(300);
    ok(
      s3.aiFnModels.suggest === 'claude-opus-5-5' &&
        (await p3.evaluate(() => document.activeElement?.id)) === 'ai-fn-suggest',
      'clavier : choix enregistré, le focus reste sur la liste',
    );
    ok(
      (await p3.locator('#ai-fn-suggest').evaluate((e) => Math.round(e.getBoundingClientRect().height))) ===
        40,
      'listes de 40 px (spec §3)',
    );
    ok(
      !s3.aiFnModels.write &&
        (await fnRow('Rédaction automatique').locator('.fd-sel').innerText()).includes('Claude Haiku'),
      'Annuler : retour au modèle précédent (défaut, Claude Haiku)',
    );
    if (SHOTS) await p3.screenshot({ path: `${SHOTS}/console-modeles-fonctions${sfx}.png`, fullPage: true });
    await p3.getByRole('link', { name: 'Historique des changements' }).click();
    await p3.waitForURL(/equipe\?objet=ai/);
    await p3.getByText('Filtré sur Modèles IA').waitFor();
    const jr = (await p3.locator('table').nth(1).locator('tbody tr').allInnerTexts()).map((x) =>
      x.replace(/\s+/g, ' '),
    );
    // L41 étape 6 : objet | avant | après dans leurs colonnes
    const jc = await p3
      .locator('table')
      .nth(1)
      .locator('tbody tr')
      .evaluateAll((trs) =>
        trs.map((tr) =>
          [...tr.cells]
            .slice(3)
            .map((c) => c.textContent.trim())
            .join(' | '),
        ),
      );
    ok(
      jc.includes('Rédaction automatique | Claude Haiku (défaut) | Claude Opus') &&
        jc.includes('Rédaction automatique | Claude Opus | Claude Haiku (défaut)') &&
        !jr.some((x) => /claude-|write|suggest/.test(x)) &&
        jr.every((x) => /Clé IA|Modèle IA/.test(x)),
      `journal filtré sur Modèles IA, lisible (${jr.length} lignes, ex. « ${jr.find((x) => x.includes('Rédaction automatique')) ?? ''} »)`,
    );
    await p3.goto(`${APP}/#/console/modeles`);
    await p3.getByRole('heading', { name: 'Modèle par fonction' }).waitFor();
    await axe(p3, 'modèle par fonction');

    // Modèle retiré : repli et bandeau
    s3.aiFnModels.write = 'claude-ancien-4';
    await p3.reload();
    await p3.getByRole('heading', { name: 'Modèle par fonction' }).waitFor();
    await p3.locator('.console-ai-attention').waitFor();
    ok(
      (await p3.locator('.console-ai-attention').innerText())
        .replace(/\s+/g, ' ')
        .includes('1 fonction en repli, son modèle est retiré : Rédaction automatique.') &&
        (await fnRow('Rédaction automatique').locator('.console-ai-pick.is-retired').count()) === 1 &&
        (await fnRow('Rédaction automatique').innerText())
          .replace(/\s+/g, ' ')
          .includes('Modèle retiré : repli sur Claude Haiku') &&
        (await fnRow('Rédaction automatique').locator('.fd-sel').innerText()).includes(
          'Ancien modèle (retiré)',
        ),
      'modèle retiré : bandeau par cause, bordure orange, repli sur le défaut de la fonction (Claude Haiku)',
    );
    if (SHOTS) await p3.screenshot({ path: `${SHOTS}/console-modeles-retire${sfx}.png`, fullPage: true });
    await axe(p3, 'modèle retiré');

    // Clé manquante : fonctions coupées, l'espace voit « Indisponible pour le moment »
    delete s3.aiFnModels.write;
    s3.aiKeys = {};
    await p3.reload();
    await p3.getByRole('heading', { name: 'Modèle par fonction' }).waitFor();
    await p3.locator('.console-ai-attention').waitFor();
    ok(
      (await fnRow('Rédaction automatique').innerText()).includes('Clé Anthropic manquante\u00a0: coupée') &&
        (await fnRow('Voix').innerText()).includes('Actif') &&
        /3 fonctions coupées faute de clé Anthropic : Assistant IA de l’éditeur, Rédaction automatique et Vérification de cohérence\./.test(
          (await p3.locator('.console-ai-attention').innerText()).replace(/\s+/g, ' '),
        ) &&
        ['assistant', 'translate', 'write'].every((f) => s3.aiCut.includes(f)) &&
        !s3.aiCut.includes('voice'),
      `clé Anthropic manquante : 3 fonctions montrées coupées (${s3.aiCut.join(', ')}), la voix reste active`,
    );
    if (SHOTS) await p3.screenshot({ path: `${SHOTS}/console-modeles-coupee${sfx}.png`, fullPage: true });
    await p3.goto(`${APP}/#/demos/0b5c1f0e-0000-4000-8000-000000000001/edit`);
    await p3.waitForSelector('.canvas-frame img');
    // INSPECTOR v1.1 : l'entrée « Assistance IA » n'est plus dans le panneau du hotspot, mais dans l'Assistant
    await p3.getByRole('button', { name: 'Assistant' }).click();
    await p3.locator('.ai-assistant').waitFor();
    await p3.locator('.ai-assistant .ai-entry').first().waitFor();
    // Entrée amenée en bas de la fenêtre (900 px) : l'infobulle doit rester visible, ouverte au-dessus
    const last = p3.locator('.ai-disabled-wrap').last();
    await last.evaluate((e) => e.scrollIntoView({ block: 'end' }));
    await last.hover();
    await p3.waitForTimeout(250);
    const tr = await last.locator('.ai-tip').evaluate((e) => {
      const r = e.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        h: innerHeight,
        above: e.classList.contains('ai-tip--above'),
      };
    });
    ok(
      tr.top >= 0 && tr.bottom <= tr.h,
      `infobulle visible dans la fenêtre de ${tr.h} px (${tr.top} → ${tr.bottom}${tr.above ? ', ouverte au-dessus' : ''})`,
    );
    const tip = (await p3.locator('.ai-tip').first().textContent()) || '';
    ok(
      (await p3.locator('.ai-entry').first().getAttribute('aria-disabled')) === 'true' &&
        tip.includes('Indisponible pour le moment') &&
        (await p3.getByRole('link', { name: 'Ouvrir le réglage' }).count()) === 0,
      `espace : entrée IA désactivée, « ${tip.trim()} », sans lien vers le réglage`,
    );
    const starters = p3.locator('.ai-as-starters button');
    ok(
      (await p3.locator('.ai-as-unavailable').innerText()).includes('Indisponible pour le moment') &&
        (await starters.count()) === 3 &&
        (await starters.evaluateAll((bs) => bs.every((b) => b.getAttribute('aria-disabled') === 'true'))) &&
        (await p3.locator('.ai-assistant textarea').isDisabled()) &&
        !(s3.aiCalls ?? []).length,
      'Assistant coupé : « Indisponible » dès l’ouverture, suggestions et envoi désactivés, aucune demande',
    );
    if (SHOTS) await p3.screenshot({ path: `${SHOTS}/console-modeles-assistant-coupe${sfx}.png` });
    await c3.close();
  }

  // ===== Étape 4 : modèles proposés dans l'assistant =====
  {
    const s5 = seed();
    s5.platformRole = 'admin';
    s5.aiKeys = { anthropic: 'sk-fictive-bonne-000555' };
    // Toutes les fonctions actives : le bandeau ne parle que des règles d'Auto (recette UX du départ réel)
    s5.aiEnvKeys = ['elevenlabs'];
    s5.ai = { enabled: true };
    const { ctx: c5, p: p5 } = await open(s5);
    await p5.goto(`${APP}/#/console/modeles`);
    await p5.getByRole('heading', { name: 'Assistant IA : modèles proposés' }).waitFor();
    // L41 §4 (07/12) : aperçu du menu « Modèle et effort », libellés génériques (AGENT-01, question 4)
    const preview = async () =>
      // textContent : les titres de section sont en capitales par le CSS seulement
      (
        await p5
          .locator('.console-ai-pv')
          .locator('.console-ai-pv__h, .console-ai-pv__tx > *')
          .allTextContents()
      )
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    const EFFORT =
      'Effort Rapide Réponses courtes, petites modifications Équilibré Le bon réglage pour la plupart des tâches Approfondi Plans longs, toute la démo, vérifications';
    // AGENT-01 §4.3 (réponse du client du 08/12) : vrais noms des modèles, avec l'aide du menu de l'assistant
    const G = (x) =>
      ({
        Sonnet: 'Claude Sonnet Pour la plupart des textes',
        Opus: 'Claude Opus Plus précis, plus lent',
        Haiku: 'Claude Haiku Le plus rapide, pour les textes courts',
      })[x];
    ok(
      (await preview()) ===
        `Modèle Auto Choisit le modèle selon l’effort ${G('Sonnet')} ${G('Opus')} ${EFFORT}`,
      `départ : aperçu en deux sections, Modèle (Auto, Claude Sonnet et Claude Opus sous leur vrai nom) et Effort (${await preview()})`,
    );
    ok(
      (await p5.locator('.console-ai-pv__note').innerText()) ===
        'Tel que les membres de l’espace le voient dans l’assistant.',
      'note de l’aperçu : tel que les membres le voient dans l’assistant',
    );
    // Recette UX (08/12) : titres MODÈLE et EFFORT alignés sur le texte des lignes, retrait du Menu commun
    const align = await p5.evaluate(() => {
      const x = (e) => Math.round(e.getBoundingClientRect().left);
      const menu = document.querySelector('.console-ai-pv');
      const item = document.querySelector('.console-ai-pv__i');
      return {
        heads: [...menu.querySelectorAll('.console-ai-pv__h')].map(x),
        text: x(item) + parseFloat(getComputedStyle(item).paddingLeft),
        pad: getComputedStyle(menu).padding,
      };
    });
    ok(
      align.heads.length === 2 && align.heads.every((h) => h === align.text) && align.pad === '6px',
      `aperçu : titres MODÈLE et EFFORT alignés sur le texte des lignes, retrait intérieur 6 px (${JSON.stringify(align)})`,
    );
    const pv = await p5.evaluate(() => {
      const on = [...document.querySelectorAll('.console-ai-pv__i.is-on')].map((e) => e.textContent.trim());
      return {
        on,
        checks: document.querySelectorAll('.console-ai-pv__i.is-on .console-ai-pv__check').length,
        // AGENT-01 §4.3 (08/12) : le nom du modèle est permis, jamais celui du fournisseur
        real: /Claude Sonnet/.test(document.querySelector('.console-ai-pv').textContent),
        provider: /Anthropic|OpenAI/.test(document.querySelector('.console-ai-pv').textContent),
        rules: [...document.querySelectorAll('.console-ai-rule select, .console-ai-rule [id^="ai-rule-"]')]
          .map((e) => e.id)
          .filter(Boolean),
      };
    });
    ok(
      pv.on.length === 2 &&
        pv.on[0].startsWith('Auto') &&
        pv.on[1].startsWith('Équilibré') &&
        pv.checks === 2 &&
        pv.real &&
        !pv.provider,
      `aperçu : Auto et Équilibré cochés, vrai nom du modèle, jamais le fournisseur (${JSON.stringify(pv)})`,
    );
    // Une règle par niveau, puis le repli ; plus de « Demandes courtes » ni « Analyse de toute la démo »
    const ruleText = (await p5.locator('.console-ai-auto').innerText()).replace(/\s+/g, ' ');
    ok(
      (await p5.locator('#ai-rule-fast').count()) === 1 &&
        (await p5.locator('#ai-rule-balanced').count()) === 1 &&
        (await p5.locator('#ai-rule-deep').count()) === 1 &&
        (await p5.locator('#ai-rule-fallback').count()) === 1 &&
        (await p5.locator('#ai-rule-short, #ai-rule-whole_demo').count()) === 0 &&
        ruleText.includes('Auto choisit le modèle selon l’effort choisi dans l’assistant.') &&
        ruleText.includes(
          'Sans effort choisi (assistant actuel, avant l’agent), Auto applique la règle Équilibré.',
        ) &&
        /Rapide Réponses courtes, petites modifications/.test(ruleText) &&
        /Modèle indisponible ou quota atteint Pour les trois niveaux/.test(ruleText),
      `Auto : Rapide, Équilibré, Approfondi, puis le repli ; introduction et aide (${ruleText})`,
    );
    // Départ réel : Haiku non proposé, la règle Rapide le vise. Avertissement sur Rapide seul, compté dans le bandeau
    const d0 = await p5.evaluate(() => ({
      warn: ['fast', 'balanced', 'deep', 'fallback'].filter((r) => document.getElementById(`ai-rule-${r}-w`)),
      text: document.getElementById('ai-rule-fast-w')?.textContent.trim() ?? '',
      // r104 (spec du 19/12) : encart dédié, titre puis une phrase par règle
      banner: document.querySelector('.console-ai-rw')?.textContent.replace(/\s+/g, ' ') ?? '',
    }));
    ok(
      d0.warn.join() === 'fast' &&
        d0.text === 'Non proposé\u00a0: Auto utilise Claude Sonnet' &&
        d0.banner.startsWith(
          'Une règle d’Auto vise un modèle qui n’est pas proposé.La règle « Rapide » vise Claude Haiku, qui n’est pas dans les modèles proposés. En attendant, Auto utilise Claude Sonnet.',
        ),
      `départ réel (Haiku non proposé) : « Rapide » en attention, « ${d0.text} », bandeau (${d0.banner.trim()})`,
    );
    // Recette UX : bandeau et ligne Rapide en orange, visibles ensemble (page entière, clair et sombre)
    if (SHOTS) await p5.screenshot({ path: `${SHOTS}/auto-par-niveau-depart${sfx}.png`, fullPage: true });
    // « Le suivant de la liste » : seulement pour le repli ; repli séparé par un filet
    await p5.locator('#ai-rule-deep').click();
    const deepOpts = await p5.getByRole('option').allInnerTexts();
    await p5.keyboard.press('Escape');
    await p5.locator('#ai-rule-fallback').click();
    const fbOpts = await p5.getByRole('option').allInnerTexts();
    await p5.keyboard.press('Escape');
    const sep = await p5.evaluate(() => {
      const rows = [...document.querySelectorAll('.console-ai-rule')];
      return rows.map((r) => getComputedStyle(r).borderTopWidth);
    });
    ok(
      !deepOpts.some((o) => /suivant de la liste/.test(o)) &&
        fbOpts.some((o) => /suivant de la liste/.test(o)) &&
        sep.join() === '0px,0px,0px,1px',
      `« Le suivant de la liste » seulement pour le repli, filet avant le repli (${deepOpts.join(' | ')} ; ${sep.join()})`,
    );
    // Haiku proposé : « Claude Haiku » apparaît dans l'aperçu (état A : les trois modèles proposés)
    await p5.locator('#ai-as-p-claude-haiku-5-5').check();
    await p5.getByText('Liste de l’assistant enregistrée').first().waitFor();
    ok(
      (await preview()).includes(`${G('Sonnet')} ${G('Opus')} ${G('Haiku')} Effort`),
      `Haiku proposé : « Claude Haiku » apparaît dans l’aperçu (${await preview()})`,
    );
    ok(
      (await p5.locator('.console-ai-rule__warn').count()) === 0 &&
        (await p5.locator('.console-ai-attention').count()) === 0,
      'état A : Haiku coché, plus de bandeau, Rapide sans orange',
    );
    if (SHOTS) {
      await p5
        .locator('.toast')
        .waitFor({ state: 'detached', timeout: 10000 })
        .catch(() => {});
      // En haut de la page : la barre de la Console, collante, ne se dessine pas au milieu de la capture
      await p5.evaluate(() => scrollTo(0, 0));
      await p5.waitForTimeout(200);
      await p5.screenshot({ path: `${SHOTS}/auto-par-niveau-depart-haiku${sfx}.png`, fullPage: true });
    }
    // Capture sans toast par-dessus la carte
    if (SHOTS)
      await p5
        .locator('.toast')
        .waitFor({ state: 'detached', timeout: 10000 })
        .catch(() => {});
    if (SHOTS)
      await p5
        .locator('section[aria-labelledby="ai-as-t"]')
        .screenshot({ path: `${SHOTS}/auto-par-niveau-a${sfx}.png` });
    // État B : Opus n'est plus proposé, la règle Approfondi garde sa valeur, bordure orange et phrase
    await p5.locator('#ai-as-p-claude-opus-5-5').uncheck();
    await p5.waitForTimeout(400);
    const b = await p5.evaluate(() => {
      const w = document.getElementById('ai-rule-deep-w');
      return {
        text: w?.textContent.trim() ?? '',
        others: ['fast', 'balanced', 'fallback'].filter((r) => document.getElementById(`ai-rule-${r}-w`)),
        value: document.querySelector('#ai-rule-deep')?.textContent ?? '',
        pv: document.querySelector('.console-ai-pv').textContent,
      };
    });
    const bannerB = (await p5.locator('.console-ai-rw').textContent()).replace(/\s+/g, ' ');
    ok(
      b.text === 'Non proposé\u00a0: Auto utilise Claude Sonnet' &&
        b.others.length === 0 &&
        b.value.includes('Claude Opus (non proposé)') &&
        !b.pv.includes('Claude Opus') &&
        bannerB.includes(
          'La règle « Approfondi » vise Claude Opus, qui n’est pas dans les modèles proposés. En attendant, Auto utilise Claude Sonnet.',
        ),
      `état B : Approfondi garde Opus « (non proposé) », « ${b.text} », bandeau « ${bannerB.trim()} », aperçu sans « Claude Opus »`,
    );
    // Capture sans toast par-dessus la carte
    if (SHOTS)
      await p5
        .locator('.toast')
        .waitFor({ state: 'detached', timeout: 10000 })
        .catch(() => {});
    if (SHOTS)
      await p5
        .locator('section[aria-labelledby="ai-as-t"]')
        .screenshot({ path: `${SHOTS}/auto-par-niveau-b${sfx}.png` });
    await p5.locator('#ai-as-p-claude-opus-5-5').check();
    await p5.waitForTimeout(400);
    // Haiku : étiquette « Recommandé », monté en tête
    await p5.locator('#ai-as-tag-claude-haiku-5-5').click();
    await p5.getByRole('option', { name: 'Recommandé' }).click();
    await p5.waitForTimeout(300);
    await p5.getByRole('button', { name: 'Monter : Claude Haiku' }).click();
    await p5.waitForTimeout(300);
    await p5.getByRole('button', { name: 'Monter : Claude Haiku' }).click();
    await p5.waitForTimeout(400);
    ok(
      (await p5.locator('.toast', { hasText: 'Liste de l’assistant enregistrée' }).count()) === 1,
      `quatre enregistrements de suite : un seul toast « Liste de l’assistant enregistrée » (${await p5
        .locator('.toast', { hasText: 'Liste de l’assistant enregistrée' })
        .count()})`,
    );
    ok(
      (await preview()).includes(`${G('Haiku')} ${G('Sonnet')} ${G('Opus')}`) &&
        s5.aiAssistant.map((r) => r.model).join(',') ===
          'claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5' &&
        (await p5.evaluate(() => document.activeElement?.id)) === 'ai-as-up-claude-haiku-5-5',
      'ordre et étiquettes reflétés dans l’aperçu ; le focus reste sur « Monter »',
    );
    // Décocher tout : le dernier est refusé
    for (const m of ['claude-haiku-5-5', 'claude-sonnet-5-5']) {
      await p5.locator(`#ai-as-p-${m}`).uncheck();
      await p5.waitForTimeout(300);
    }
    // Refusé : la case reste cochée (clic simple, pas uncheck(), qui exige un changement d'état)
    await p5.locator('#ai-as-p-claude-opus-5-5').click();
    await p5.waitForTimeout(300);
    ok(
      (await p5.locator('#ai-as-keep').innerText()) === 'Gardez au moins un modèle.' &&
        s5.aiAssistant
          .filter((r) => r.proposed)
          .map((r) => r.model)
          .join(',') === 'claude-opus-5-5',
      'décocher le dernier modèle : refusé, « Gardez au moins un modèle. »',
    );
    // Règle d'Auto, journalisée lisiblement (Opus seul proposé : Rapide et Équilibré visent des modèles retirés)
    await p5.locator('#ai-rule-balanced').click();
    await p5.getByRole('option', { name: 'Claude Opus' }).click();
    await p5.getByText('Règle d’Auto enregistrée').first().waitFor();
    ok(s5.aiAutoRules.balanced === 'claude-opus-5-5', 'règle « Équilibré » → Claude Opus');
    ok(
      (await p5.locator('#ai-rule-fast').innerText()).includes('Claude Haiku (non proposé)'),
      'règle dont le modèle n’est plus proposé : la valeur reste visible, « (non proposé) »',
    );
    // Même motif que « Modèle retiré » : bordure orange, phrase sous la règle, ligne dans le bandeau
    const rw = await p5.evaluate(() => {
      const sel = document.querySelector('#ai-rule-fast');
      const box = sel?.closest('.fd-sel') ?? sel;
      const probe = document.createElement('span');
      probe.style.color = 'var(--fd-color-warning)';
      document.body.append(probe);
      const warnColor = getComputedStyle(probe).color;
      probe.remove();
      const w = document.getElementById('ai-rule-fast-w');
      return {
        border: getComputedStyle(box).borderTopColor,
        warnColor,
        text: w?.textContent ?? '',
        described: sel?.getAttribute('aria-describedby'),
        clipped:
          (w ? w.scrollWidth > w.clientWidth + 1 : true) ||
          [...document.querySelectorAll('.console-ai-rule .fd-sel__value')].some(
            (v) => v.scrollWidth > v.clientWidth + 1,
          ),
        others: ['balanced', 'deep', 'fallback'].filter((r) => document.getElementById(`ai-rule-${r}-w`)),
      };
    });
    ok(
      rw.border === rw.warnColor &&
        rw.text.trim() === 'Non proposé\u00a0: Auto utilise Claude Opus' &&
        rw.described === 'ai-rule-fast-w' &&
        !rw.clipped &&
        rw.others.length === 0,
      `règle « Rapide » : bordure orange, « ${rw.text.trim()} » sans troncature (phrase et valeur des listes), rattachée à la liste`,
    );
    const banner = (await p5.locator('.console-ai-rw').textContent()).replace(/\s+/g, ' ');
    ok(
      banner.includes('La règle « Rapide » vise ') &&
        banner.includes('En attendant, Auto utilise Claude Opus.'),
      `bandeau d’attention : « ${banner.trim()} »`,
    );
    if (SHOTS) await p5.screenshot({ path: `${SHOTS}/console-modeles-assistant${sfx}.png`, fullPage: true });
    await axe(p5, 'liste de l’assistant');
    await p5.getByRole('link', { name: 'Historique des changements' }).click();
    await p5.getByText('Filtré sur Modèles IA').waitFor();
    await p5.locator('table').nth(1).locator('tbody tr').allInnerTexts();
    // Recette UX de l'étape 6 : la liste de l'assistant ne montre que ce qui change, une ligne par
    // changement (objet | avant | après) ; l'objet n'a plus le préfixe « Liste de l'assistant · »
    const jc5 = await p5
      .locator('table')
      .nth(1)
      .locator('tbody tr')
      .evaluateAll((trs) =>
        trs.map((tr) => {
          const cell = (c) => {
            const ds = [...c.querySelectorAll(':scope > div')];
            return ds.length ? ds.map((d) => d.textContent.trim()) : [c.textContent.trim()];
          };
          const [o, a, n] = [...tr.cells].slice(3).map(cell);
          return {
            action: tr.cells[2].textContent.trim(),
            lines: o.map((x, k) => `${x} | ${a[k]} | ${n[k]}`),
          };
        }),
      );
    const lst = jc5.filter((r) => r.action === 'Liste de l’assistant modifiée').flatMap((r) => r.lines);
    if (SHOTS) await p5.screenshot({ path: `${SHOTS}/console-journal-ia${sfx}.png`, fullPage: true });
    ok(
      jc5.some((r) => r.lines[0] === 'Auto · Équilibré | Claude Sonnet | Claude Opus'),
      'journal : règle d’Auto, modèle avant et après',
    );
    const attendu = [
      'Claude Haiku | Non proposé | Proposé',
      'Claude Haiku | Sans étiquette | Recommandé',
      'Ordre | Sonnet · Opus · Haiku | Sonnet · Haiku · Opus',
      'Ordre | Sonnet · Haiku · Opus | Haiku · Sonnet · Opus',
      'Claude Haiku | Proposé | Non proposé',
      'Claude Sonnet | Proposé | Non proposé',
    ];
    ok(
      attendu.every((x) => lst.includes(x)) &&
        !lst.some((x) => /Liste de l’assistant ·|\(Recommandé\)|claude-/.test(x)),
      `journal, liste de l’assistant : seulement ce qui change (${lst.join(' ; ')})`,
    );
    // Export : listes complètes et libellé de l'action
    const [dl] = await Promise.all([
      p5.waitForEvent('download'),
      p5.getByRole('button', { name: 'Exporter' }).click(),
    ]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    ok(
      csv.includes('Liste de l’assistant modifiée') &&
        !/(^|[;,])ai\.assistant_list([;,]|$)/m.test(csv) &&
        csv.includes('Claude Haiku (Recommandé), Claude Sonnet (Recommandé), Claude Opus (Recommandé)'),
      'export CSV : libellé de l’action et listes complètes',
    );
    const at = await p5
      .locator('table')
      .nth(1)
      .locator('tbody tr td.console-audit-at')
      .first()
      .evaluate((td) => ({
        w: Math.round(td.getBoundingClientRect().width),
        h: Math.round(td.getBoundingClientRect().height),
        lh: parseFloat(getComputedStyle(td).lineHeight) || 20,
      }));
    ok(at.w >= 148 && at.h < at.lh * 2 + 24, `date du journal sur une ligne (${JSON.stringify(at)})`);
    // Éditeur : le menu de l'assistant suit la liste de la Console (Opus seul, recommandé)
    await p5.goto(`${APP}/#/demos/0b5c1f0e-0000-4000-8000-000000000001/edit`);
    await p5.waitForSelector('.canvas-frame img');
    await p5.getByRole('button', { name: 'Assistant' }).click();
    await p5.locator('.ai-assistant').waitFor();
    await p5.locator('.aim-pill').click();
    await p5.calme();
    const items = (
      await p5.locator('.aim-menu [role=group]:first-child [role=menuitemradio] .aim-tx b').allInnerTexts()
    ).map((x) => x.trim());
    ok(
      items.join(',') === 'Auto,Claude Opus',
      `éditeur : menu Auto, Claude Opus seulement (${items.join(', ')})`,
    );
    ok(
      (await p5.locator('.aim-menu [data-more]').count()) === 0 &&
        !/Autres modèles|Le propriétaire choisit/.test(await p5.locator('.aim-menu').innerText()),
      'éditeur : pas d’« Autres modèles » quand le sous-menu serait vide, pas de note du propriétaire',
    );
    await c5.close();
  }
  // Recette UX de l'étape 6 : sans clé, puis clé Anthropic ajoutée sur la même page
  {
    const s7 = seed();
    s7.platformRole = 'admin';
    s7.aiKeys = {};
    s7.aiEnvKeys = [];
    const { ctx: c7, p: p7 } = await open(s7);
    await p7.goto(`${APP}/#/console/modeles`);
    await p7.getByRole('heading', { name: 'Assistant IA : modèles proposés' }).waitFor();
    await p7.waitForTimeout(400);
    const avant = {
      banniere: (await p7.locator('.console-ai-attention').count())
        ? (await p7.locator('.console-ai-attention').innerText()).replace(/\s+/g, ' ')
        : '',
      off: await p7.locator('#ai-as-p-claude-sonnet-5-5').isDisabled(),
      aide: (await p7.locator('.console-ai-asrow').first().innerText()).replace(/\s+/g, ' '),
      avert: await p7.locator('.console-ai-rule__warn').count(),
    };
    ok(
      !/règle/.test(avant.banniere) &&
        avant.avert === 0 &&
        avant.off &&
        /Ajoutez la clé Anthropic/.test(avant.aide),
      `sans clé : la cause « clé manquante » passe avant, aucune règle « non proposée » (bandeau : « ${avant.banniere.trim()} »)`,
    );
    await p7.getByRole('button', { name: 'Ajouter la clé Anthropic' }).first().click();
    const dk = p7.getByRole('dialog', { name: 'Ajouter la clé Anthropic' });
    await dk.getByLabel('Clé d’API').fill(GOOD);
    await dk.getByRole('button', { name: 'Tester et enregistrer' }).click();
    await dk.waitFor({ state: 'detached' });
    await p7
      .locator('#ai-as-p-claude-sonnet-5-5:not([disabled])')
      .waitFor({ timeout: 5000 })
      .catch(() => {});
    const apres = {
      off: await p7.locator('#ai-as-p-claude-sonnet-5-5').isDisabled(),
      aide: (await p7.locator('.console-ai-asrow').first().innerText()).replace(/\s+/g, ' '),
    };
    ok(
      !apres.off && !/Ajoutez la clé/.test(apres.aide),
      `clé Anthropic ajoutée sur la même page : la section de l’assistant suit sans rechargement (« ${apres.aide.trim()} »)`,
    );
    await c7.close();
  }
  // Lecture seule : liste et règles désactivées
  {
    const s6 = seed();
    s6.platformRole = 'read_only';
    s6.aiEnvKeys = ['anthropic'];
    const { ctx: c6, p: p6 } = await open(s6);
    await p6.goto(`${APP}/#/console/modeles`);
    await p6.getByRole('heading', { name: 'Assistant IA : modèles proposés' }).waitFor();
    ok(
      (await p6
        .locator('.console-ai-aslist input[type=checkbox]')
        .evaluateAll((xs) => xs.every((x) => x.disabled))) &&
        (await p6
          .locator('.console-ai-moves button')
          .evaluateAll((xs) => xs.every((x) => x.getAttribute('aria-disabled') === 'true'))),
      'Lecture seule : cases et Monter / Descendre désactivés',
    );
    await c6.close();
  }

  // ===== Fonction coupée pendant que l'éditeur est ouvert (503 UNAVAILABLE) =====
  {
    const s4 = seed();
    s4.ai = { enabled: true };
    const { ctx: c4, p: p4 } = await open(s4);
    await p4.goto(`${APP}/#/demos/0b5c1f0e-0000-4000-8000-000000000001/edit`);
    await p4.waitForSelector('.canvas-frame img');
    // INSPECTOR v1.1 : « Assistance IA » est dans l'Assistant, plus dans le panneau du hotspot
    await p4.getByRole('button', { name: 'Assistant' }).click();
    await p4.locator('.ai-assistant').waitFor();
    const menu = p4.locator('.ai-assistant').getByRole('button', { name: 'Assistance IA' }).first();
    await menu.waitFor();
    // TutoClick coupe la rédaction après l'ouverture de l'éditeur (menu déjà ouvert : l'état de l'IA, relu par le
    // panneau, ne désactive pas l'entrée avant le clic)
    await menu.click();
    const shorten = p4.getByRole('menuitem', { name: 'Raccourcir' });
    await shorten.waitFor();
    s4.aiCut = ['write'];
    await shorten.click();
    await p4.waitForFunction(() => document.activeElement?.classList.contains('ai-entry'));
    const focused = await p4.evaluate(() => {
      const a = document.activeElement;
      const wrap = a?.closest('.ai-disabled-wrap');
      const live = [...document.querySelectorAll('[role="status"], [role="alert"]')]
        .map((e) => ({ role: e.getAttribute('role'), text: e.textContent ?? '' }))
        .filter((e) => e.text.includes('Indisponible pour le moment'));
      return {
        disabled: a?.getAttribute('aria-disabled'),
        describedby: a?.getAttribute('aria-describedby'),
        tip: wrap?.querySelector('.ai-tip')?.textContent ?? '',
        live,
      };
    });
    ok(
      focused.disabled === 'true' && focused.tip.includes('Indisponible pour le moment'),
      `coupée pendant l’édition : 503 UNAVAILABLE, le focus va à l’entrée désactivée, « ${focused.tip.trim()} »`,
    );
    ok(
      focused.live.length === 1 && focused.live[0].role === 'status' && !focused.describedby,
      `« Indisponible » annoncé une seule fois, par role=status (${JSON.stringify(focused.live)}, description au focus : ${focused.describedby ?? 'aucune'})`,
    );
    await p4.keyboard.press('Tab');
    await p4.keyboard.press('Shift+Tab');
    ok(
      !!(await p4.evaluate(() => document.activeElement?.getAttribute('aria-describedby'))),
      'au retour sur l’entrée, la description est de nouveau rattachée',
    );
    await c4.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();
