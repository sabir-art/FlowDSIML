/**
 * Test e2e L25-11 / L25-12 : export vidéo MP4 (options, durée calculée, en cours, prêt, .vtt),
 * navigateur sans WebCodecs, limite de 10 minutes. Données fictives.
 * Usage : SHOTS_DIR=… [THEME=dark] node e2e/export-mp4.e2e.cjs
 */
const { chromium } = require('playwright');
const fs = require('fs');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport, openExportFromShare } = require('./export-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { pick, optionsOf } = require('./_select.cjs');
const { AxeBuilder } = require('@axe-core/playwright');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

/**
 * Script injecté (diagnostic seul) : note le résultat de chaque décodage du son (canaux, échantillons ou erreur),
 * la réponse de AudioEncoder.isConfigSupported et le nombre de morceaux sortis de l'encodeur. Les fonctions
 * d'origine sont appelées telles quelles, avec les mêmes arguments et le même résultat.
 */
function diagnoseAudio() {
  const log = (window.__mp4Audio = { decode: [], support: [], chunks: 0, encoderErrors: [] });
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (...args) {
    return decode.apply(this, args).then(
      (a) => (log.decode.push({ ok: true, channels: a.numberOfChannels, length: a.length }), a),
      (e) => (log.decode.push({ ok: false, error: String(e && e.message) }), Promise.reject(e)),
    );
  };
  if (typeof AudioEncoder === 'function') {
    const support = AudioEncoder.isConfigSupported.bind(AudioEncoder);
    AudioEncoder.isConfigSupported = (c) =>
      support(c).then((r) => (log.support.push({ codec: c.codec, supported: r.supported }), r));
    const Real = AudioEncoder;
    window.AudioEncoder = class extends Real {
      constructor(init) {
        super({
          output: (...a) => {
            log.chunks++;
            return init.output(...a);
          },
          error: (e) => {
            log.encoderErrors.push(String(e && e.message));
            return init.error(e);
          },
        });
      }
    };
  }
}

/**
 * Script injecté : le son des vidéos dont l'adresse contient un nom de `window.__failAudio` ne se décode pas
 * (à chaque essai). Le fichier lu par fetch garde son adresse ; la vidéo elle-même se charge normalement.
 */
function failAudio() {
  window.__failAudio = [];
  const from = new WeakMap();
  const read = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = function () {
    const url = this.url;
    return read.call(this).then((buf) => (from.set(buf, url), buf));
  };
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (buf, ...rest) {
    const url = from.get(buf) || '';
    if (window.__failAudio.some((n) => url.includes(`/${n}.webm`)))
      return Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError'));
    return decode.call(this, buf, ...rest);
  };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const shot = async (p, name) => {
    await p.waitForTimeout(300);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}${sfx}.png` });
  };
  async function open(opts = {}, init) {
    const ctx = await themedContext(b, {
      viewport: { width: 1440, height: 900 },
      locale: 'fr-FR',
      acceptDownloads: true,
    });
    const p = await ctx.newPage();
    if (init) await p.addInitScript(init);
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    seedExport(s, opts);
    await install(p, s);
    await p.goto(`${APP}/#/`);
    await p.waitForTimeout(900);
    // Retours 24/11 (2e série) : l'export s'ouvre par Partager › Exporter
    await openExportFromShare(p);
    await p.waitForFunction(() =>
      /\d+ pages/.test(document.querySelector('.x15-foot .fd-help')?.textContent || ''),
    );
    return p;
  }
  // Espaces insécables (milliers, unités) ramenées à des espaces simples pour les comparaisons
  const sp = (x) => (x || '').replace(/[\u00a0\u202f]/g, ' ');
  const help = async (p) => sp(await p.locator('.x15-foot .fd-help').textContent());

  // ===== L25-11 : options =====
  {
    const p = await open();
    await p
      .locator('dialog.x15-dialog')
      .getByRole('radio', { name: /Vidéo MP4/ })
      .click();
    ok(
      await p
        .locator('dialog.x15-dialog')
        .getByRole('radio', { name: /Vidéo MP4/ })
        .isChecked(),
      'carte MP4 active',
    );
    const formats = await optionsOf(
      p
        .locator('dialog.x15-dialog')
        .getByLabel('Format de l’image')
        .or(p.locator('dialog.x15-dialog').getByLabel("Format de l'image")),
    ).then((a) => a.map(sp));
    // VIDEO-ZOOM-01 §4 (choix A de l'UX) : taille d'origine aux proportions des captures ; Carré et Vertical imposés
    ok(
      formats.join(' | ') ===
        'Taille d’origine · 1080p (recommandé) | Taille d’origine · 720p | Carré · 1:1 (1 080 × 1 080) | Vertical · 9:16 (1 080 × 1 920)',
      `formats proposés (${formats.join(' | ')})`,
    );
    const vhelp = async () => sp(await p.locator('[id$="-vfmt-h"]').textContent());
    ok(
      (await vhelp()) === 'Vidéo de 1 100 × 750, aux proportions de vos captures.',
      `aide : taille réelle aux proportions des captures (${await vhelp()})`,
    );
    ok(
      (await p.locator('[id$="-vfmt-h"]').textContent()).includes('1\u00a0100 × 750'),
      'aide : milliers séparés par une espace insécable (U+00A0)',
    );
    await pick(p.locator('dialog.x15-dialog').getByLabel("Format de l'image"), '1080x1080');
    ok(
      (await vhelp()) === 'Vidéo de 1 080 × 1 080. Des bandes complètent l’image.',
      `aide : Carré, bandes annoncées (${await vhelp()})`,
    );
    await pick(p.locator('dialog.x15-dialog').getByLabel("Format de l'image"), '1080x1920');
    ok(
      (await vhelp()) === 'Vidéo de 1 080 × 1 920. Des bandes complètent l’image.',
      `aide : Vertical, bandes annoncées (${await vhelp()})`,
    );
    await pick(p.locator('dialog.x15-dialog').getByLabel("Format de l'image"), 'orig1080');
    ok(
      /^20,5 secondes \(écran de titre compris\) · son des étapes vidéo seulement\.$/.test(await help(p)),
      `durée calculée : 7 × 2,5 + 3 (${await help(p)})`,
    );
    await p.getByRole('switch', { name: 'Écran de titre' }).click();
    ok(/^17,5 secondes · son/.test(await help(p)), 'sans écran de titre : 17,5 s');
    await p.getByRole('switch', { name: 'Écran de titre' }).click();
    ok(
      (await p
        .getByRole('radio', { name: 'Fichier .vtt à part (recommandé)' })
        .getAttribute('aria-checked')) === 'true',
      'sous-titres : fichier .vtt par défaut',
    );
    ok(
      /n'est pas accessible|n’est pas accessible/.test(await p.locator('.x15-dialog').textContent()),
      'aide : accessibilité des sous-titres',
    );
    await pick(p.locator('dialog.x15-dialog').getByLabel('Étapes', { exact: true }), 'range');
    await pick(p.locator('dialog.x15-dialog').getByLabel(/^À l.étape/), '2');
    await pick(p.locator('dialog.x15-dialog').getByLabel("Format de l'image"), 'orig720');
    await shot(p, 'l25-11-mp4');

    // ===== L25-12 : en cours puis prêt =====
    const downloads = [];
    p.on('download', (d) => downloads.push(d));
    await p.locator('dialog.x15-dialog').getByRole('button', { name: 'Exporter en MP4' }).click();
    await p.waitForSelector('.exp-progress [role="progressbar"]');
    const steps = await p.locator('.exp-steps li').allTextContents();
    ok(
      steps.length === 4 &&
        steps[1].startsWith('Rendu des images (étape') &&
        steps[3] === 'Sous-titres (.vtt)',
      `étapes de l'export (${steps.join(' | ')})`,
    );
    ok(
      (await p.locator('dialog.x15-dialog').getByRole('button', { name: "Annuler l'export" }).count()) +
        (await p.locator('dialog.x15-dialog').getByRole('button', { name: 'Annuler l’export' }).count()) ===
        1,
      '« Annuler l’export »',
    );
    ok(
      (await p.getByText(/^La vidéo se crée dans votre navigateur/).count()) === 1,
      '« La vidéo se crée dans votre navigateur »',
    );
    await shot(p, 'l25-12-mp4-en-cours');
    await p.waitForSelector('text=Vidéo prête', { timeout: 120000 });
    await p.waitForTimeout(500);
    const files = (await p.locator('.exp-file').allTextContents()).map(sp);
    ok(files.length === 2, 'deux fichiers : .mp4 et .fr.vtt');
    ok(
      /creer-une-fiche-usager\.mp4/.test(files[0]) &&
        /10,5\ss · 1 056 × 720 · [\d,]+\s(Ko|Mo)/.test(files[0]),
      `vidéo : durée, taille, poids réel (${files[0]})`,
    );
    ok(
      /creer-une-fiche-usager\.fr\.vtt/.test(files[1]) && /3 répliques/.test(files[1]),
      `sous-titres : nombre de répliques (${files[1]})`,
    );
    ok(
      /Joignez toujours le fichier \.vtt/.test(await p.locator('.x15-dialog').textContent()),
      'aide : joindre le .vtt',
    );
    await shot(p, 'l25-12-mp4-termine');
    const mp4 = downloads.find((d) => d.suggestedFilename().endsWith('.mp4'));
    const vtt = downloads.find((d) => d.suggestedFilename().endsWith('.vtt'));
    const bytes = mp4 ? fs.readFileSync(await mp4.path()) : Buffer.alloc(0);
    if (process.env.KEEP_MP4 && mp4) fs.copyFileSync(await mp4.path(), process.env.KEEP_MP4);
    ok(
      bytes.toString('latin1', 4, 8) === 'ftyp' && bytes.includes(Buffer.from('avc1')),
      'MP4 valide (ftyp, H.264)',
    );
    const text = vtt ? fs.readFileSync(await vtt.path(), 'utf8') : '';
    ok(
      text.startsWith('WEBVTT') && text.includes('00:00:03.000 --> 00:00:05.500'),
      'fichier .vtt (répliques après l’écran de titre)',
    );
    await p.context().close();
  }

  // ===== Étape vidéo : son et coupes gardés =====
  {
    // Nuit du 09/12 : une fois, MP4 sans piste son et sans erreur. Journal du chemin pris (sans rien changer au
    // comportement) : décodage du son, codec audio accepté, morceaux sortis de l'encodeur.
    const p = await open({ steps: 1, video: { cuts: [{ from: 2000, to: 10000 }] } }, diagnoseAudio);
    await p
      .locator('dialog.x15-dialog')
      .getByRole('radio', { name: /Vidéo MP4/ })
      .click();
    await p.getByRole('switch', { name: 'Écran de titre' }).click();
    // 1 étape × 2,5 s + vidéo gardée (12,008 − 8 s)
    ok(/^6,5 secondes/.test(await help(p)), `durée : étape vidéo coupée (${await help(p)})`);
    await pick(p.locator('dialog.x15-dialog').getByLabel("Format de l'image"), 'orig720');
    // Deux téléchargements (.mp4 puis .fr.vtt) : le navigateur peut signaler le .vtt, plus léger, en premier
    const [d] = await Promise.all([
      p.waitForEvent('download', {
        predicate: (x) => x.suggestedFilename().endsWith('.mp4'),
        timeout: 120000,
      }),
      p.locator('dialog.x15-dialog').getByRole('button', { name: 'Exporter en MP4' }).click(),
    ]);
    await p.waitForSelector('text=Vidéo prête', { timeout: 120000 });
    const out = process.env.KEEP_MP4_VIDEO || require('path').join(require('os').tmpdir(), 'fd-video.mp4');
    fs.copyFileSync(await d.path(), out);
    const buf = fs.readFileSync(out);
    const sound =
      buf.includes(Buffer.from('soun')) &&
      (buf.includes(Buffer.from('Opus')) || buf.includes(Buffer.from('mp4a')));
    ok(sound, 'piste son (AAC, ou Opus si le navigateur n’a pas AAC)');
    if (!sound || process.env.MP4_DIAG)
      console.log(
        `# piste son ${sound ? 'présente' : 'absente'}, chemin pris : ${JSON.stringify(await p.evaluate(() => window.__mp4Audio))}`,
      );
    if (!process.env.KEEP_MP4_VIDEO) fs.unlinkSync(out);
    await p.context().close();
  }

  // ===== Son illisible : vidéo livrée, étapes muettes signalées (export MP4 (a), décision UX du 10/12) =====
  {
    const p = await open({ steps: 1, video: { count: 2, hasSound: true } }, failAudio);
    const dlg = p.locator('dialog.x15-dialog');
    const warn = dlg.locator('.exp-audio-warn');
    const run = async (fail) => {
      await p.evaluate((f) => (window.__failAudio = f), fail);
      await p.waitForSelector('text=Vidéo prête', { timeout: 120000 });
      await p.waitForTimeout(300);
    };
    await dlg.getByRole('radio', { name: /Vidéo MP4/ }).click();
    await p.getByRole('switch', { name: 'Écran de titre' }).click();
    await pick(dlg.getByLabel("Format de l'image"), 'orig720');
    // 1 étape sur 2 (la 3e de la démo) : illisible même au nouvel essai
    await p.evaluate(() => (window.__failAudio = ['st-video-2']));
    await dlg.getByRole('button', { name: 'Exporter en MP4' }).click();
    await run(['st-video-2']);
    ok((await warn.count()) === 1, 'une étape illisible : encart affiché');
    ok(
      sp(await warn.locator('p').textContent()) ===
        'Le son de l’étape 3 n’a pas pu être lu : elle est muette dans la vidéo. Réessayez, ou remplacez la vidéo de cette étape.',
      `texte au singulier (${sp(await warn.locator('p').textContent())})`,
    );
    ok((await warn.getAttribute('role')) === 'status', 'encart : role="status"');
    ok(
      (await warn.evaluate((w) => w.classList.contains('fd-alert--warning'))) &&
        (await warn.locator('svg.lucide-triangle-alert, svg.lucide-alert-triangle').count()) === 1,
      'encart : ton warning, icône TriangleAlert',
    );
    ok(
      await warn.evaluate((w) => {
        const t = w.parentElement.querySelector('h2');
        const f = w.parentElement.querySelector('.exp-file');
        return (
          !!t &&
          !!f &&
          (t.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
          (w.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
        );
      }),
      'encart entre le titre et le téléchargement',
    );
    ok(
      await p.evaluate(() => !document.activeElement?.closest('.exp-audio-warn')),
      'le focus ne va pas sur l’encart',
    );
    const onTitle = () =>
      p.evaluate(() => {
        const a = document.activeElement;
        return a?.tagName === 'H2' && /Vidéo prête/.test(a.textContent || '') ? 'titre' : String(a?.tagName);
      });
    ok((await onTitle()) === 'titre', `focus sur le titre « Vidéo prête » (${await onTitle()})`);
    ok((await dlg.locator('.exp-file').count()) === 2, 'la vidéo est livrée (fichiers .mp4 et .vtt)');
    const axe = (
      await new AxeBuilder({ page: p })
        .include('dialog.x15-dialog')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => v.id);
    ok(axe.length === 0, `axe, encart affiché (${axe.join(', ')})`);
    await shot(p, 'export-mp4-son-illisible-1');

    // « Réessayer l'export » : les 2 étapes illisibles cette fois
    await p.evaluate(() => (window.__failAudio = ['st-video', 'st-video-2']));
    await warn.getByRole('button', { name: 'Réessayer l’export' }).click();
    await p.waitForSelector('.exp-progress [role="progressbar"]');
    ok(true, 'Réessayer relance l’export');
    await run(['st-video', 'st-video-2']);
    // Recette UX : le bouton disparaît pendant l'export ; à la fin, le focus revient au titre
    ok(
      (await onTitle()) === 'titre',
      `après Réessayer : focus sur le titre « Vidéo prête » (${await onTitle()})`,
    );
    ok(
      sp(await warn.locator('p').textContent()) ===
        'Le son des étapes 2 et 3 n’a pas pu être lu : elles sont muettes dans la vidéo. Réessayez, ou remplacez la vidéo de ces étapes.',
      `texte au pluriel, « 2 et 3 » (${sp(await warn.locator('p').textContent())})`,
    );
    await shot(p, 'export-mp4-son-illisible-2');

    // Nouvel essai réussi : plus d'encart
    await p.evaluate(() => (window.__failAudio = []));
    await warn.getByRole('button', { name: 'Réessayer l’export' }).click();
    await p.waitForSelector('.exp-progress [role="progressbar"]');
    await run([]);
    ok((await warn.count()) === 0, 'son lu au nouvel essai : plus d’encart');
    await p.context().close();
  }

  // ===== Son lisible au 2e essai : aucun encart =====
  {
    const p = await open({ steps: 1, video: { hasSound: true } }, () => {
      let n = 0;
      const decode = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = function (...a) {
        return n++ === 0
          ? Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError'))
          : decode.apply(this, a);
      };
    });
    const dlg = p.locator('dialog.x15-dialog');
    await dlg.getByRole('radio', { name: /Vidéo MP4/ }).click();
    await pick(dlg.getByLabel("Format de l'image"), 'orig720');
    await dlg.getByRole('button', { name: 'Exporter en MP4' }).click();
    await p.waitForSelector('text=Vidéo prête', { timeout: 120000 });
    ok(
      (await dlg.locator('.exp-audio-warn').count()) === 0,
      'échec au 1er essai, son lu au 2e : aucun encart',
    );
    await p.context().close();
  }

  // ===== Sans WebCodecs : carte visible, désactivée =====
  {
    const p = await open({}, () => {
      delete window.VideoEncoder;
    });
    const card = p.locator('dialog.x15-dialog').getByRole('radio', { name: /Vidéo MP4/ });
    ok(
      (await card.isDisabled()) &&
        /Votre navigateur ne permet pas de créer une vidéo/.test(
          await card.locator('xpath=ancestor::label[contains(@class, "exp-format")]').textContent(),
        ),
      'sans WebCodecs : carte désactivée avec l’aide',
    );
    await shot(p, 'l25-12-sans-webcodecs');
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JavaScript${errors.length ? ` (${errors.join(' | ')})` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
