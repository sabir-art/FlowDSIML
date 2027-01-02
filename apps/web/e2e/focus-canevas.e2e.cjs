/**
 * Audit clavier du 09/12, passage canevas (suivi UX 83b61596) : le repère de focus clavier des contrôles du
 * canevas et des cartes contraste d'au moins 3:1 avec la couleur voisine (WCAG 1.4.11 et 2.4.13 indicatif).
 * Cas : poignées de recadrage, éditeur de la bulle (titre, texte, « Insérer une variable »), « Page suivante »
 * de l'aperçu PDF, zone de flou sélectionnée, cartes de choix à input transparent (type de contenu, type de
 * centre). En clair et en sombre, à 1 440 et 390 px (largeurs de la CI). Sous 1 024 px, l'éditeur montre
 * « L'éditeur s'utilise sur ordinateur » : ses cas sont alors absents, on vérifie cet avis.
 * Couleur : celle des cibles UX (adb3e9ba). Entier : le débord du repère tient dans le parent qui coupe (overflow).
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

/** Prune du focus sur une surface claire à aspect fixe (bulle, capture en fd-player-scope), dans les deux thèmes. */
const PRUNE = 'rgb(163, 25, 91)';
/** r090 : focus des champs du panneau (jeton --fd-color-focus), selon le thème de l'app. */
const APP_FOCUS = { light: PRUNE, dark: 'rgb(207, 134, 169)' };

/**
 * Cas : écran, cible du focus, cadre qui porte le repère (sinon la cible), préparation éventuelle, couleur du
 * focus attendue (cibles UX du passage canevas, règle adb3e9ba). Les cartes à input transparent sont hors du
 * lot : faux positif de l'audit, leur trait intérieur fait 6,6:1 (UX, 9cf0371d).
 */
