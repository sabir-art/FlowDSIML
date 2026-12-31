/**
 * SH-01 (docs/ux/propositions/publier-partager) : Partager avant et après la première publication.
 *  1. jamais publiée : « Accès » seul, les autres modes grisés avec la raison ; aucun lien ni paramètre d'URL ;
 *     l'accès le plus réservé en premier, l'accès actuel coché, « Publier » à l'écran ; choix pas encore
 *     enregistré : « Publier » inactif, avec la raison ; choix enregistré : repris dans la fenêtre Publier ;
 *  2. après la publication : « Démo publiée ! », puis le lien, focus sur « Copier le lien », lien copié en entier ;
 *     la boîte ne revient pas à l'ouverture suivante ;
 *  3. démo dépubliée : le bandeau d'avant, tous les modes ouverts.
 * 1440 et 390 px, axe dans chaque état. Faux Supabase, données fictives.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/partager-publier.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const RAISON = 'Publiez la démo pour régler le partage.';

const ok = (c, l, extra) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}${!c && extra !== undefined ? ` (${extra})` : ''}`);
  if (!c) process.exitCode = 1;
};
const plain = (x) =>
  String(x ?? '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const width of [1440, 390]) {
    const tag = `${width} px`;
    const ctx = await themedContext(b, {
      viewport: { width, height: width < 600 ? 844 : 900 },
      locale: 'fr-FR',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    s.tables.workspaces[0].public_links_enabled = true;
    const demo = s.tables.demos[0];
    s.tables.demo_access = [
      {
        demo_id: demo.id,
        workspace_id: 'ws-1',
        mode: 'domain',
        domains: ['agence.example'],
        ask_email: false,
        expires_at: null,
        password_changed_at: null,
      },
    ];
    await install(page, s);
    const axe = async (etat) => {
      const v = (await new AxeBuilder({ page }).include('dialog.shd-dialog').analyze()).violations.filter(
        (x) => ['serious', 'critical'].includes(x.impact),
      );
      ok(v.length === 0, `${tag} · axe : ${etat}`, v.map((x) => x.id).join(', '));
    };
    const shot = async (nom) => {
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/partager-${nom}-${width}${sfx}.png` });
    };
    const d = page.locator('dialog.shd-dialog[open]');

    // ───────────────────────── 1. Jamais publiée ─────────────────────────
    await page.goto(`${APP}/#/demos/${demo.id}/edit`);
    await page.locator('[data-share-open]').locator('visible=true').first().click();
    const acces = d.locator('#sh-panel-access');
    await acces.waitFor();
    ok(
      (await d.locator('#shd-mode').innerText()).trim() === 'Accès' &&
        plain(await d.locator('.shb-note').innerText()) ===
          'Votre démo n’est pas encore en ligne Choisissez qui pourra la voir, puis publiez-la. Le lien et l’adresse apparaîtront ici.',
      `${tag} · jamais publiée : « Accès », avec l’encart`,
    );
    ok(
      (await d.locator('#sh-pub, #sh-slug, .code').count()) === 0 &&
        !(await d.innerText()).includes('https://'),
      `${tag} · aucun lien ni paramètre d’URL`,
    );
    const cartes = (await acces.locator('.l11-opt b').allInnerTexts()).map(plain);
    ok(
      cartes.join(' | ') ===
        'Par domaine e‑mail | Sur invitation | Avec un mot de passe | Toute personne avec le lien',
      `${tag} · du plus réservé au plus ouvert`,
      cartes.join(' | '),
    );
    ok(
      (await acces.getByRole('radio', { name: 'Par domaine e‑mail' }).isChecked()) &&
        plain(await acces.locator('.l11-opt').first().innerText()).includes(
          'Seules les adresses @agence.example peuvent l’ouvrir',
        ),
      `${tag} · accès actuel coché, domaine nommé`,
    );
    if (width === 390)
      ok(
        !(await d.locator('.shd-nav').isVisible()) && !(await d.locator('.shd-back').isVisible()),
        `${tag} · ni liste des modes ni retour`,
      );
    else {
      const modes = await d
        .locator('.shd-nav__item')
        .evaluateAll((l) =>
          l.map((x) => [
            x.textContent.trim(),
            x.getAttribute('aria-disabled'),
            x.dataset.tip ?? null,
            x.getAttribute('aria-current'),
          ]),
        );
      ok(
        modes.length === 6 &&
          modes.every(([n, off, tip, cur]) =>
            n === 'Accès' ? !off && !tip && cur === 'page' : off === 'true' && tip === RAISON && !cur,
          ),
        `${tag} · les autres modes grisés, avec la raison`,
        JSON.stringify(modes),
      );
      await d.getByRole('button', { name: 'Lien', exact: true }).click({ force: true });
      ok(await acces.isVisible(), `${tag} · clic sur « Lien » : on reste sur « Accès »`);
    }
    const publier = d.locator('.shb-foot').getByText('Publier', { exact: true });
    const boite = await publier.boundingBox();
    const corps = await d.locator('.shd-body').boundingBox();
    ok(
      boite.y + boite.height <= corps.y + corps.height && (width > 600 || boite.width >= 350),
      `${tag} · « Publier » à l’écran sans défiler${width < 600 ? ', en pleine largeur' : ''}`,
      JSON.stringify([boite, corps]),
    );
    await axe('jamais publiée');
    await shot('avant');

    // Réglages repliés
    const plus = acces.getByRole('button', { name: 'Date d’expiration et autres réglages' });
    ok(
      (await plus.getAttribute('aria-expanded')) === 'false' &&
        (await acces.getByRole('switch').count()) === 0,
      `${tag} · expiration et autres réglages repliés`,
    );
    await plus.click();
    ok(await acces.getByText('Date d’expiration', { exact: true }).isVisible(), `${tag} · dépliés au clic`);
    await plus.click();

    // Mot de passe choisi mais pas enregistré : pas de publication avec l'accès précédent
    await acces.getByRole('radio', { name: 'Avec un mot de passe' }).check();
    ok(
      (await publier.getAttribute('aria-disabled')) === 'true' &&
        (await publier.getAttribute('data-tip')) === 'Enregistrez d’abord un mot de passe.',
      `${tag} · mot de passe pas encore enregistré : « Publier » inactif, avec la raison`,
    );
    await acces.locator('#acc-pw').fill('Phrase-fictive-42');
    await acces.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
    await jusqua(async () => (await publier.getAttribute('aria-disabled')) === null);
    ok(
      s.tables.demo_access[0].mode === 'password' && demo.status !== 'published',
      `${tag} · accès enregistré avant la mise en ligne`,
    );

    // ───────────────────────── 2. Publication ─────────────────────────
    await publier.click();
    const pub = page.locator('dialog.gdpr-dialog[open]');
    await pub.waitFor();
    ok(
      await pub.getByRole('radio', { name: 'Avec un mot de passe' }).isChecked(),
      `${tag} · « Publier » ouvre la fenêtre Publier, l’accès choisi est coché`,
    );
    await pub.getByRole('checkbox').check();
    await pub.getByRole('button', { name: 'Publier', exact: true }).click();
    const fait = d.locator('.shb-ok');
    await fait.waitFor({ timeout: 15000 });
    ok(
      plain(await fait.innerText()) === 'Démo publiée ! Partagez le lien ou intégrez-la sur votre site.',
      `${tag} · « Démo publiée ! » en tête`,
      plain(await fait.innerText()),
    );
    const copier = d.getByRole('button', { name: 'Copier le lien', exact: true });
    ok(
      await jusqua(() => copier.evaluate((el) => el === document.activeElement)),
      `${tag} · focus sur « Copier le lien »`,
    );
    await page.keyboard.press('Enter');
    await d.locator('.shl-ok', { hasText: 'Copié' }).waitFor();
    const copie = await page.evaluate(() => navigator.clipboard.readText());
    ok(copie.endsWith(`/#/d/${demo.id}`), `${tag} · lien copié en entier`, copie);
    ok(
      (await d.locator('.shd-nav__item[aria-disabled]').count()) === 0,
      `${tag} · tous les modes sont ouverts`,
    );
    await axe('publiée');
    await shot('apres');
    await d.getByRole('button', { name: 'Fermer' }).locator('visible=true').first().click();
    await d.waitFor({ state: 'detached' });
    await page.goto(`${APP}/#/demos/${demo.id}/edit?share=lien`);
    await copier.waitFor();
    ok((await fait.count()) === 0, `${tag} · ouverture suivante : plus de « Démo publiée ! »`);

    // Revue L4-05 : « Page de la démo » raccourcit l'adresse comme « Lien » ; Copier et Ouvrir gardent l'adresse entière
    {
      await page.goto(`${APP}/#/demos/${demo.id}/edit?share=page`);
      const pg = d.locator('#sh-panel-page');
      await pg.getByRole('switch', { name: 'Activer la page de la démo' }).check({ force: true });
      const champ = pg.getByRole('textbox', { name: 'Adresse de la page' });
      await champ.waitFor();
      const lu = await champ.inputValue();
      const href = await pg
        .getByRole('link', { name: 'Ouvrir la page de la démo dans un nouvel onglet' })
        .getAttribute('href');
      ok(lu.includes('…') && !/https?:/.test(lu), `${tag} · L4-05 : adresse raccourcie (${lu})`);
      await pg.getByRole('button', { name: 'Copier l’adresse de la page' }).click();
      await pg.locator('.fd-copy__ok', { hasText: 'Copi' }).waitFor();
      const copiee = await page.evaluate(() => navigator.clipboard.readText());
      ok(
        copiee === href && /^https?:.*\/#\/p\//.test(copiee),
        `${tag} · L4-05 : Copier donne l’adresse entière`,
        copiee,
      );
      await champ.selectText();
      await page.keyboard.press('ControlOrMeta+C');
      ok(
        (await page.evaluate(() => navigator.clipboard.readText())) === href,
        `${tag} · L4-05 : Ctrl + C dans le champ aussi`,
      );
      await shot('page');
      await page.goto(`${APP}/#/demos/${demo.id}/edit?share=lien`);
      await copier.waitFor();
    }

    // ───────────────────────── 3. Dépubliée ─────────────────────────
    demo.status = 'draft';
    await page.reload();
    await d.locator('.shd-banner').waitFor();
    ok(
      (await d.locator('.shb-note').count()) === 0 &&
        (await d.locator('.shd-nav__item[aria-disabled]').count()) === 0 &&
        (await d.locator('#sh-pub').isDisabled()),
      `${tag} · dépubliée : le bandeau d’avant, modes ouverts, lien grisé`,
    );
    await ctx.close();
  }
  ok(errors.length === 0, 'aucune erreur de page', errors.join(' | '));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
