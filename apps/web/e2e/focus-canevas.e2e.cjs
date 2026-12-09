/**
 * Audit clavier du 09/12, passage canevas (suivi UX 83b61596) : le repère de focus clavier des contrôles du
 * canevas et des cartes contraste d'au moins 3:1 avec la couleur voisine (WCAG 1.4.11 et 2.4.13 indicatif).
 * Cas : poignées de recadrage, éditeur de la bulle (titre, texte, « Insérer une variable »), « Page suivante »
 * de l'aperçu PDF, zone de flou sélectionnée, cartes de choix à input transparent (type de contenu, type de
 * centre). En clair et en sombre, à 1 440 et 390 px (largeurs de la CI). Sous 1 024 px, l'éditeur montre
 * « L'éditeur s'utilise sur ordinateur » : ses cas sont alors absents, on vérifie cet avis.
 * Mesure : au focus, chaque repère ajouté (outline, ombre, bordure) est comparé à la couleur qui le borde (le
 * fond du cadre pour un trait intérieur, le fond voisin pour un anneau extérieur) ; le meilleur doit faire 3:1.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/focus-canevas.e2e.cjs ; SHOTS_DIR=… pour les captures.
 */
const { chromium } = require('playwright');
const { APP_PAGES, appPage } = require('./a11y.e2e.cjs');

const SHOTS = process.env.SHOTS_DIR;
let failed = 0;
const ok = (cond, msg) => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok' : 'NOT OK'} - ${msg}`);
};

/** Cas : écran, cible du focus, cadre qui porte le repère (sinon la cible), préparation éventuelle. */
const CASES = [
  { key: 'recadrage', screen: 'Éditeur · recadrage', target: '.crop-h', editor: true },
  // Éditeur de la bulle (titre, texte) et « Insérer une variable », qui n'apparaît que pendant la saisie
  ...[
    ['bulle', 'Éditeur'],
    ['bulle-commentaires', 'Éditeur · Commentaires'],
    ['bulle-hotspot', 'Éditeur · hotspot sélectionné'],
    ['bulle-ab', 'Éditeur · test A/B'],
  ].flatMap(([key, screen]) => [
    { key, screen, target: '.st-bubble .var-rte .tiptap', frame: '.var-rte', editor: true },
    {
      key: `${key}-variable`,
      screen,
      before: '.st-bubble .var-rte .tiptap',
      target: '.st-bubble .var-rte__add',
      editor: true,
    },
  ]),
  { key: 'flou', screen: 'Éditeur · zone de flou', target: '.canvas-blur', editor: true },
  { key: 'pdf-suivante', screen: 'Démos · export PDF', target: 'button[aria-label="Page suivante"]' },
  { key: 'carte-type', screen: 'Démos · nouvelle démo', target: '.nd-type input', frame: '.nd-type' },
  {
    key: 'carte-centre',
    screen: 'Centre de formation (réglages)',
    target: '.kind14 input',
    frame: '.kind14',
  },
];

