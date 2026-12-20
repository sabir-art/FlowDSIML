/**
 * Audit clavier du 09/12, partie 2 (n°s 1, 6 et 7), FIELD-01 §11.4 amendé (source UX 9638bf0e) : un contrôle déjà
 * prune ou rose prend au focus clavier un anneau extérieur de 2 px, décalé de 2 px, à la couleur du focus ; son
 * fond ne change pas. Familles : case et radio (cochées ou non), interrupteur, élément sélectionné ou courant
 * (aria-pressed, aria-checked, aria-selected, aria-current), bouton rempli (primaire, accent, destructif,
 * « Suivante » du Présentateur, « Se connecter » de la Télécommande).
 * Sur les 15 écrans de l'audit et Partager, en clair et en sombre : chaque contrôle de ces familles reçoit le
 * focus clavier. L'élément visible (l'input, sinon son habillage) doit porter l'anneau. Une carte dont l'input
 * est transparent garde son propre repère (trait sur la carte) : on vérifie alors que la carte change au focus.
 * Suivi UX 83b61596 : l'anneau remplace le trait intérieur de focus ; aucun box-shadow inset n'apparaît au focus,
 * et la bordure de sélection (inset déjà là avant le focus) reste.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/clavier-anneau.e2e.cjs ; SHOTS_DIR=… pour les captures.
 */
const { chromium } = require('playwright');
const { APP_PAGES, appPage } = require('./a11y.e2e.cjs');

const SHOTS = process.env.SHOTS_DIR;
let failed = 0;
const ok = (cond, msg) => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok' : 'NOT OK'} - ${msg}`);
};

const SCREENS = process.env.ONLY
  ? [process.env.ONLY]
  : [
      'Démos',
      'Éditeur',
      'Présentateur',
      'Télécommande',
      'Sécurité',
      'Notifications (paramètres)',
      'Assistance IA (activée)',
      'Glossaire',
      'Centre de formation (réglages)',
      'Centre · Catalogue (démos choisies, encart)',
      'Démos · export PDF',
      'Quiz (éditeur)',
      'Diffuser · SCORM',
      'Analytics · nouvelle alerte',
      'Démos · accès au dossier',
      // Suivi UX 83b61596 : menu de Partager (aria-current)
      'Partager',
    ];

/** Dans la page : contrôles des familles, marqués data-anneau=i ; renvoie leur nombre. */
function mark() {
  const SEL = [
    "input[type='checkbox']",
    "input[type='radio']",
    "[role='switch']",
    "[aria-pressed='true']",
    "[aria-checked='true']",
    "[aria-selected='true']",
    "[aria-current]:not([aria-current='false'])",
    '.fd-btn--primary',
    '.fd-btn--accent',
    '.fd-btn--danger',
    '.btn-primary',
    '.btn-accent',
    '.btn-danger',
    '.presenter .pri',
    '.rmp-connect',
  ].join(', ');
  const els = [...document.querySelectorAll(SEL)].filter(
    (e) => !e.closest('[inert], [aria-hidden="true"]') && !e.disabled && e.getClientRects().length > 0,
  );
  els.forEach((e, i) => e.setAttribute('data-anneau', String(i)));
  return els.length;
}

