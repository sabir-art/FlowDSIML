/**
 * Coupes d'une vidéo. Vidéo enregistrée : le passage coupé n'est plus dans le fichier publié ; une coupe se prolonge jusqu'à
 * l'image complète suivante, et l'éditeur le montre (frise, liste, aide). Sans coupe, le fichier publié reçoit quand même sa
 * durée et son index. Vidéo importée : la coupe est seulement sautée à la
 * lecture, l'aide et la fenêtre Publier le disent. Vidéo fictive de 10 s : verte, rouge de 4 à 6 s, puis bleue ; une image
 * complète toutes les 2 s. Faux Supabase. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/coupes-publiees.e2e.cjs
 */
require('./_delai.cjs');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const VIDEO = fs.readFileSync(path.join(__dirname, 'fixture-video-coupe.webm'));
// Même vidéo, images complètes à 0 et 6 s seulement : ordinateur saturé pendant l'enregistrement
const VIDEO_6S = fs.readFileSync(path.join(__dirname, 'fixture-video-coupe-6s.webm'));
const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  /** Une étape vidéo par entrée : { cuts, imported, ext, webcam, video, fichier }. */
  const ouvre = async (videos, width = 1440) => {
    const state = seed();
    const t = state.tables;
    const base = t.steps.find((s) => s.demo_id === DEMO);
    videos.forEach((x, i) => {
      const s = {
        ...base,
        id: `vid-${i + 1}`,
        position: 90 + i,
        kind: 'video',
        title: `Vidéo ${i + 1}`,
        image_path: null,
        element_meta: x.imported ? { imported: true } : { capture: { ext: '0.4.21' } },
        video_path: `ws-1/${DEMO}/v${i}.${x.ext ?? 'webm'}`,
        webcam_path: x.webcam ? `ws-1/${DEMO}/w${i}.webm` : null,
        video_duration_ms: 10000,
        video: { pauses: [], captions: [], frames: {}, cuts: x.cuts, ...x.video },
      };
      t.steps.push(s);
      for (const f of [s.video_path, s.webcam_path])
        if (f) state.storage[`videos/${f}`] = { data: x.fichier ?? VIDEO, type: 'video/webm' };
      for (const f of Object.values(s.video.frames))
        state.storage[`captures/${f}`] = {
          data: fs.readFileSync(path.join(__dirname, 'fixture.png')),
          type: 'image/png',
        };
    });
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, state);
    // Lecture d'une vidéo de l'espace : le fichier de l'étape
    await p.route(/\/storage\/v1\/object\/sign\/videos\/[^?]+\?token/, (r) => {
      const cle = decodeURIComponent(new URL(r.request().url()).pathname.split('/object/sign/')[1]);
      const f = state.storage[cle];
      if (r.request().method() !== 'GET' || !f) return r.fallback();
      return r.fulfill({
        contentType: f.type,
        headers: { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' },
        body: f.data,
      });
    });
    return { p, state, numero: (i) => t.steps.filter((s) => s.demo_id === DEMO).length - videos.length + i };
  };
  const etape = async (p, id) => {
    await p.goto(`${APP}/#/demos/${DEMO}/edit?step=${id}`);
    await p.reload();
    await p.waitForSelector('.vd-tl');
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/coupes-${nom}${sfx}.png` });
  };
  const axe = async (p, zone, quoi) => {
    const r = await new AxeBuilder({ page: p }).include(zone).analyze();
    ok(
      !r.violations.length,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0].target}`)})`,
    );
  };
  const publier = async (p) => {
    await p
      .locator('.ed-bar')
      .getByRole('button', { name: /^Publier/ })
      .first()
      .click();
    const d = p.locator('dialog.gdpr-dialog[open]');
    await d.waitFor();
    return d;
  };
  const publie = async (p, state) => {
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    const d = await publier(p);
    await d.getByLabel(/J’ai relu/).check();
    // Mise en ligne : dernière demande de la publication, une fois tous les fichiers déposés
    const enLigneOk = p.waitForResponse((r) => r.url().includes('/rpc/finalize_publication') && r.ok());
    await d.getByRole('button', { name: 'Publier', exact: true }).click();
    await enLigneOk;
    return {
      enLigne: JSON.parse(state.storage[`published/${DEMO}/latest.json`].data.toString()),
      base: state.tables.demo_versions.at(-1).manifest,
    };
  };
  /** Couleurs vues en décodant toute la vidéo, image par image, et la couleur montrée à certains moments. */
  const couleurs = (p, data) =>
    p.evaluate(async (b64) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const v = document.createElement('video');
      v.muted = true;
      v.src = URL.createObjectURL(new Blob([bin], { type: 'video/webm' }));
      await new Promise((a, r) => {
        v.onloadeddata = a;
        v.onerror = () => r(new Error('vidéo illisible'));
      });
      const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const lue = async () => {
        // Pixel transparent : le navigateur n'a pas encore dessiné l'image (« seeked » peut arriver avant) ; une image noire est opaque
        const pixel = () => {
          x.clearRect(0, 0, 8, 8);
          x.drawImage(v, 0, 0, 8, 8);
          return x.getImageData(4, 4, 1, 1).data;
        };
        for (let n = 0; n < 40 && !pixel()[3]; n++) await new Promise((a) => setTimeout(a, 50));
        const [r, g, bl] = pixel();
        return r > 150 ? 'rouge' : bl > 150 ? 'bleu' : g > 100 ? 'vert' : 'autre';
      };
      const vues = [];
      for (let t = 0; t < 9.9; t += 0.25) {
        v.currentTime = t;
        await new Promise((a) => (v.onseeked = a));
        const c = await lue();
        if (vues.at(-1) !== c) vues.push(c);
      }
      return vues.join(' puis ');
    }, Buffer.from(data).toString('base64'));

  /** Durée annoncée dès l'ouverture du fichier ; null : inconnue. */
  const dureeDe = (p, data) =>
    p.evaluate(async (b64) => {
      const v = document.createElement('video');
      v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
      await new Promise((a) => (v.onloadedmetadata = a));
      return Number.isFinite(v.duration) ? v.duration : null;
    }, data.toString('base64'));

  // ===== Vidéo enregistrée : la coupe de 4 à 5 s va jusqu'à l'image complète, à 6 s =====
  {
    const { p, state } = await ouvre([
      {
        cuts: [{ from: 4000, to: 5000 }],
        webcam: true,
        video: {
          pauses: [
            { id: 'p-avant', t: 1000, title: 'Pause gardée', body: '' },
            { id: 'p-dedans', t: 5500, title: 'Pause coupée', body: '' },
          ],
          frames: { 'p-avant': `ws-1/${DEMO}/f1.webp`, 'p-dedans': `ws-1/${DEMO}/f2.webp` },
          captions: [
            { from: 0, to: 2000, text: 'Sous-titre gardé' },
            { from: 4200, to: 4800, text: 'Sous-titre coupé' },
          ],
        },
      },
      { cuts: [{ from: 2500, to: 4000 }] },
      { cuts: [{ from: 8500, to: 9000 }] },
    ]);
    await etape(p, 'vid-1');
    const suite = p.locator('.vd-cuttail');
    await suite.waitFor();
    const dit = 'Coupé aussi : la vidéo reprend à 00:06';
    ok(
      plat(await suite.getAttribute('aria-label')) === dit && plat(await suite.getAttribute('title')) === dit,
      `frise : la prolongation, nommée « ${plat(await suite.getAttribute('aria-label'))} »`,
    );
    const place = await p.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      const [l, c, s] = [r('.vd-lanes'), r('.vd-cutcol'), r('.vd-cuttail')];
      const a = (x) => Math.round(((x - l.left) / l.width) * 100);
      return [a(c.left), a(c.right), a(s.left), a(s.right)].join(' ');
    });
    ok(place === '40 50 50 60', `frise : la coupe demandée, puis sa prolongation (${place} % de la durée)`);
    const ligne = p.locator('.vd-plist li').filter({ hasText: 'Supprimer la coupe' });
    ok(
      plat(await ligne.innerText()).startsWith('00:04 – 00:05 · la vidéo reprend à 00:06'),
      `liste : où la vidéo reprend (${plat(await ligne.innerText())})`,
    );
    ok(
      plat(await p.locator('.vd-cutnote').innerText()) ===
        'La vidéo reprend sur une image complète : une coupe peut se prolonger de quelques secondes.',
      `aide grise, une fois (${plat(await p.locator('.vd-cutnote').innerText())})`,
    );
    ok(
      await p.evaluate(() => {
        const n = document.querySelector('.vd-cutnote');
        return (
          !!document.querySelector(`ul[aria-describedby="${n.id}"]`) &&
          getComputedStyle(n).fontSize === '12px' &&
          n.querySelector('svg').getBoundingClientRect().width === 14
        );
      }),
      'aide liée à la liste, 12 px, icône de 14 px',
    );
    ok(
      plat(await p.locator('.vd-bar').innerText()).includes('après coupe 00:08'),
      'durée après coupe : prolongation comprise',
    );
    // Clic au milieu de la prolongation : sur la ligne Pauses il place la tête de lecture, sur la ligne Webcam il ouvre ses réglages
    const milieu = async (ligne) => {
      await p.locator(ligne).scrollIntoViewIfNeeded();
      const [h, l] = [await suite.boundingBox(), await p.locator(ligne).boundingBox()];
      await p.mouse.click(h.x + h.width / 2, l.y + l.height / 2);
    };
    const tete = () =>
      p.evaluate(() => {
        const [l, x] = ['.vd-lanes', '.vd-head'].map((q) =>
          document.querySelector(q).getBoundingClientRect(),
        );
        return Math.round(((x.left + x.width / 2 - l.left) / l.width) * 100);
      });
    const depart = await tete();
    await milieu('.vd-track');
    await jusqua(async () => (await tete()) !== depart).catch(() => {});
    ok(Math.abs((await tete()) - 55) <= 1, `clic sur la prolongation : tête de lecture à ${await tete()} %`);
    await p.evaluate(() => document.activeElement?.blur());
    await milieu('.vd-camlane');
    const regle = () => p.evaluate(() => !!document.activeElement?.closest('.ed-tool'));
    await jusqua(regle).catch(() => {});
    ok(await regle(), 'clic sur la barre Webcam sous la prolongation : ses réglages');
    await p.locator('.vd-cutnote').scrollIntoViewIfNeeded();
    await axe(p, '.ed-tool', 'panneau');
    // Lignes Pauses et Sous-titres comprises : des groupes (dette du 26/12 réglée)
    await axe(p, '.vd-tl', 'frise entière');
    await photo(p, 'enregistree');

    await etape(p, 'vid-2');
    await p.waitForTimeout(500);
    ok(
      (await p.locator('.vd-cuttail, .vd-cutnote').count()) === 0 &&
        plat(await p.locator('.vd-plist li').innerText()).startsWith('00:02 – 00:04 Supprimer'),
      'coupe qui finit déjà sur une image complète : ni prolongation, ni aide',
    );
    await etape(p, 'vid-3');
    await suite.waitFor();
    ok(
      plat(await p.locator('.vd-plist li').innerText()).includes('la vidéo s’arrête à 00:08') &&
        plat(await suite.getAttribute('aria-label')) === 'Coupé aussi : la vidéo s’arrête à 00:08',
      'plus d’image complète après la coupe : la vidéo s’arrête là, et c’est dit',
    );

    // Publication
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    const d = await publier(p);
    ok(
      !/passages coupés/.test(await d.innerText()),
      'fenêtre Publier : pas de ligne pour une vidéo enregistrée',
    );
    await p.keyboard.press('Escape');
    const { enLigne, base } = await publie(p, state);
    const v = (m, id) => m.steps.find((s) => s.id === id).video;
    const v1 = v(enLigne, 'vid-1');
    ok(
      /-c1-[0-9a-f]{12}\.webm$/.test(v1.url) &&
        v1.url === v(base, 'vid-1').url &&
        v1.webcam.url === v(base, 'vid-1').webcam.url,
      `publiée sous son nom à jour, en ligne et dans la version gardée (${v1.url})`,
    );
    ok(
      JSON.stringify(v1.cuts) === '[{"from":4000,"to":6000}]',
      `coupe publiée avec sa fin réelle (${JSON.stringify(v1.cuts)})`,
    );
    const publies = Object.keys(state.storage).filter((k) => k.startsWith(`published/${DEMO}/`));
    ok(
      publies.filter((k) => /\.webm$/.test(k)).every((k) => /-c1-[0-9a-f]{12}\.webm$/.test(k)),
      'aucune vidéo publiée avec ses passages coupés',
    );
    for (const [quoi, url] of [
      ['vidéo', v1.url],
      ['webcam', v1.webcam.url],
    ]) {
      const f = state.storage[`published/${DEMO}/${url}`];
      const vu = await couleurs(p, f.data);
      ok(vu === 'vert puis bleu', `${quoi} publiée, lue en entier : le passage rouge n’y est plus (${vu})`);
      ok(
        !f.data.includes('REPERE-FICTIF') && VIDEO.includes('REPERE-FICTIF'),
        `${quoi} publiée : sans description du fichier`,
      );
      const duree = await dureeDe(p, f.data);
      ok(
        f.data.length < VIDEO.length * 0.9 && Math.abs(duree - 10) < 0.2,
        `${quoi} publiée : plus légère (${VIDEO.length} → ${f.data.length} octets), durée connue dès l’ouverture (${duree} s)`,
      );
    }
    ok(
      (await couleurs(p, VIDEO)) === 'vert puis rouge puis bleu',
      'le contrôle voit le passage rouge dans l’original',
    );
    ok(
      !JSON.stringify(enLigne).includes('Sous-titre coupé') &&
        !JSON.stringify(enLigne).includes('Pause coupée') &&
        JSON.stringify(enLigne).includes('Sous-titre gardé') &&
        JSON.stringify(enLigne).includes('Pause gardée'),
      'sous-titres et pauses de la coupe : absents',
    );
    ok(
      Object.keys(v1.frames).join() === 'p-avant' && publies.filter((k) => /-f-/.test(k)).length === 1,
      'image de la pause coupée : pas publiée',
    );
    await p.context().close();
  }

  // ===== Démo en ligne publiée avant : à mettre à jour, puis à jour une fois republiée =====
  {
    const { p, state } = await ouvre([{ cuts: [{ from: 4000, to: 5000 }] }]);
    const demo = state.tables.demos.find((x) => x.id === DEMO);
    state.tables.demo_versions.push({
      id: 'v-ancienne',
      demo_id: DEMO,
      workspace_id: demo.workspace_id,
      number: 1,
      published_at: '2026-12-12T10:00:00Z',
      manifest: {
        steps: [{ id: 'vid-1', video: { url: 'assets/v.webm', cuts: [{ from: 4000, to: 5000 }] } }],
      },
    });
    Object.assign(demo, { status: 'published', current_version_id: 'v-ancienne' });
    // Son fichier, avec le passage coupé, sous le nom d'avant
    const avant = `published/${DEMO}/assets/vid-1-v.webm`;
    state.storage[avant] = { data: VIDEO, type: 'video/webm' };
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    const bandeau = p.locator('.publish-crop');
    await bandeau.waitFor();
    ok(
      plat(await bandeau.innerText()).startsWith('Données publiées à mettre à jour'),
      'publiée avant, avec une coupe : « Données publiées à mettre à jour »',
    );
    await publie(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    await p.waitForTimeout(800);
    ok((await bandeau.count()) === 0, 'republiée : plus de bandeau');
    const vu = await couleurs(p, state.storage[avant].data);
    ok(
      vu === 'vert puis bleu' && state.storage[avant].data.length === VIDEO.length,
      `fichier déjà en ligne sous son nom d’avant : remplacé, à la même taille (${vu})`,
    );
    // Publiée avec la règle de coupe précédente (nom sans « r3: ») : republier, sans rien changer, refait son fichier
    const url = state.tables.demo_versions.at(-1).manifest.steps.find((s) => s.id === 'vid-1').video.url;
    const nom = (liste) =>
      `published/${DEMO}/assets/vid-1-v-c1-${require('crypto').createHash('sha256').update(liste).digest('hex').slice(0, 12)}.webm`;
    const [precedente, actuelle] = [nom('4000-6000'), nom('r3:4000-6000')];
    ok(`published/${DEMO}/${url}` === actuelle, `nom du fichier : coupes et règle de coupe (${url})`);
    delete state.storage[actuelle];
    state.storage[precedente] = { data: VIDEO, type: 'video/webm' };
    await publie(p, state);
    const refaits = [];
    for (const n of [actuelle, precedente])
      refaits.push(state.storage[n] ? await couleurs(p, state.storage[n].data) : 'absent');
    ok(
      refaits.every((x) => x === 'vert puis bleu'),
      `republiée sans changement : fichier refait, l’ancien remplacé (${refaits.join(' | ')})`,
    );
    await p.context().close();
  }

  // ===== Vidéo enregistrée sans coupe : tout son contenu, avec sa durée et son index =====
  {
    const { p, state } = await ouvre([{ cuts: [], webcam: true }]);
    const lues = [];
    p.on('request', (r) => {
      if (/\/storage\/v1\/object\/(authenticated\/)?videos\//.test(r.url())) lues.push(r.url());
    });
    const { enLigne, base } = await publie(p, state);
    const v = enLigne.steps.find((s) => s.id === 'vid-1').video;
    ok(
      /-v-c1\.webm$/.test(v.url) &&
        /-c1\.webm$/.test(v.webcam.url) &&
        JSON.stringify(base.steps.find((s) => s.id === 'vid-1').video.url) === JSON.stringify(v.url),
      `sans coupe : son nom à jour, en ligne et dans la version gardée (${v.url})`,
    );
    for (const [quoi, url] of [
      ['vidéo', v.url],
      ['webcam', v.webcam.url],
    ]) {
      const f = state.storage[`published/${DEMO}/${url}`].data;
      const [vu, duree] = [await couleurs(p, f), await dureeDe(p, f)];
      ok(
        vu === 'vert puis rouge puis bleu' && Math.abs(duree - 10) < 0.2,
        `sans coupe, ${quoi} : tout le contenu, durée connue dès l’ouverture (${vu} ; ${duree} s)`,
      );
      // Élément Cues (0x1c53bb6b, taille sur 8 octets) : l'index écrit à la publication, avant les images
      const index = Buffer.from([0x1c, 0x53, 0xbb, 0x6b, 0x01]);
      const place = f.indexOf(index);
      ok(
        place > 0 && place < 2000 && !VIDEO.includes(index),
        `sans coupe, ${quoi} : l’index est en tête du fichier (octet ${place})`,
      );
    }
    const premiere = lues.length;
    await publie(p, state);
    ok(
      premiere > 0 && lues.length === premiere,
      `republiée sans changement : la vidéo n’est pas relue (${premiere} puis ${lues.length} lectures)`,
    );
    await p.context().close();
  }

  // ===== Images complètes espacées de 6 s : la vraie prolongation, à l'écran comme dans le fichier =====
  {
    const { p, state } = await ouvre([{ cuts: [{ from: 1000, to: 2000 }], fichier: VIDEO_6S }]);
    await etape(p, 'vid-1');
    const suite = p.locator('.vd-cuttail');
    await suite.waitFor();
    const dit = plat(await suite.getAttribute('aria-label'));
    const place = await p.evaluate(() => {
      const [l, x] = ['.vd-lanes', '.vd-cuttail'].map((q) =>
        document.querySelector(q).getBoundingClientRect(),
      );
      return [x.left, x.right].map((v) => Math.round(((v - l.left) / l.width) * 100)).join(' ');
    });
    ok(
      dit === 'Coupé aussi : la vidéo reprend à 00:06' && place === '20 60',
      `images complètes à 0 et 6 s : hachures de 2 à 6 s (${dit} ; ${place} % de la durée)`,
    );
    ok(
      plat(await p.locator('.vd-bar').innerText()).includes('après coupe 00:05'),
      'images complètes à 0 et 6 s : durée après coupe juste',
    );
    const { enLigne } = await publie(p, state);
    const v = enLigne.steps.find((s) => s.id === 'vid-1').video;
    const vu = await couleurs(p, state.storage[`published/${DEMO}/${v.url}`].data);
    ok(
      JSON.stringify(v.cuts) === '[{"from":1000,"to":6000}]' && vu === 'vert puis bleu',
      `images complètes à 0 et 6 s : tout le passage montré en hachures est parti du fichier (${JSON.stringify(v.cuts)} ; ${vu})`,
    );
    ok(
      (await couleurs(p, VIDEO_6S)) === 'vert puis rouge puis bleu',
      'images complètes à 0 et 6 s : le contrôle voit le passage rouge dans l’original',
    );
    await p.context().close();
  }

  // ===== Vidéos importées : l'aide, et la ligne de la fenêtre Publier =====
  {
    const cuts = [{ from: 4000, to: 5000 }];
    const { p, state, numero } = await ouvre([
      { cuts, imported: true, ext: 'mp4' },
      { cuts: [], imported: true, ext: 'mp4' },
    ]);
    await etape(p, 'vid-1');
    const aide = p.locator('.vd-cutnote');
    await aide.waitFor();
    ok(
      plat(await aide.innerText()) ===
        'Vidéo importée : une coupe saute le passage à la lecture, sans le retirer du fichier. Si ce passage montre une donnée à cacher, importez une vidéo déjà coupée.',
      `importée : l’aide (${plat(await aide.innerText())})`,
    );
    ok(
      (await p.locator('.vd-cuttail').count()) === 0 &&
        plat(await p.locator('.vd-plist li').innerText()).startsWith('00:04 – 00:05 Supprimer'),
      'importée : la coupe n’est pas prolongée',
    );
    await aide.scrollIntoViewIfNeeded();
    await axe(p, '.ed-tool', 'panneau, vidéo importée');
    await photo(p, 'importee');
    await etape(p, 'vid-2');
    ok((await aide.count()) === 0, 'importée sans coupe : pas d’aide');

    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.waitForSelector('.canvas-frame img');
    const d = await publier(p);
    const ligne = d.locator('.gdpr-summary li').filter({ hasText: 'avec des coupes' });
    await ligne.waitFor();
    ok(
      plat(await ligne.innerText()) ===
        '1 vidéo importée avec des coupes : les passages coupés restent dans le fichier · Voir',
      `fenêtre Publier : la ligne (${plat(await ligne.innerText())})`,
    );
    await axe(p, 'dialog[open]', 'fenêtre Publier');
    await photo(p, 'publier');
    await ligne.getByRole('button', { name: `Voir les coupes de l’étape ${numero(1)}` }).click();
    ok(
      await jusqua(() =>
        p.evaluate(() => {
          const el = document.activeElement;
          const r = el?.getBoundingClientRect();
          return el?.hasAttribute('data-cuts') && r.top >= 0 && r.bottom <= innerHeight;
        }),
      ),
      '« Voir » : l’étape s’ouvre, à la rubrique « Coupe »',
    );
    const { enLigne } = await publie(p, state);
    ok(
      /-c1-[0-9a-f]{12}\.mp4$/.test(enLigne.steps.find((s) => s.id === 'vid-1').video.url) &&
        /-v-c1\.mp4$/.test(enLigne.steps.find((s) => s.id === 'vid-2').video.url),
      'la ligne n’empêche pas de publier ; les fichiers importés sont publiés sous leur nom à jour',
    );
    await p.context().close();
  }
  {
    const x = { cuts: [{ from: 1000, to: 2500 }], imported: true, ext: 'mp4' };
    const { p, numero } = await ouvre([x, x]);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForSelector('.canvas-frame img');
    const d = await publier(p);
    const ligne = d.locator('.gdpr-summary li').filter({ hasText: 'avec des coupes' });
    await ligne.waitFor();
    ok(
      plat(await ligne.innerText()) ===
        `2 vidéos importées avec des coupes : les passages coupés restent dans le fichier · Étape ${numero(1)} · Étape ${numero(2)}`,
      `deux vidéos : un lien par étape (${plat(await ligne.innerText())})`,
    );
    await p.context().close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
