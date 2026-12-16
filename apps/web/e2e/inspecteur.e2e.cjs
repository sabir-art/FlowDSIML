/**
 * INSPECTOR-01 v1.1 (docs/ux/specs/inspector-01.md §6, V1.1.4, V1.1.5) : langage commun des panneaux de droite.
 * Chaque panneau du rail, en clair et en sombre, à 1 440 px :
 *  1. panneau de 320 px, en-tête de 48 px ;
 *  2. champs, listes et segmentés de 32 px ; champ sans contour hors focus ;
 *  3. aucune action remplie comme un champ (--fd-insp-fill) ; 1 action primaire au plus ;
 *  4. cible de 28 px au moins (boutons et liens du corps) ;
 *  5. contraste du texte ≥ 4,5:1 (libellés, valeurs, infos secondaires) ;
 *  6. contour d'une action secondaire ≥ 3:1 contre son fond ;
 *  7. libellé visible relié à chaque champ (for, aria-labelledby ou aria-label) ;
 *  8. titres de section sans capitales.
 * Données fictives, faux Supabase. Usage : [PANELS=step,voice] [SHOTS_DIR=…] node e2e/inspecteur.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SHOTS = process.env.SHOTS_DIR;
const ALL = [
  'step',
  'cta',
  'hotspots',
  'hotspot',
  'voice',
  'next',
  'blur',
  'zoom',
  'spotlight',
  'crop',
  'image',
  'design',
  'assistant',
  'settings',
];
const PANELS = (process.env.PANELS || ALL.join(',')).split(',');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

/** Mesures dans le panneau ouvert (exécuté dans la page). */
function audit(modal) {
  // Flou : le panneau de la fenêtre (.blurm-side) suit le même langage, sans l'en-tête du rail
  const panel = document.querySelector(modal ? 'dialog[open] .blurm-side' : '.ed-tool');
  const body = panel.querySelector(modal ? '.blurm-side__scroll' : '.ed-tool__body');
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return (
      r.width > 0 &&
      r.height > 0 &&
      cs.visibility !== 'hidden' &&
      cs.display !== 'none' &&
      !e.closest('[hidden], dialog:not([open]), .sr-only')
    );
  };
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const bgOf = (e) => {
    for (let n = e; n; n = n.parentElement) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (c.length >= 3 && (c[3] === undefined || c[3] > 0.95)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  const fill = rgb(
    getComputedStyle(panel).getPropertyValue('--fd-insp-fill').trim()
      ? getComputedStyle(document.documentElement).getPropertyValue('--fd-color-insp-fill')
      : '',
  );
  const fillHex = getComputedStyle(document.documentElement)
    .getPropertyValue('--fd-color-insp-fill')
    .trim()
    .toLowerCase();
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const fillRgb = /^#[0-9a-f]{6}$/.test(fillHex) ? hexToRgb(fillHex) : fill;
  const out = modal
    ? { width: 320, head: 48 }
    : {
        width: Math.round(panel.getBoundingClientRect().width),
        head: Math.round(panel.querySelector('.ed-tool__head').getBoundingClientRect().height),
      };
  // Contrôles de 32 px
  out.badControls = [
    ...body.querySelectorAll('input.input:not([type=checkbox]):not([type=radio]), .fd-sel, .fd-input'),
  ]
    .filter(vis)
    .filter((e) => Math.abs(e.getBoundingClientRect().height - 32) > 1)
    .map((e) => `${e.className} ${Math.round(e.getBoundingClientRect().height)}`);
  // Champs sans contour hors focus
  out.bordered = [...body.querySelectorAll('.input, .textarea, .fd-sel, .fd-input, .var-rte')]
    .filter(vis)
    .filter((e) => e !== document.activeElement && !e.contains(document.activeElement))
    .filter((e) => {
      const cs = getComputedStyle(e);
      return (
        parseFloat(cs.borderTopWidth) > 0 &&
        rgb(cs.borderTopColor)[3] !== 0 &&
        cs.borderTopStyle !== 'none' &&
        !/rgba\(0, 0, 0, 0\)/.test(cs.borderTopColor)
      );
    })
    .map((e) => e.className);
  // Actions
  const actions = [...body.querySelectorAll('button, a[href], [role=button]')]
    .filter(vis)
    .filter(
      (e) =>
        !e.closest('.fd-sel, .fd-segmented, .segmented, [role=radiogroup], [role=tablist], .switch, .fd-pop'),
    );
  out.filledActions = actions
    .filter((e) => {
      const c = rgb(getComputedStyle(e).backgroundColor);
      return (
        c[3] !== 0 &&
        c.slice(0, 3).join() === fillRgb.join() &&
        !e.matches('.insp-li, .fd-opt, [role=option]')
      );
    })
    .map((e) => (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 40));
  out.primaries = actions
    .filter((e) => e.matches('.btn-primary, .fd-btn--primary'))
    .map((e) => e.textContent.trim().slice(0, 30));
  out.smallTargets = [...body.querySelectorAll('button, a[href], [role=button]')]
    .filter(vis)
    .filter((e) => !e.closest('.switch, .var-rte__chip, .fd-pop'))
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return (r.height < 27.5 || r.width < 27.5) && !e.matches('.insp-help, .link, .btn-link, a:not(.btn)');
    })
    .map(
      (e) =>
        `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`,
    );
  // Contraste du texte
  out.lowContrast = [];
  for (const e of body.querySelectorAll(
    'label, .t-label, .help, .fd-help, .insp-li__meta, .insp-scope, .sec-title, p, span, button',
  )) {
    if (!vis(e) || e.closest('.insp-preview, .vd-stage, [aria-disabled=true], :disabled, .is-disabled'))
      continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const c = rgb(getComputedStyle(e).color);
    if (c[3] !== undefined && c[3] < 0.95) continue;
    const r = ratio(c.slice(0, 3), bgOf(e));
    if (r < 4.5) out.lowContrast.push(`${e.textContent.trim().slice(0, 30)} ${r.toFixed(2)}`);
  }
  // Contour des actions secondaires ≥ 3:1
  out.weakOutline = [...body.querySelectorAll('.btn-secondary, .btn.line')]
    .filter(vis)
    .filter((e) => {
      const m = getComputedStyle(e).boxShadow.match(/rgba?\([^)]*\)/);
      if (!m) return false;
      return ratio(rgb(m[0]).slice(0, 3), bgOf(e.parentElement)) < 3;
    })
    .map((e) => e.textContent.trim().slice(0, 30));
  // Libellés reliés
  out.unlabelled = [
    ...body.querySelectorAll(
      'input:not([type=hidden]), textarea, select, [role=combobox], [contenteditable=true]',
    ),
  ]
    .filter(vis)
    .filter(
      (e) =>
        !(e.labels && e.labels.length) &&
        !e.getAttribute('aria-label') &&
        !e.getAttribute('aria-labelledby') &&
        !e.closest('label'),
    )
    .map((e) => e.id || e.className || e.tagName);
  out.caps = [...body.querySelectorAll('.sec-title')]
    .filter(vis)
    .filter((e) => getComputedStyle(e).textTransform === 'uppercase').length;
  return out;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const theme of ['light', 'dark']) {
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 1000 },
      colorScheme: theme,
      locale: 'fr-FR',
    });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('fd.theme', t);
      } catch {}
    }, theme);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, seed());
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.waitForSelector('.ed-rail');
    for (const tool of PANELS) {
      if (tool === 'blur') {
        await p.locator('.ed-rail button[data-tool="blur"]').click();
        const bm = p.locator('dialog[open]').filter({ has: p.locator('#blurm-title') });
        await bm.waitFor();
        const bf = await bm.locator('.canvas-frame').boundingBox();
        await p.mouse.move(bf.x + 50, bf.y + 50);
        await p.mouse.down();
        await p.mouse.move(bf.x + 250, bf.y + 100, { steps: 4 });
        await p.mouse.up();
        await p.waitForTimeout(350);
        const a = await p.evaluate(audit, true);
        const tag = `${theme} blur (fenêtre)`;
        ok(a.badControls.length === 0, `${tag} : contrôles de 32 px (${a.badControls.join(' | ')})`);
        ok(a.bordered.length === 0, `${tag} : champs remplis sans contour (${a.bordered.join(' | ')})`);
        ok(a.filledActions.length === 0, `${tag} : aucune action remplie (${a.filledActions.join(' | ')})`);
        ok(a.smallTargets.length === 0, `${tag} : cibles de 28 px (${a.smallTargets.join(' | ')})`);
        ok(a.lowContrast.length === 0, `${tag} : contraste ≥ 4,5:1 (${a.lowContrast.join(' | ')})`);
        ok(a.unlabelled.length === 0, `${tag} : libellés reliés (${a.unlabelled.join(' | ')})`);
        ok(
          (await bm.locator('.blurm-foot').getByRole('button', { name: 'Appliquer le flou' }).count()) === 1,
          `${tag} : « Appliquer le flou » au pied du panneau`,
        );
        if (SHOTS) await bm.locator('.blurm-side').screenshot({ path: `${SHOTS}/insp-blur-${theme}.png` });
        await bm.locator('.blurm-foot').getByRole('button', { name: 'Annuler' }).click();
        const discard = p.getByRole('button', { name: 'Abandonner' });
        if (await discard.isVisible().catch(() => false)) await discard.click();
        await bm.waitFor({ state: 'detached' }).catch(() => {});
        continue;
      }
      // « hotspot » : le sous-objet du panneau Points d’intérêt (premier point de l'étape choisi)
      const panel = await openTool(p, tool === 'hotspot' ? 'hotspots' : tool, 15000, {
        keepFolds: true,
      }).catch(() => null);
      if (panel && tool === 'hotspot') {
        await panel.locator('.insp-li--btn').first().click();
        await panel.getByRole('button', { name: /^Retour à / }).waitFor();
      }
      // Suite du parcours : une règle (sans destination, donc en erreur) pour mesurer sa surface
      if (panel && tool === 'next' && (await panel.locator('.br-rule').count()) === 0) {
        await panel.getByRole('button', { name: 'Ajouter une règle' }).click();
        await panel.locator('.br-rule').waitFor();
      }
      // Zoom : allumé, pour mesurer la vignette, le centre et le mouvement
      if (panel && tool === 'zoom' && !(await p.locator('#zoom-on').isChecked())) {
        await p.locator('#zoom-on').check();
        await panel.locator('#zoom-x').waitFor();
      }
      // Projecteur : allumé, pour mesurer la vignette et les curseurs actifs
      if (panel && tool === 'spotlight') {
        const on = panel.getByRole('switch', { name: 'Projecteur libre' });
        if (!(await on.isChecked())) await on.check();
        await panel.locator('.insp-preview').waitFor();
      }
      // Réglages de la démo (Hick, Miller) : 2 sections ouvertes, le reste replié avec son résumé
      if (panel && tool === 'settings') {
        const open = await panel.locator('.sec:not(.insp-fold-sec)').count();
        const folded = await panel.locator('.insp-fold[aria-expanded="false"]').count();
        const sums = await panel.locator('.insp-fold__sum').allTextContents();
        ok(
          open === 2 && folded >= 5 && sums.every((x) => x.trim().length > 0),
          `${theme} settings : 2 sections ouvertes, ${folded} repliées avec leur résumé (${sums.join(' | ')})`,
        );
      }
      // Bouton d’action : allumé, pour mesurer l'aperçu et la section « Bouton »
      // P1-4 : sans bouton, l'état vide du panneau propose « Ajouter un bouton »
      if (panel && tool === 'cta' && !(await p.locator('#st-cta-on').count())) {
        await panel.getByRole('button', { name: 'Ajouter un bouton' }).click();
        await panel.locator('.insp-cta-preview').waitFor();
        // Le champ « Libellé » apparaît sous le pointeur : mesure au repos, sans l'état de survol
        await p.mouse.move(0, 0);
      }
      if (!panel) {
        ok(false, `${theme} ${tool} : panneau introuvable`);
        continue;
      }
      await p.waitForTimeout(350);
      const a = await p.evaluate(audit);
      const tag = `${theme} ${tool}`;
      // AGENT-01 §6.1 (A1b) : l'assistant fait 360 px par défaut (réglable) ; les autres panneaux gardent 320 px
      const wantW = tool === 'assistant' ? 360 : 320;
      ok(
        a.width === wantW && a.head === 48,
        `${tag} : panneau ${wantW} px, en-tête 48 px (${a.width}, ${a.head})`,
      );
      ok(a.badControls.length === 0, `${tag} : contrôles de 32 px (${a.badControls.join(' | ')})`);
      ok(a.bordered.length === 0, `${tag} : champs remplis sans contour (${a.bordered.join(' | ')})`);
      ok(
        a.filledActions.length === 0,
        `${tag} : aucune action remplie comme un champ (${a.filledActions.join(' | ')})`,
      );
      ok(a.primaries.length <= 1, `${tag} : 1 action primaire au plus (${a.primaries.join(' | ')})`);
      ok(a.smallTargets.length === 0, `${tag} : cibles de 28 px au moins (${a.smallTargets.join(' | ')})`);
      ok(a.lowContrast.length === 0, `${tag} : contraste du texte ≥ 4,5:1 (${a.lowContrast.join(' | ')})`);
      ok(
        a.weakOutline.length === 0,
        `${tag} : contour des actions secondaires ≥ 3:1 (${a.weakOutline.join(' | ')})`,
      );
      ok(a.unlabelled.length === 0, `${tag} : chaque champ a un libellé relié (${a.unlabelled.join(' | ')})`);
      ok(a.caps === 0, `${tag} : titres de section sans capitales`);
      if (SHOTS) await panel.screenshot({ path: `${SHOTS}/insp-${tool}-${theme}.png` });
    }
    await ctx.close();
  }
  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
