/**
 * Spec bandeau-republier-recadrage §6 et §7. Défilement : avertissement sous le choix, « Voir la page entière » avec les flous
 * de l'étape à leur place, ligne non bloquante dans Publier. Vidéo à vérifier : encart en tête du panneau, « J'ai vérifié cette
 * vidéo » pour toute l'équipe, sans bouton pour un Lecteur. Données fictives.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/defilement-video-a-verifier.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour, heure } = require('./_dates.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const [W, H, PAGE, HAUT] = [1280, 720, 2400, 600];

const plat = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Nom ou texte de l'élément focalisé. */
const focus = (p) =>
  p.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return 'page';
    return (e.getAttribute('aria-label') ?? e.innerText ?? '').replace(/\s+/g, ' ').trim();
  });

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (prepare, step) => {
    const s = seed();
    prepare(s);
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    // Page entière à sa vraie taille : rayures, sans donnée
    await p.route(/s1-page\.webp/, (r) =>
      r.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${PAGE}"><defs><pattern id="r" width="32" height="8" patternUnits="userSpaceOnUse"><rect width="32" height="8" fill="#e2e8f0"/><rect width="16" height="8" fill="#334155"/></pattern></defs><rect width="100%" height="100%" fill="url(#r)"/></svg>`,
      }),
    );
    await p.goto(`${APP}/#/demos/${DEMO}/edit?step=${step}`);
    await p.locator('.sp-panel').first().waitFor();
    return { p, s };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${nom}${sfx}.png` });
  };
  const axe = async (p, zone, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .include(zone)
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(!r.violations.length, `${quoi} : axe à 0 (${r.violations.map((v) => v.id)})`);
  };

  // ===== Défilement =====
  {
    const { p } = await ouvre((s) => {
      const s1 = s.tables.steps.find((x) => x.id === 's1');
      Object.assign(s1, {
        image_width: W,
        image_height: H,
        blurs: [{ x: 0.25, y: 0.3, w: 0.5, h: 0.1, intensity: 12 }],
        options: {
          fullPage: {
            path: `${s1.workspace_id}/${DEMO}/s1-page.webp`,
            width: W,
            height: PAGE,
            top: HAUT,
            viewportHeight: H,
          },
        },
      });
    }, 's1');
    const avis = p.locator('.cap-page-warn');
    ok((await avis.count()) === 0, 'sans défilement : pas d’avertissement');
    const defil = p.getByRole('radio', { name: 'Défilement', exact: true });
    await defil.click();
    await avis.waitFor();
    ok(
      plat(await avis.innerText()) ===
        'Toute la page sera visible pendant le défilement, pas seulement l’écran capturé : vérifiez-la et masquez ce qui doit l’être. Voir et masquer la page entière',
      `avertissement (${plat(await avis.innerText())})`,
    );
    ok(
      (await defil.getAttribute('aria-describedby')) === (await avis.getAttribute('id')),
      '« Défil. » renvoie à l’avertissement',
    );
    await axe(p, '.cap-anim', 'panneau');
    await photo(p, 'defilement-avis');
    await avis.getByRole('button', { name: 'Voir et masquer la page entière' }).click();
    const f = p.getByRole('dialog', { name: 'Page entière' });
    await f.waitFor();
    await f.locator('img').evaluate((el) => el.decode().catch(() => null));
    // Rayures nettes partout, sauf sous le flou de l'étape, à sa place dans la page
    await f.locator('.canvas-masks').waitFor();
    const contraste = async (part) => {
      const r = await f.locator('.cap-page__img').boundingBox();
      const y = r.y + (part * r.height) / PAGE - 4;
      const png = await p.screenshot({
        clip: { x: r.x + r.width * 0.3, y, width: r.width * 0.4, height: 8 },
      });
      return p.evaluate(async (b64) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = 1;
        const x = c.getContext('2d');
        x.drawImage(bmp, 0, -4);
        const v = [...x.getImageData(0, 0, c.width, 1).data].filter((_, k) => k % 4 === 1);
        return Math.max(...v) - Math.min(...v);
      }, png.toString('base64'));
    };
    const milieu = HAUT + 0.35 * H;
    ok(
      await jusqua(async () => (await contraste(milieu)) < 60),
      `page entière : le flou de l’étape est à sa place (contraste ${await contraste(milieu)})`,
    );
    const autour = [await contraste(milieu - 0.1 * H), await contraste(milieu + 0.1 * H)];
    ok(Math.min(...autour) > 90, `page entière : nette autour (contraste ${autour.join(', ')})`);
    const zone = f.getByRole('region', { name: 'Page entière de l’étape 1' });
    await zone.focus();
    await p.keyboard.press('End');
    ok(
      await jusqua(() =>
        zone.evaluate((el) => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2),
      ),
      'page entière : défile au clavier',
    );
    await axe(p, '.fd-modal[open]', 'fenêtre « Page entière »');
    await photo(p, 'defilement-page');
    await f.getByRole('button', { name: 'Fermer' }).last().click();
    await f.waitFor({ state: 'hidden' });

    await p.getByRole('button', { name: 'Publier', exact: true }).first().click();
    const pub = p.locator('dialog.gdpr-dialog[open]');
    await pub.waitFor();
    const ligne = pub.locator('.gdpr-summary li', { hasText: 'défilement' });
    ok(
      plat(await ligne.innerText()) === '1 étape avec défilement : toute la page est visible · Voir',
      `Publier : ligne de vérification (${plat(await ligne.innerText())})`,
    );
    await ligne.getByRole('button', { name: 'Voir la page entière de l’étape 1' }).click();
    await f.waitFor();
    // Capture une fois les fenêtres ouvertes (les animations sans fin de la page ne comptent pas)
    await p.waitForFunction(() =>
      [...document.querySelectorAll('dialog[open]')].every((d) =>
        d
          .getAnimations({ subtree: true })
          .every((x) => x.playState !== 'running' || x.effect.getComputedTiming().endTime === Infinity),
      ),
    );
    await photo(p, 'defilement-publier');
    await f.getByRole('button', { name: 'Fermer' }).last().click();
    await f.waitFor({ state: 'hidden' });
    ok(
      await jusqua(async () => (await focus(p)) === 'Voir la page entière de l’étape 1'),
      `Publier : à la fermeture de « Page entière », le focus revient sur « Voir » (${await focus(p)})`,
    );
    await pub.getByLabel(/J’ai relu/).check();
    ok(
      (await pub.getByRole('button', { name: 'Publier', exact: true }).getAttribute('aria-disabled')) !==
        'true',
      'Publier : la ligne ne bloque pas',
    );
    await p.context().close();
  }

  // ===== Vidéo à vérifier =====
  const video =
    (meta = {}, role) =>
    (s) => {
      const s1 = s.tables.steps.find((x) => x.id === 's1');
      Object.assign(s1, {
        kind: 'video',
        image_path: null,
        video_path: `${s1.workspace_id}/${DEMO}/v.webm`,
        video_duration_ms: 4000,
        video: { cuts: [], pauses: [], captions: [], frames: {} },
        element_meta: meta,
      });
      if (role) s.tables.members[0].role = role;
    };
  const encart = (p) => p.locator('.vid-check');
  {
    const { p, s } = await ouvre(video(), 's1');
    await encart(p).waitFor();
    ok(
      plat(await encart(p).innerText()) ===
        'Vérifiez cette vidéo Vidéo envoyée avec une ancienne version de l’extension : si vous y aviez masqué une zone au bord de l’image, renvoyez-la avec l’extension à jour. J’ai vérifié cette vidéo',
      `vidéo : encart (${plat(await encart(p).innerText())})`,
    );
    await axe(p, '.vid-check', 'encart vidéo');
    await photo(p, 'video-a-verifier');
    // Au clavier : le bouton disparaît, le focus passe sur la ligne qui le remplace
    await encart(p).getByRole('button', { name: 'J’ai vérifié cette vidéo' }).focus();
    await p.keyboard.press('Enter');
    await p.locator('.vid-checked').waitFor();
    ok(
      await jusqua(async () => /^Vérifiée par /.test(await focus(p))),
      `vidéo vérifiée au clavier : focus sur « Vérifiée par… » (${await focus(p)})`,
    );
    const verifiee = () => s.tables.steps.find((x) => x.id === 's1').element_meta.verifiedAt;
    await jusqua(() => verifiee());
    const haut = await p.evaluate(() => {
      const l = document.querySelector('.vid-checked').getBoundingClientRect();
      const t = document
        .getElementById('ed-tool-title')
        ?.closest('header, .ed-tool__head')
        ?.getBoundingClientRect();
      return t ? Math.round(l.top - t.bottom) : -1;
    });
    ok(haut >= 12, `« Vérifiée par… » : espace sous l’en-tête du panneau (${haut} px)`);
    ok(
      (await encart(p).count()) === 0 &&
        plat(await p.locator('.vid-checked').innerText()) ===
          `Vérifiée par Alice le ${jour(verifiee())} à ${heure(verifiee())}`,
      `vidéo vérifiée : qui et quand (${plat(await p.locator('.vid-checked').innerText())})`,
    );
    await photo(p, 'video-verifiee');
    ok(
      await jusqua(() => !!s.tables.steps.find((x) => x.id === 's1').element_meta?.verifiedAt),
      'vérification enregistrée pour l’équipe',
    );
    await p.reload();
    await p.locator('.vid-checked').waitFor();
    ok((await encart(p).count()) === 0, 'à la réouverture : le signalement ne revient pas');
    await p.context().close();
  }
  {
    const { p } = await ouvre(video({}, 'viewer'), 's1');
    await encart(p).waitFor();
    ok(
      /demandez à une personne qui peut modifier la démo de la vérifier\.$/.test(
        plat(await encart(p).innerText()),
      ) && (await encart(p).getByRole('button').count()) === 0,
      'Lecteur : à qui demander, sans bouton',
    );
    await p.context().close();
  }
  for (const [meta, quoi, vu] of [
    [{ imported: true }, 'vidéo importée depuis un fichier : pas concernée', false],
    [{ capture: { ext: '0.4.21', masks: 2 } }, 'extension à jour : pas concernée', false],
    [{ capture: { ext: '0.4.20', masks: 2 } }, 'ancienne extension : à vérifier', true],
  ]) {
    const { p } = await ouvre(video(meta), 's1');
    await p.waitForTimeout(800);
    ok(((await encart(p).count()) === 1) === vu, quoi);
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
