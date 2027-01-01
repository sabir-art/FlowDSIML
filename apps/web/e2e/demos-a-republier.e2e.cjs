/**
 * Démos en ligne qui montrent encore des parties recadrées (spec bandeau-republier-recadrage §5) : bandeau et fenêtre
 * « Démos à republier » de la page Démos, « Republier », « Plus tard », sans le droit de publier, page Sandbox, 390 px.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/demos-a-republier.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour } = require('./_dates.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { demosPretes } = require('./_demos.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
/** Publication des démos fictives. */
const PUBLIEE = '2026-12-12T10:00:00Z';
const SHOTS = process.env.SHOTS_DIR;

const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const CADRE = { x: 0.5, y: 0, w: 0.5, h: 1 };

(async () => {
  const b = await chromium.launch();
  const errors = [];
  /** Deux démos et un Sandbox concernés, une démo publiée sans recadrage, une démo recadrée jamais publiée. */
  const ouvre = async (width, prepare) => {
    const s = seed();
    const t = s.tables;
    const base = t.demos[0];
    const publiee = (n, title, recadrees, kind = 'guided', extra = {}) => {
      const id = `0b5c1f0e-0000-4000-8000-0000000000a${n}`;
      const version = `0b5c1f0e-0000-4000-8000-0000000000b${n}`;
      t.demos.push({ ...base, id, title, kind, status: 'published', current_version_id: version, ...extra });
      t.demo_versions.push({
        id: version,
        demo_id: id,
        workspace_id: base.workspace_id,
        number: 1,
        published_at: PUBLIEE,
        manifest: {
          steps: Array.from({ length: 3 }, (_, i) => ({
            id: `e${i}`,
            title: `Écran ${i + 1}`,
            options: i < recadrees ? { crop: CADRE } : {},
          })),
        },
      });
      for (const st of t.steps.filter((x) => x.demo_id === base.id))
        t.steps.push({ ...st, id: st.id.replace(/.$/, `${n}`).replace(/^./, 'c'), demo_id: id });
    };
    publiee(1, 'Accueil des usagers', 2);
    publiee(2, 'Agenda partagé', 1);
    publiee(3, 'Démo sans recadrage', 0);
    publiee(4, 'Bac à sable métier', 1, 'sandbox');
    prepare?.(s);
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    await p.goto(`${APP}/#/`);
    await demosPretes(p);
    return { p, s };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/republier-${nom}${sfx}.png` });
  };
  const axe = async (p, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(
      !r.violations.length,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)})`,
    );
  };
  const bandeau = (p) => p.locator('.rep-band');
  const fenetre = (p) => p.getByRole('dialog', { name: 'Démos à republier' });

  // ===== 1 et 2 : bandeau, fenêtre, republier =====
  {
    const { p, s } = await ouvre(1440);
    await bandeau(p).waitFor();
    const texte = plat(await bandeau(p).innerText());
    ok(
      texte.includes('2 démos en ligne montrent encore des parties recadrées') &&
        texte.includes('peut voir ce que vous avez coupé. Republiez ces démos') &&
        (await bandeau(p).getAttribute('role')) === 'status',
      `bandeau : 2 démos, le risque et quoi faire (${texte})`,
    );
    await axe(p, 'page Démos, bandeau');
    await photo(p, 'bandeau');
    await p
      .locator('.list-toolbar')
      .getByRole('button', { name: /^Brouillons/ })
      .click();
    ok(
      plat(await bandeau(p).innerText()).startsWith('2 démos'),
      'filtre « Brouillons » : le compte ne change pas',
    );
    await bandeau(p).getByRole('button', { name: 'Voir les 2 démos' }).click();
    await fenetre(p).waitFor();
    const lignes = (await fenetre(p).locator('li').allInnerTexts()).map(plat);
    ok(
      lignes.length === 2 &&
        lignes.some(
          (l) => l === `Accueil des usagers 2 étapes recadrées · publiée le ${jour(PUBLIEE)} Republier`,
        ) &&
        lignes.includes(`Agenda partagé 1 étape recadrée · publiée le ${jour(PUBLIEE)} Republier`),
      `fenêtre : une ligne par démo (${lignes.join(' | ')})`,
    );
    ok(
      plat(await fenetre(p).innerText()).includes(
        'Republier met aussi en ligne les modifications de la démo qui ne sont pas encore publiées.',
      ),
      'fenêtre : la note sur les modifications non publiées',
    );
    ok(
      await p.evaluate(() => document.activeElement === document.querySelector('.rep-list button')),
      'fenêtre : focus sur le premier « Republier »',
    );
    await axe(p, 'fenêtre « Démos à republier »');
    await photo(p, 'fenetre');
    await fenetre(p).getByRole('button', { name: 'Republier Accueil des usagers' }).click();
    await p.waitForURL(/\/demos\/0b5c1f0e-0000-4000-8000-0000000000a1\/edit/);
    const publier = p.getByRole('dialog', { name: /^Publier/ });
    await publier.waitFor();
    ok(true, '« Republier » : l’éditeur s’ouvre avec la fenêtre Publier, rien n’est encore parti');
    ok(s.tables.demo_versions.length === 4, 'aucune version créée avant la confirmation');
    // Publication faite : la version en ligne n'a plus de recadrage (couvert par recadrage-publie.e2e.cjs)
    for (const st of s.tables.demo_versions[0].manifest.steps) st.options = {};
    await p.goto(`${APP}/#/`);
    await demosPretes(p);
    await bandeau(p).waitFor();
    ok(
      await jusqua(async () => {
        const x = plat(await bandeau(p).innerText());
        return x.startsWith('1 démo en ligne montre encore') && x.includes('Voir la démo');
      }),
      'au retour, republiée : « 1 démo en ligne montre… » et « Voir la démo »',
    );
    // ===== 3 : « Plus tard » =====
    await bandeau(p).getByRole('button', { name: 'Plus tard' }).click();
    ok((await bandeau(p).count()) === 0, '« Plus tard » masque le bandeau');
    await p.reload();
    await demosPretes(p);
    await bandeau(p).waitFor();
    ok(true, '« Plus tard » : le bandeau revient au rechargement');
    // ===== 5 : page Sandbox =====
    await p.goto(`${APP}/#/sandbox`);
    await jusqua(async () =>
      plat(
        await bandeau(p)
          .innerText()
          .catch(() => ''),
      ).includes('Sandbox'),
    );
    ok(
      plat(await bandeau(p).innerText()).startsWith('1 Sandbox en ligne montre encore'),
      'page Sandbox : seuls les Sandbox sont comptés',
    );
    // Tout republié : plus de bandeau
    for (const v of s.tables.demo_versions) for (const st of v.manifest.steps ?? []) st.options = {};
    await p.goto(`${APP}/#/`);
    await demosPretes(p);
    await p.waitForTimeout(500);
    ok((await bandeau(p).count()) === 0, 'plus rien à republier : pas de bandeau');
    await p.context().close();
  }

  // ===== Autres raisons (§5 et §7) : masquage, vidéos à vérifier, et leurs combinaisons =====
  {
    const ZONE = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }];
    const id = (l, n) => `0b5c1f0e-0000-4000-8000-0000000000${l}${n}`;
    const cas = async (nom, prepare, attendu) => {
      const { p } = await ouvre(1440, (s) => {
        const v = (n) => s.tables.demo_versions.find((x) => x.id === id('b', n)).manifest.steps;
        const video = (n) =>
          s.tables.steps.push({
            ...s.tables.steps[0],
            id: id('d', n),
            demo_id: id('a', n),
            kind: 'video',
            video_path: 'x/y/z.webm',
            element_meta: {},
          });
        for (const n of [1, 2]) for (const st of v(n)) st.options = {};
        const masque = (n, url) => Object.assign(v(n)[0], { blurs: ZONE, image: { url } });
        prepare({ s, v, video, masque });
      });
      await bandeau(p).waitFor();
      const lu = plat(await bandeau(p).innerText());
      ok(lu.includes(attendu.titre) && lu.includes(attendu.phrase), `${nom} : bandeau (${lu})`);
      await bandeau(p)
        .getByRole('button', { name: /^Voir (la|les \d) démos?$/ })
        .click();
      const f = p.getByRole('dialog', { name: attendu.fenetre });
      await f.waitFor();
      const lignes = (await f.locator('li').allInnerTexts()).map(plat);
      ok(lignes.join(' | ') === attendu.lignes, `${nom} : lignes (${lignes.join(' | ')})`);
      ok(
        /refaites-les après la republication/.test(await f.innerText()) === !attendu.sansExport,
        `${nom} : fichiers téléchargés ${attendu.sansExport ? 'sans objet' : 'à refaire'}`,
      );
      await axe(p, nom);
      await photo(p, nom.replace(/\W+/g, '-'));
      return { p, f };
    };
    const a = await cas(
      'masquage',
      ({ masque }) => {
        masque(1, 'assets/a.webp');
        masque(2, 'assets/b-m3.webp');
      },
      {
        titre: '1 démo en ligne utilise une ancienne version du masquage',
        phrase: 'Republiez cette démo pour appliquer le masquage actuel à ses images publiées.',
        fenetre: 'Démos à republier',
        lignes: `Accueil des usagers Masquage à mettre à jour · publiée le ${jour(PUBLIEE)} Republier`,
      },
    );
    await a.p.context().close();
    const b2 = await cas(
      'recadrage et masquage',
      ({ v, masque }) => {
        masque(1, 'assets/a.webp');
        v(1)[0].options = { crop: CADRE };
        masque(2, 'assets/b.webp');
      },
      {
        titre: '2 démos en ligne sont à republier',
        phrase: 'Republiez-les pour appliquer le recadrage et le masquage actuels à leurs images publiées.',
        fenetre: 'Démos à republier',
        lignes: `Accueil des usagers 1 étape recadrée · masquage à mettre à jour · publiée le ${jour(PUBLIEE)} Republier | Agenda partagé Masquage à mettre à jour · publiée le ${jour(PUBLIEE)} Republier`,
      },
    );
    await b2.p.context().close();
    const c = await cas('vidéos', ({ video }) => video(1), {
      titre: '1 démo a une vidéo à vérifier',
      phrase: 'Ouvrez cette démo pour vérifier sa vidéo.',
      fenetre: 'Vidéos à vérifier',
      lignes: 'Accueil des usagers 1 étape vidéo à vérifier Ouvrir',
      sansExport: true,
    });
    await c.f.getByRole('button', { name: 'Ouvrir Accueil des usagers' }).click();
    await c.p.waitForURL(new RegExp(`/demos/${id('a', 1)}/edit\\?step=${id('d', 1)}`));
    ok(true, 'vidéos : « Ouvrir » mène à l’étape vidéo');
    await c.p.context().close();
    const d = await cas(
      'republier et vérifier',
      ({ video, masque }) => {
        masque(1, 'assets/a.webp');
        video(2);
      },
      {
        titre: '2 démos en ligne sont à revoir',
        phrase: 'Republiez ou vérifiez-les pour que leurs images et vidéos publiées soient à jour.',
        fenetre: 'Démos à republier',
        lignes: `Accueil des usagers Masquage à mettre à jour · publiée le ${jour(PUBLIEE)} Republier | Agenda partagé 1 étape vidéo à vérifier Ouvrir`,
      },
    );
    ok(
      (await d.f.getByRole('heading', { name: 'Vidéos à vérifier' }).count()) === 1,
      'deux sections dans la fenêtre',
    );
    await d.p.context().close();

    // Contenu publié à mettre à jour : seul, avec une autre raison, avec une vidéo
    const inutile = (n) => (s_) =>
      (s_.tables.demo_versions.find((x) => x.id === id('b', n)).manifest.variables = [
        { key: 'inutile', label: 'Inutile', default: 'Valeur fictive' },
      ]);
    const e1 = await cas('données', ({ s: s_ }) => inutile(1)(s_), {
      titre: '1 démo en ligne a des données à mettre à jour',
      phrase: 'Republiez cette démo pour mettre à jour son contenu publié.',
      fenetre: 'Démos à republier',
      lignes: `Accueil des usagers Données à mettre à jour · publiée le ${jour(PUBLIEE)} Republier`,
    });
    await e1.p.context().close();
    const e2 = await cas(
      'données et recadrage',
      ({ s: s_, v }) => {
        inutile(1)(s_);
        for (const i of [0, 1]) v(1)[i].options = { crop: CADRE };
        inutile(2)(s_);
      },
      {
        titre: '2 démos en ligne sont à revoir',
        phrase: 'Republiez-les pour mettre à jour leurs images et leurs données publiées.',
        fenetre: 'Démos à republier',
        lignes: `Accueil des usagers 2 étapes recadrées · données à mettre à jour · publiée le ${jour(PUBLIEE)} Republier | Agenda partagé Données à mettre à jour · publiée le ${jour(PUBLIEE)} Republier`,
      },
    );
    await e2.p.context().close();
    const e3 = await cas(
      'données et vidéo',
      ({ s: s_, video }) => {
        inutile(1)(s_);
        video(2);
      },
      {
        titre: '2 démos en ligne sont à revoir',
        phrase: 'Republiez ou vérifiez-les pour que leurs images et vidéos publiées soient à jour.',
        fenetre: 'Démos à republier',
        lignes: `Accueil des usagers Données à mettre à jour · publiée le ${jour(PUBLIEE)} Republier | Agenda partagé 1 étape vidéo à vérifier Ouvrir`,
      },
    );
    await e3.p.context().close();
  }

  // ===== 4 : sans le droit de publier =====
  {
    const { p } = await ouvre(1440, (s) => {
      s.tables.members[0].role = 'viewer';
    });
    await bandeau(p).waitFor();
    ok(
      plat(await bandeau(p).innerText()).includes(
        'Demandez à une personne qui peut publier de republier ces démos.',
      ),
      'sans le droit de publier : la phrase dit à qui demander',
    );
    await bandeau(p).getByRole('button', { name: 'Voir les 2 démos' }).click();
    await fenetre(p).waitFor();
    ok(
      (await fenetre(p).locator('li').count()) === 2 &&
        !(await fenetre(p)
          .getByRole('button', { name: /^Republier/ })
          .count()) &&
        !(await fenetre(p).locator('.rep-note').count()),
      'sans le droit de publier : la liste, sans « Republier »',
    );
    ok(
      await p.evaluate(() => document.activeElement === document.querySelector('.rep-item b')),
      'sans le droit de publier : focus sur le premier titre',
    );
    await p.context().close();
  }

  // ===== 6 : 390 px =====
  {
    const { p } = await ouvre(390);
    await bandeau(p).waitFor();
    const [tx, acts] = [
      await p.locator('.rep-band__tx').boundingBox(),
      await p.locator('.rep-band__acts').boundingBox(),
    ];
    ok(acts.y >= tx.y + tx.height, '390 px : les boutons sont sous le texte');
    await photo(p, 'bandeau-390');
    await bandeau(p).getByRole('button', { name: 'Voir les 2 démos' }).click();
    await fenetre(p).waitFor();
    await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    const f = await fenetre(p).boundingBox();
    ok(
      Math.abs(f.y + f.height - 900) <= 1 && f.height < 520 && f.width === 390,
      `390 px : la fenêtre est une feuille basse, à la hauteur de son contenu (${JSON.stringify(f)})`,
    );
    const li = fenetre(p).locator('li').first();
    const [t2, b2] = [
      await li.locator('.rep-item__tx').boundingBox(),
      await li.getByRole('button').boundingBox(),
    ];
    ok(b2.y >= t2.y + t2.height && b2.x > 195, '390 px : « Republier » dessous, à droite');
    ok((await p.evaluate(() => document.documentElement.scrollWidth)) === 390, '390 px : rien ne déborde');
    await axe(p, '390 px, feuille basse');
    await photo(p, 'fenetre-390');
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