const CASES = [
  // Cadrage plein (par défaut) : les 8 poignées touchent les bords du cadre, le cas où elles étaient coupées
  { key: 'recadrage', screen: 'Éditeur · recadrage', target: '.crop-h', editor: true, focus: PRUNE },
  // Cadrage loin des bords (poignée haut gauche déplacée au clavier) : les poignées restent centrées et entières
  {
    key: 'recadrage-interieur',
    screen: 'Éditeur · recadrage',
    target: '.crop-h',
    editor: true,
    focus: PRUNE,
    prepare: async (p) => {
      await p.locator('.crop-h--nw').focus();
      for (const k of ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowRight'])
        await p.keyboard.press(`Shift+${k}`);
      await p.locator('.crop-h--se').focus();
      for (const k of ['ArrowUp', 'ArrowLeft', 'ArrowUp', 'ArrowLeft']) await p.keyboard.press(`Shift+${k}`);
    },
  },
  // Champs de la bulle sous l'aperçu (titre, texte) et « Insérer une variable » (r090)
  ...[
    ['bulle', 'Éditeur'],
    ['bulle-commentaires', 'Éditeur · Commentaires'],
    ['bulle-hotspot', 'Éditeur · hotspot sélectionné'],
    ['bulle-ab', 'Éditeur · test A/B'],
  ].flatMap(([key, screen]) => [
    {
      key,
      screen,
      target: '.st-bubble__fields .var-rte .tiptap',
      frame: '.var-rte',
      editor: true,
      // r090 : les champs Titre et Texte sont sous l'aperçu, sur la surface du panneau (plus dans la bulle claire)
      focus: APP_FOCUS,
    },
    {
      key: `${key}-variable`,
      screen,
      before: '.st-bubble__fields .var-rte .tiptap',
      target: '.st-bubble__fields .var-rte__add',
      editor: true,
      focus: APP_FOCUS,
    },
  ]),
  { key: 'flou', screen: 'Éditeur · zone de flou', target: '.canvas-blur', editor: true, focus: PRUNE },
  // Recette UX du passage canevas : le lien d'évitement du Présentateur (vue toujours sombre) prend le fond sombre,
  // sous le focus rose de la vue, dans les deux thèmes
  {
    key: 'presentateur-evitement',
    screen: 'Présentateur',
    target: '.presenter .skip-link',
    focus: 'rgb(207, 134, 169)',
  },
  {
    key: 'pdf-pages',
    screen: 'Démos · export PDF',
    target: 'button:is([aria-label="Page suivante"], [aria-label="Page précédente"])',
    focus: 'rgb(255, 255, 255)',
    // Page 2 : « Page précédente » n'est active qu'après la première page
    // (au clavier : un clic de souris ferait perdre :focus-visible aux focus suivants)
    prepare: async (p) => {
      await p.getByRole('button', { name: 'Page suivante' }).focus();
      await p.keyboard.press('Enter');
    },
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
      !e.disabled &&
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
      res.push({ name, ratio: 0, how: 'pas de focus', colors: [], clipped: '' });
      continue;
    }
    const a = look(f);
    const own = bgOf(f);
    const outer = bgOf(f.parentElement);
    let best = 0;
    let how = 'aucun repère';
    const colors = [];
    const take = (c, against, kind) => {
      const col = rgb(c);
      if (!col || col.a < 0.5) return;
      colors.push(`rgb(${col.r}, ${col.g}, ${col.b})`);
      const r = ratio(col, against);
      if (r > best) [best, how] = [r, kind];
    };
    if (a.outline && a.outline !== b0.outline) take(a.outline, a.offset >= 0 ? outer : own, 'anneau');
    if (a.shadow !== 'none' && a.shadow !== b0.shadow)
      for (const part of a.shadow.split(/,(?![^(]*\))/))
        take(part, /inset/.test(part) ? own : outer, /inset/.test(part) ? 'trait intérieur' : 'ombre');
    if (a.borderW >= 1 && a.border !== b0.border) take(a.border, outer, 'bordure');
    // Repère entier : son débord (anneau, ombre extérieure) reste dans le parent qui coupe ce qui dépasse
    let spread =
      a.outline && a.outline !== b0.outline ? a.offset + parseFloat(getComputedStyle(f).outlineWidth) : 0;
    for (const part of a.shadow === 'none' ? [] : a.shadow.split(/,(?![^(]*\))/))
      if (!/inset/.test(part)) {
        const n = (part.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
        spread = Math.max(spread, (n[3] || 0) + (n[2] || 0));
      }
    let clipped = '';
    const box = f.getBoundingClientRect();
    for (let p = f.parentElement; p && p !== document.body; p = p.parentElement) {
      const pcs = getComputedStyle(p);
      if (pcs.overflow === 'visible' && pcs.overflowX === 'visible' && pcs.overflowY === 'visible') continue;
      const c = p.getBoundingClientRect();
      const room = Math.min(box.left - c.left, box.top - c.top, c.right - box.right, c.bottom - box.bottom);
      if (room < spread - 0.5)
        clipped = `coupé par .${String(p.className).split(' ')[0]} (${room.toFixed(1)} px pour ${spread} px)`;
      break;
    }
    res.push({ name, ratio: best, how, colors, clipped });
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
              // L'avis arrive avec le morceau de la page étroite, chargé à la demande : on l'attend
              return {
                narrow: await p
                  .locator('.editor-narrow__notice')
                  .waitFor()
                  .then(
                    () => true,
                    () => false,
                  ),
              };
            await p
              .locator(c.before || c.target)
              .first()
              .waitFor();
            if (c.prepare) await c.prepare(p);
            const list = await p.evaluate(measure, { target: c.target, frame: c.frame, before: c.before });
            if (SHOTS && list.length) {
              // Comme la mesure : dans la modale ouverte s'il y en a une (le reste est hors d'atteinte)
              const modal = await p.evaluate(() => !!document.querySelector('dialog:modal'));
              const el = p.locator(`${modal ? 'dialog:modal ' : ''}${c.target}`).first();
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
        const bad = r.list.filter(
          (x) =>
            x.ratio < 3 ||
            x.clipped ||
            (c.focus && !x.colors.includes(typeof c.focus === 'object' ? c.focus[theme] : c.focus)),
        );
        ok(
          r.list.length > 0 && bad.length === 0,
          `${tag} : repère de focus à 3:1 au moins, couleur attendue, entier (${r.list.length} contrôle(s))${bad
            .map(
              (x) =>
                `\n    « ${x.name} » : ${x.how}, ${x.ratio.toFixed(2)}:1, couleur ${x.colors.join(' / ') || 'aucune'}${
                  x.clipped ? `, ${x.clipped}` : ''
                }`,
            )
            .join('')}`,
        );
      }
  // Séparateur de colonnes (UX, suivi 0b42bc66) : au focus, une seule ligne de 4 px à la couleur du focus, sans
  // trait intérieur ; au survol, la ligne de 2 px en couleur primaire. Sur téléphone, les colonnes sont repliées.
  if (!only || only === 'separateur')
    for (const width of [1440, 390])
      for (const theme of ['light', 'dark'])
        for (const screen of ['Démos', 'Sandbox', 'Éditeur']) {
          const tag = `separateur ${screen} (${theme}, ${width} px)`;
          const s = {
            ...APP_PAGES.find((p) => p.name === screen),
            viewport: { width, height: width > 1000 ? 900 : 844 },
          };
          const r = await appPage(b, s, theme, async (p) => {
            const sep = p.locator('.fd-cgrip__sep').first();
            // Ordinateur : le séparateur doit venir ; téléphone : la page rendue (titre), il ne doit pas être là
            if (width >= 1024) await sep.waitFor();
            else {
              await p.locator('h1').first().waitFor();
              if (!(await sep.isVisible())) return { absent: true };
            }
            const line = () =>
              sep.evaluate((e) => {
                const a = getComputedStyle(e, '::after');
                const col = (getComputedStyle(e.parentElement.parentElement).backgroundColor || '').trim();
                return { w: a.width, bg: a.backgroundColor, shadow: getComputedStyle(e).boxShadow, col };
              });
            await p.keyboard.press('Shift'); // modalité clavier : :focus-visible
            await sep.focus();
            const focus = await line();
            await sep.evaluate((e) => e.blur());
            const box = await sep.boundingBox();
            await p.mouse.move(box.x + box.width / 2, box.y + 20);
            const hover = await line();
            const expected = await p.evaluate(() => {
              const t = document.createElement('i');
              t.style.color = 'var(--fd-color-focus)';
              document.querySelector('.mk').append(t);
              const c = getComputedStyle(t).color;
              t.remove();
              return c;
            });
            if (SHOTS) {
              await sep.focus();
              await p.screenshot({
                path: `${SHOTS}/separateur-${screen === 'Démos' ? 'demos' : screen === 'Sandbox' ? 'sandbox' : 'editeur'}-${theme}-${width}.png`,
                clip: { x: box.x - 40, y: box.y + box.height / 2 - 100, width: box.width + 80, height: 200 },
              });
            }
            return { focus, hover, expected };
          });
          if (r.absent) {
            ok(
              width < 1024,
              `${tag} : séparateur absent ${width < 1024 ? '(colonnes repliées sur téléphone)' : ''}`,
            );
            continue;
          }
          const { focus, hover, expected } = r;
          ok(
            focus.shadow === 'none' && focus.w === '4px' && focus.bg === expected && hover.w === '2px',
            `${tag} : focus = ligne de 4 px ${expected}, sans trait intérieur ; survol = 2 px (focus : ${focus.w} ${focus.bg}, ombre ${focus.shadow} ; survol : ${hover.w} ${hover.bg})`,
          );
        }
  await b.close();
  if (failed) process.exit(1);
})();