/** Dans la page : contraste du repère de focus de chaque cible. */
async function measure({ target, frame, before }) {
  const rgb = (s) => {
    const m = /rgba?\(([^)]+)\)/.exec(s || '');
    if (!m) return null;
    const p = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  };
  const lum = (c) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  // Couleur de fond réelle : le premier fond opaque en remontant
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0.5) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  const look = (x) => {
    const cs = getComputedStyle(x);
    return {
      outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1 ? cs.outlineColor : null,
      offset: parseFloat(cs.outlineOffset) || 0,
      shadow: cs.boxShadow,
      border: cs.borderTopColor,
      borderW: parseFloat(cs.borderTopWidth) || 0,
    };
  };
  // Fin des transitions du repère (bordure, ombre) avant de le lire
  const settled = (x) => Promise.all(x.getAnimations().map((a) => a.finished.catch(() => null)));
  // « Avant » : le contrôle qui fait apparaître la cible (« Insérer une variable » pendant la saisie)
  if (before) document.querySelector(before)?.focus();
  // Une modale ouverte (showModal) rend le reste de la page inaccessible au clavier, sans attribut inert
  const scope = document.querySelector('dialog:modal') || document;
  const els = [...scope.querySelectorAll(target)].filter(
    (e) =>
      e.getClientRects().length &&
      !e.closest('[inert], [aria-hidden="true"]') &&
      (e.tabIndex >= 0 || e.isContentEditable),
  );
  const res = [];
  for (const e of els) {
    const f = frame ? e.closest(frame) : e;
    if (!f) continue;
    const name = (e.getAttribute('aria-label') || e.textContent || e.closest('label')?.textContent || '')
      .trim()
      .slice(0, 30);
    document.activeElement?.blur?.();
    if (before) document.querySelector(before)?.focus();
    await settled(f);
    const b0 = look(f);
    e.focus();
    await settled(f);
    if (document.activeElement !== e) {
      res.push({ name, ratio: 0, how: 'pas de focus' });
      continue;
    }
    const a = look(f);
    const own = bgOf(f);
    const outer = bgOf(f.parentElement);
    let best = 0;
    let how = 'aucun repère';
    const take = (c, against, kind) => {
      const col = rgb(c);
      if (!col || col.a < 0.5) return;
      const r = ratio(col, against);
      if (r > best) [best, how] = [r, kind];
    };
    if (a.outline && a.outline !== b0.outline) take(a.outline, a.offset >= 0 ? outer : own, 'anneau');
    if (a.shadow !== 'none' && a.shadow !== b0.shadow)
      for (const part of a.shadow.split(/,(?![^(]*\))/))
        take(part, /inset/.test(part) ? own : outer, /inset/.test(part) ? 'trait intérieur' : 'ombre');
    if (a.borderW >= 1 && a.border !== b0.border) take(a.border, outer, 'bordure');
    res.push({ name, ratio: best, how });
  }
  document.activeElement?.blur?.();
  return res;
}

(async () => {
  const b = await chromium.launch();
  const only = process.env.ONLY;
  for (const width of [1440, 390])
    for (const theme of ['light', 'dark'])
      for (const c of CASES.filter((x) => !only || x.key === only)) {
        const base = APP_PAGES.find((p) => p.name === c.screen);
        const s = { ...base, viewport: { width, height: width > 1000 ? 900 : 844 } };
        // Éditeur sur téléphone : son ouverture (outil, sélection) n'a pas lieu, l'avis la remplace
        if (c.editor && width < 1024) delete s.open;
        const tag = `${c.key} (${theme}, ${width} px)`;
        let r;
        try {
          r = await appPage(b, s, theme, async (p) => {
            await p.keyboard.press('Shift'); // modalité clavier : :focus-visible
            if (c.editor && width < 1024)
              return { narrow: await p.locator('.editor-narrow__notice').isVisible() };
            await p
              .locator(c.before || c.target)
              .first()
              .waitFor();
            const list = await p.evaluate(measure, c);
            if (SHOTS && list.length) {
              const el = p.locator(c.target).first();
              if (c.before) await p.locator(c.before).first().focus();
              await el.focus();
              const box = await (
                c.frame
                  ? el.locator(
                      `xpath=ancestor-or-self::*[contains(concat(' ', normalize-space(@class), ' '), ' ${c.frame.slice(1)} ')][1]`,
                    )
                  : el
              ).boundingBox();
              if (box)
                await p.screenshot({
                  path: `${SHOTS}/${c.key}-${theme}-${width}.png`,
                  clip: {
                    x: Math.max(0, box.x - 24),
                    y: Math.max(0, box.y - 16),
                    width: Math.min(box.width + 48, width),
                    height: box.height + 32,
                  },
                });
            }
            return { list };
          });
        } catch (e) {
          ok(false, `${tag} : contrôle impossible (${e.message.split('\n')[0]})`);
          continue;
        }
        if (r.narrow !== undefined) {
          ok(r.narrow, `${tag} : éditeur indisponible sur téléphone, avis affiché`);
          continue;
        }
        const bad = r.list.filter((x) => x.ratio < 3);
        ok(
          r.list.length > 0 && bad.length === 0,
          `${tag} : repère de focus à 3:1 au moins (${r.list.length} contrôle(s))${bad
            .map((x) => `\n    « ${x.name} » : ${x.how}, ${x.ratio.toFixed(2)}:1`)
            .join('')}`,
        );
      }
  await b.close();
  if (failed) process.exit(1);
})();