/** Focus clavier sur le contrôle i ; renvoie un défaut (texte) ou null. */
function check(i) {
  const e = document.querySelector(`[data-anneau="${i}"]`);
  if (!e) return null;
  const look = (x) => {
    const cs = getComputedStyle(x);
    return {
      o: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineOffset}`,
      bs: cs.boxShadow,
      bg: cs.backgroundColor,
    };
  };
  const visible = (x) => {
    const r = x.getBoundingClientRect();
    const cs = getComputedStyle(x);
    return r.width > 4 && r.height > 4 && cs.opacity !== '0' && cs.visibility !== 'hidden';
  };
  // Élément vu : l'input lui-même, sinon l'habillage qui le suit (piste d'interrupteur), sinon la carte
  const shown = visible(e)
    ? e
    : [e.nextElementSibling, e.closest('label'), e.parentElement].find((x) => x && visible(x)) || e;
  const card = shown !== e && !e.matches('[role="switch"]') && !shown.matches('.fd-switch__track');
  // Carte à input transparent : le repère est sur la carte (label ou parent), pas forcément sur son texte
  const frames = card ? [e.closest('label'), e.parentElement, shown].filter(Boolean) : [shown];
  const before = frames.map(look);
  e.focus();
  if (document.activeElement !== e || !e.matches(':focus-visible')) return null;
  const after = frames.map(look);
  const ring = getComputedStyle(shown);
  const good =
    ring.outlineStyle === 'solid' &&
    parseFloat(ring.outlineWidth) >= 2 &&
    parseFloat(ring.outlineOffset) >= 2;
  e.blur();
  const name = `${e.tagName.toLowerCase()}.${String(e.className || '').split(' ')[0]} « ${(
    e.getAttribute('aria-label') ||
    e.textContent ||
    e.closest('label')?.textContent ||
    ''
  )
    .trim()
    .slice(0, 30)} »`;
  if (card)
    return frames.some((_, k) => before[k].o !== after[k].o || before[k].bs !== after[k].bs)
      ? null
      : `${name} : la carte ne change pas au focus`;
  if (!good) return `${name} : pas d'anneau extérieur (${after[0].o})`;
  if (after[0].bg !== before[0].bg && !e.matches('.presenter button'))
    return `${name} : le fond change au focus`;
  // Suivi UX 83b61596 : l'anneau remplace le trait intérieur de focus (box-shadow inset) ; la bordure de
  // sélection, déjà là avant le focus, reste
  const insets = (bs) =>
    bs === 'none'
      ? []
      : bs
          .split(/,(?![^(]*\))/)
          .map((x) => x.trim())
          .filter((x) => /inset/.test(x));
  const added = insets(after[0].bs).filter((x) => !insets(before[0].bs).includes(x));
  const lost = insets(before[0].bs).filter((x) => !insets(after[0].bs).includes(x));
  if (lost.length) return `${name} : la bordure de sélection disparaît au focus (${lost.join(', ')})`;
  if (added.length) return `${name} : trait intérieur au focus en plus de l'anneau (${added.join(', ')})`;
  return null;
}

(async () => {
  const b = await chromium.launch();
  const themes = process.env.THEMES ? process.env.THEMES.split(',') : ['light', 'dark'];
  for (const theme of themes)
    for (const name of SCREENS) {
      const s = APP_PAGES.find((p) => p.name === name);
      const r = await appPage(b, s, theme, async (p) => {
        await p.keyboard.press('Shift'); // modalité clavier : :focus-visible
        // L'écran peut finir de se rendre sous la charge : on attend que ses contrôles soient là
        await p
          .waitForFunction(
            () =>
              document.querySelectorAll("input[type='checkbox'], input[type='radio'], [aria-current], button")
                .length > 3,
            null,
            { timeout: 10000 },
          )
          .catch(() => {});
        const n = await p.evaluate(mark);
        const bad = [];
        for (let i = 0; i < n; i++) {
          const d = await p.evaluate(check, i);
          if (d && !bad.includes(d)) bad.push(d);
        }
        return { n, bad };
      });
      ok(
        r.n > 0 && r.bad.length === 0,
        `${name} (${theme}) : ${r.n} contrôles prune ou rose, anneau extérieur au clavier${r.bad.map((x) => `\n    ${x}`).join('')}`,
      );
    }
  // Recette UX du 09/12 : Présentateur (vue toujours sombre) en thème clair, l'anneau de l'onglet choisi prend
  // le prune du thème sombre (#cf86a9), lisible sur le fond #0b0d10
  {
    const color = await appPage(
      b,
      APP_PAGES.find((p) => p.name === 'Présentateur'),
      'light',
      async (p) => {
        await p.keyboard.press('Shift');
        const tab = p.locator(".presenter [role='tab'][aria-selected='true']").first();
        await tab.focus();
        return tab.evaluate((e) => getComputedStyle(e).outlineColor);
      },
    );
    ok(
      color === 'rgb(207, 134, 169)',
      `Présentateur (light) : anneau de l'onglet choisi en #cf86a9 (${color})`,
    );
  }
  // Captures : case cochée, interrupteur activé, primaire, accent, danger, radio et sélection, au focus
  if (SHOTS)
    for (const theme of themes)
      for (const [name, sel, file] of [
        ['Sécurité', "input[type='checkbox']:checked", 'case'],
        ['Sécurité', "input[type='radio']:checked", 'radio'],
        ['Notifications (paramètres)', '.fd-switch input:checked', 'interrupteur'],
        ['Démos', '.fd-btn--primary', 'primaire'],
        ['Démos', "[aria-checked='true'], [aria-pressed='true'], [aria-selected='true']", 'selection'],
        ['Éditeur', '.ed-publish .fd-btn--primary:visible, .ed-publish button:visible', 'publier'],
        ['Présentateur', '.pri', 'suivante'],
      ])
        await appPage(
          b,
          APP_PAGES.find((p) => p.name === name),
          theme,
          async (p) => {
            await p.keyboard.press('Shift');
            const el = p.locator(sel).first();
            await el.focus();
            const box = await el.evaluate((e) => {
              const t = e.matches('.fd-switch input') ? e.nextElementSibling : e;
              const r = t.getBoundingClientRect();
              return { x: r.x, y: r.y, w: r.width, h: r.height };
            });
            await p.screenshot({
              path: `${SHOTS}/anneau-${file}${theme === 'dark' ? '-sombre' : ''}.png`,
              clip: {
                x: Math.max(0, box.x - 24),
                y: Math.max(0, box.y - 16),
                width: box.w + 48,
                height: box.h + 32,
              },
            });
            return [];
          },
        );
  await b.close();
  if (failed) process.exit(1);
})();
