/**
 * L27 (a) : ticket du serveur avant chaque fichier d'export (export_begin), journal des exports.
 *  - PDF puis GIF : un ticket par fichier, au format exporté, avec la version publiée ; le fichier est téléchargé ;
 *  - refus du serveur (règle de l'espace changée entre-temps, plafond horaire, refus inconnu) : écran d'erreur avec la
 *    phrase du refus et « Aucun fichier n’a été créé. », aucun téléchargement ; le refus de la
 *    règle est écrit au journal (« refusé », raison « règle ») ;
 *  - fichier impossible à fabriquer (capture illisible) : la ligne du ticket passe en « Échec » ;
 *  - axe sur l'écran du refus.
 * Le paquet SCORM et la version hors ligne demandent le même ticket (distribute.e2e et hors-ligne.e2e restent verts).
 * Faux Supabase, données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/export-ticket.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedExport, openExportFromShare } = require('./export-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const flat = (s) => s.replace(/\s+/g, ' ').replace(/[  ]/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const s = seed();
  seedExport(s);
  await install(p, s);
  await p.goto(`${APP}/#/`);
  const x = p.locator('dialog.x15-dialog');
  const open = async () => {
    await openExportFromShare(p);
    await p.waitForFunction(() =>
      /\d+ pages/.test(document.querySelector('.x15-foot .fd-help')?.textContent || ''),
    );
  };
  const log = () => s.exportLog || [];

  // ===== 1. PDF : ticket accordé, fichier téléchargé =====
  await open();
  const [pdf] = await Promise.all([
    p.waitForEvent('download'),
    x.getByRole('button', { name: 'Exporter en PDF' }).click(),
  ]);
  ok(/\.pdf$/.test(pdf.suggestedFilename()), `PDF téléchargé (${pdf.suggestedFilename()})`);
  const demo = s.tables.demos[0];
  ok(
    log().length === 1 &&
      log()[0].format === 'pdf' &&
      log()[0].demo_id === demo.id &&
      log()[0].version_id === demo.current_version_id,
    `un ticket « pdf » pour la version publiée (${JSON.stringify(log().map((l) => l.format))})`,
  );

  // ===== 2. GIF : un ticket de plus, au bon format =====
  await x.getByRole('button', { name: 'Exporter dans un autre format' }).click();
  await x.getByRole('radio', { name: /GIF/ }).first().check();
  // Échap juste après le départ du fichier, avant l'écran « prêt » : un fichier livré n'est plus annulable
  await p.evaluate(() => {
    const on = (e) => {
      if (!(e.target instanceof HTMLAnchorElement) || !e.target.download) return;
      document.removeEventListener('click', on, true);
      // après le code qui livre le fichier, avant que React n'affiche « prêt » (même fenêtre qu'un vrai Échap)
      queueMicrotask(() => document.querySelector('dialog.x15-dialog')?.requestClose());
    };
    document.addEventListener('click', on, true);
  });
  const [gif] = await Promise.all([
    p.waitForEvent('download'),
    x.getByRole('button', { name: 'Exporter en GIF' }).click(),
  ]);
  ok(/\.gif$/.test(gif.suggestedFilename()), `GIF téléchargé (${gif.suggestedFilename()})`);
  ok(
    log().length === 2 && log()[1].format === 'gif',
    `un ticket « gif » de plus (${log()
      .map((l) => l.format)
      .join(', ')})`,
  );
  await p.waitForTimeout(300);
  ok(
    (await x.count()) === 0 && log()[1].result === 'ok',
    `Échap au moment du téléchargement : fenêtre fermée, ligne « gif » restée « ok » (${log()[1].result})`,
  );

  // ===== 3. Refus du serveur : erreur, aucun fichier =====
  const downloads = [];
  p.on('download', (d) => downloads.push(d.suggestedFilename()));
  // `code` : refus forcé du faux serveur (aucune ligne) ; 'RULE_EXPORTS' : vraie règle de l'espace, changée après
  // l'ouverture de la fenêtre (le serveur écrit alors une ligne « refusée »)
  const refused = async (code, want, rows, shot) => {
    await open();
    if (code === 'RULE_EXPORTS')
      s.tables.share_rules = [{ workspace_id: s.tables.demos[0].workspace_id, exports_allowed: false }];
    else s.exportRefuse = code;
    await x.getByRole('button', { name: 'Exporter en PDF' }).click();
    await x.locator('.err-box').waitFor();
    await p.waitForTimeout(500);
    const msg = flat(await x.locator('.x15-p').innerText());
    const detail = flat(await x.locator('.err-box').innerText());
    ok(
      msg === want && detail === 'Détail : Aucun fichier n’a été créé.',
      `refus ${code} : « ${msg} » ; « ${detail} »`,
    );
    // UX (spec du journal §6, 47f2afbd) : phrase en role="alert", focus sur le titre, « Réessayer » seulement si la
    // cause est inconnue
    const retry = await x.getByRole('button', { name: 'Réessayer' }).count();
    const focus = await p.evaluate(() => document.activeElement?.tagName);
    ok(
      (await x.locator('.x15-p').getAttribute('role')) === 'alert' &&
        focus === 'H2' &&
        retry === (code === 'FORBIDDEN' ? 1 : 0),
      `refus ${code} : phrase en alerte, focus sur le titre (${focus}), « Réessayer » ${retry ? 'présent' : 'absent'}`,
    );
    const rest = log().slice(2);
    ok(
      downloads.length === 0 &&
        JSON.stringify(rest.map((l) => `${l.format}:${l.result}:${l.reason}`)) === rows,
      `refus ${code} : aucun téléchargement ; journal ${rows} (${JSON.stringify(rest.map((l) => `${l.format}:${l.result}:${l.reason}`))})`,
    );
    if (SHOTS && shot) await p.screenshot({ path: `${SHOTS}/export-refus${sfx}.png` });
    if (shot) {
      const axe = await new AxeBuilder({ page: p }).include('dialog.x15-dialog').analyze();
      ok(axe.violations.length === 0, `axe, écran du refus (${axe.violations.map((v) => v.id).join(', ')})`);
    }
    await x.getByRole('button', { name: 'Fermer' }).click();
    await x.waitFor({ state: 'detached' }).catch(() => {});
    s.tables.share_rules = [];
    s.exportRefuse = null;
  };
  await refused(
    'RULE_EXPORTS',
    'Les exports sont désactivés par les règles de l’espace.',
    '["pdf:refused:rule"]',
    true,
  );
  await refused(
    'RATE_LIMIT',
    'Vous avez lancé 60 exports en une heure. Réessayez un peu plus tard.',
    '["pdf:refused:rule"]',
  );
  s.exportRefuseMinutes = 12;
  await refused(
    'RATE_LIMIT',
    'Vous avez lancé 60 exports en une heure. Réessayez dans 12 min.',
    '["pdf:refused:rule"]',
  );
  s.exportRefuseMinutes = null;
  await refused(
    'FORBIDDEN',
    'L’export n’a pas pu être lancé. Réessayez dans un instant.',
    '["pdf:refused:rule"]',
  );

  // ===== 3 bis. Version accessible fabriquée par le serveur (L27 b) : même refus, même écran, aucun fichier =====
  s.exportRefuse = 'RATE_LIMIT';
  s.exportRefuseMinutes = 9;
  await open();
  await x.getByRole('radio', { name: /Version accessible/ }).click();
  await x.getByRole('button', { name: 'Exporter la version accessible' }).click();
  await x.locator('.err-box').waitFor();
  const htmlMsg = flat(await x.locator('.x15-p').innerText());
  ok(
    htmlMsg === 'Vous avez lancé 60 exports en une heure. Réessayez dans 9 min.' &&
      (await x.getByRole('button', { name: 'Réessayer' }).count()) === 0 &&
      downloads.length === 0 &&
      (s.exportServerCalls || []).length === 1,
    `version accessible refusée par le serveur : « ${htmlMsg} », pas de « Réessayer », aucun fichier`,
  );
  await x.getByRole('button', { name: 'Fermer' }).click();
  await x.waitFor({ state: 'detached' }).catch(() => {});
  s.exportRefuse = null;
  s.exportRefuseMinutes = null;

  // ===== 3 ter. Version accessible trop lourde (TOO_BIG) : « Modifier les options », réglages gardés =====
  s.exportAssetHuge = true;
  await open();
  await x.getByRole('radio', { name: /Version accessible/ }).click();
  await x.getByRole('button', { name: 'Exporter la version accessible' }).click();
  await x.locator('.err-box').waitFor();
  const bigMsg = flat(await x.locator('.x15-p').innerText());
  const bigFoot = await x.locator('.x15-foot button').allInnerTexts();
  ok(
    bigMsg ===
      'Avec ses captures, la version accessible dépasse 60 Mo : elle ne peut pas être préparée. Exportez-la sans les captures.' &&
      (await x.locator('.x15-p[role="alert"]').count()) === 1 &&
      bigFoot.join('|') === 'Fermer|Modifier les options' &&
      (await x.locator('.x15-foot .fd-btn--primary').innerText()) === 'Modifier les options' &&
      downloads.length === 0,
    `fichier trop lourd : « ${bigMsg} », boutons ${bigFoot.join(', ')}, aucun fichier`,
  );
  await x.getByRole('button', { name: 'Modifier les options' }).click();
  await x.getByRole('button', { name: 'Exporter la version accessible' }).waitFor();
  await p.waitForTimeout(200);
  const focused = await p.evaluate(() => {
    const a = document.activeElement;
    return a?.getAttribute('role') === 'switch' ? (a.closest('label')?.innerText ?? '') : '';
  });
  ok(
    (await x.getByRole('radio', { name: /Version accessible/ }).isChecked()) &&
      /^Captures/.test(focused.trim()),
    `retour aux options : version accessible gardée, focus sur « Captures » (${flat(focused)})`,
  );
  await x.getByRole('button', { name: 'Fermer' }).first().click();
  await x.waitFor({ state: 'detached' }).catch(() => {});
  s.exportAssetHuge = false;

  // ===== 4. Échec de fabrication dans le navigateur : la ligne du ticket passe en « Échec » =====
  await p.route('**/storage/v1/object/sign/**/st-3.webp*', (r) => r.fulfill({ status: 404, body: 'x' }));
  await open();
  await x.getByRole('button', { name: 'Exporter en PDF' }).click();
  await x.locator('.err-box').waitFor();
  await p.waitForTimeout(500);
  const last = log().at(-1);
  ok(
    downloads.length === 0 && last.format === 'pdf' && last.result === 'failed' && last.reason === 'failed',
    `échec de fabrication : aucun téléchargement, ligne « failed » (${last.result}, ${last.reason})`,
  );

  // ===== 5. Fichier livré puis échec d'un autre format : la ligne du fichier livré reste « ok » =====
  await p.unroute('**/storage/v1/object/sign/**/st-3.webp*');
  await p.keyboard.press('Escape');
  await x.waitFor({ state: 'detached' }).catch(() => {});
  await open();
  await Promise.all([p.waitForEvent('download'), x.getByRole('button', { name: 'Exporter en PDF' }).click()]);
  const pdfRow = log().at(-1);
  await x.getByRole('button', { name: 'Exporter dans un autre format' }).click();
  await x.getByRole('radio', { name: /Version accessible/ }).click();
  s.exportRefuse = 'RATE_LIMIT';
  await x.getByRole('button', { name: 'Exporter la version accessible' }).click();
  await x.locator('.err-box').waitFor();
  await p.waitForTimeout(500);
  s.exportRefuse = null;
  ok(
    pdfRow.format === 'pdf' && pdfRow.result === 'ok',
    `PDF livré puis version accessible refusée : la ligne du PDF reste « ok » (${pdfRow.format}:${pdfRow.result})`,
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
