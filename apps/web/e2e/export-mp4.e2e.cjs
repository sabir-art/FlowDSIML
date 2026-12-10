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
