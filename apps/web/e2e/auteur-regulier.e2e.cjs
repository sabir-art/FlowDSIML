/**
 * Parcours d'un auteur régulier (25/12) : les accrocs relevés en rouvrant une démo, en l'éditant, puis en passant par
 * Analytics, les Paramètres et l'équipe. Données fictives.
 *  1. liste des démos : « Déplacer » ne bouge rien avant sa confirmation ; la carte archivée ou supprimée ne perd pas le
 *     focus sur la page ;
 *  2. éditeur : recherche sans boucle de rendu, suppression d'étape expliquée, assistant désactivé entier dans son
 *     panneau et focus sur le titre ;
 *  3. Paramètres : fenêtre « Nouvelle variable » à sa taille, fil d'Ariane sans doublon, focus sur le bilan d'invitation ;
 *  4. 390 px : onglet du menu « Plus » visible, « Exporter » du Temps réel et titre du quiz dans la page.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/auteur-regulier.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const errors = [];
  const ouvre = async (route, width = 1440, state = seed()) => {
    const page = await (
      await themedContext(b, {
        viewport: { width, height: 900 },
        locale: 'fr-FR',
        timezoneId: 'Europe/Paris',
      })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    // Avertissements de React : clés en double, boucle de rendu
    page.on('console', (m) => {
      if (m.type() === 'error' && /same key|Maximum update depth/.test(m.text()))
        errors.push(m.text().slice(0, 120));
    });
    await install(page, state);
    await page.goto(`${APP}/#${route}`);
    return page;
  };
  const shot = async (page, nom) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/auteur-${nom}${sfx}.png` });
  };
  const focus = (page) =>
    page.evaluate(() => {
      const a = document.activeElement;
      return a === document.body ? 'BODY' : a.id || a.textContent.trim().slice(0, 40);
    });
  const demo = seed().tables.demos[0].id;

  // ───────────────────────── 1. Liste des démos ─────────────────────────
  {
    const s = seed();
    const now = new Date().toISOString();
    s.tables.folders.push({
      id: 'f-1',
      workspace_id: 'ws-1',
      name: 'Commercial',
      parent_id: null,
      created_at: now,
    });
    const page = await ouvre('/', 1440, s);
    const menu = async (item) => {
      await page.getByRole('button', { name: 'Actions pour Démo CRM' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    const d = page.locator('dialog[open]');
    const dossier = () => s.tables.demos.find((x) => x.id === demo).folder_id;
    const choisir = async () => {
      await d.getByRole('combobox').click();
      await page.getByRole('option', { name: 'Commercial' }).click();
    };
    await menu('Déplacer vers…');
    ok(/Déplacer «\sDémo CRM\s»/.test(await d.innerText()), 'Déplacer : la fenêtre nomme la démo');
    await choisir();
    await d.getByRole('button', { name: 'Annuler' }).click();
    await d.waitFor({ state: 'detached' });
    ok(!dossier(), 'Déplacer puis « Annuler » : la démo n’a pas bougé');
    await menu('Déplacer vers…');
    await choisir();
    await d.getByRole('button', { name: 'Déplacer', exact: true }).click();
    await jusqua(() => dossier() === 'f-1');
    ok(dossier() === 'f-1', 'Déplacer : la démo est rangée dans le dossier');
    await d.waitFor({ state: 'detached' });
    await menu('Archiver');
    await jusqua(async () => (await focus(page)) === 'demos-list-title');
    ok(
      (await focus(page)) === 'demos-list-title',
      `démo archivée : focus sur la liste (${await focus(page)})`,
    );
    await page.context().close();
  }

  // ───────────────────────── 2. Éditeur ─────────────────────────
  {
    const page = await ouvre(`/demos/${demo}/edit`);
    await page.getByRole('button', { name: 'Actions de l’étape 1' }).waitFor();
    await page.keyboard.press('Control+f');
    const cherche = page.getByRole('textbox', { name: 'Rechercher', exact: true });
    await cherche.waitFor();
    ok(
      (await cherche.getAttribute('placeholder')) === 'Rechercher',
      'recherche : le champ dit à quoi il sert',
    );
    await cherche.fill('opportunité');
    await page.getByText('1 sur 2', { exact: true }).waitFor();
    ok(true, 'recherche : résultats comptés, sans boucle de rendu (voir les erreurs, en fin de test)');
    await shot(page, 'recherche');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Supprimer l’étape' }).click();
    const d = page.locator('dialog[open]');
    ok(
      /Cette action est définitive\./.test(await d.innerText()),
      'supprimer une étape : la fenêtre dit ce qui est perdu',
    );
    await d.getByRole('button', { name: 'Annuler' }).click();
    await d.waitFor({ state: 'detached' });

    await page.locator('[data-tool="assistant"]').click();
    await page.getByText('L’assistant est désactivé pour cet espace.').waitFor();
    await jusqua(async () => (await focus(page)) === 'ed-tool-title');
    ok(
      (await focus(page)) === 'ed-tool-title',
      `assistant désactivé : focus sur le titre (${await focus(page)})`,
    );
    const coupes = await page.evaluate(() => {
      const corps = document.querySelector('.ed-tool__body').getBoundingClientRect();
      return [...document.querySelectorAll('.ai-assistant, .ai-assistant .fd-composer *')]
        .filter(
          (e) =>
            e.getClientRects().length &&
            getComputedStyle(e).visibility === 'visible' &&
            e.getBoundingClientRect().right > corps.right + 1,
        )
        .map((e) => String(e.className.baseVal ?? e.className));
    });
    ok(!coupes.length, `assistant désactivé : rien n’est coupé à droite du panneau (${coupes})`);
    await shot(page, 'assistant');
    await page.context().close();
  }

  // ───────────────────────── 3. Paramètres ─────────────────────────
  {
    const page = await ouvre('/settings/variables');
    await page.getByRole('button', { name: 'Nouvelle variable' }).click();
    const d = page.locator('dialog[open]');
    await d.getByRole('button', { name: 'Créer la variable' }).waitFor();
    const vide = await d.evaluate(
      (e) =>
        e.getBoundingClientRect().bottom - e.querySelector('.fd-modal__foot').getBoundingClientRect().bottom,
    );
    ok(Math.abs(vide) <= 2, `« Nouvelle variable » : pas de vide sous les boutons (${vide} px)`);
    await shot(page, 'variable');
    await page.goto(`${APP}/#/settings/integrations/webhooks`);
    await page.getByRole('button', { name: 'Ajouter un webhook' }).waitFor();
    await page.goto(`${APP}/#/settings/members`);
    await page.getByRole('button', { name: 'Inviter' }).first().click();
    await d.locator('#inv-email').fill('claire@agence.example');
    await d.getByRole('button', { name: /^Envoyer/ }).click();
    await d.getByText('1 invitation envoyée').waitFor();
    ok(
      (await focus(page)).startsWith('1 invitation envoyée'),
      `invitation partie : focus sur le bilan (${await focus(page)})`,
    );
    await page.context().close();
  }

  // ───────────────────────── 4. 390 px ─────────────────────────
  {
    const dedans = (sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth - 8;
    };
    const page = await ouvre('/analytics?tab=live', 390);
    await page.locator('.lv-export').waitFor();
    await jusqua(() => page.evaluate(dedans, '.an-more.is-active'));
    ok(
      await page.evaluate(dedans, '.an-more.is-active'),
      '390 px : l’onglet « Temps réel » ouvert est visible',
    );
    ok(await page.evaluate(dedans, '.lv-export'), '390 px : « Exporter » tient dans la page');
    await shot(page, 'direct-390');
    await page.goto(`${APP}/#/demos/${demo}/quiz`);
    await page.locator('.quiz-page__title').waitFor();
    const [titre, barre] = await page.evaluate(() =>
      ['.quiz-page__title', '.quiz-page > header'].map(
        (x) => document.querySelector(x).getBoundingClientRect().height,
      ),
    );
    ok(titre <= barre, `390 px : le titre du quiz tient dans sa barre (${titre} / ${barre} px)`);
    await page.context().close();
  }

  ok(errors.length === 0, `aucune erreur ni avertissement (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
