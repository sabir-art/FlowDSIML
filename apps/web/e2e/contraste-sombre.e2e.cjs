/**
 * r109 C3 : thème sombre, sur les pages de l'app auditées par a11y.e2e.cjs (axe y contrôle déjà les contrastes AA).
 *  - aucune bordure de champ plus sombre que --fd-color-border-field ;
 *  - tout texte gris (secondaire ou discret) à 4,5:1 au moins sur son fond réel, opacités comprises (3:1 en grand).
 * Hors contrôle : éléments désactivés ou décoratifs (aria-hidden), textes fictifs des champs, textes colorés.
 * Données fictives. Usage : node e2e/contraste-sombre.e2e.cjs [filtre…]
 */
const { chromium } = require('playwright');
const { APP_PAGES, appPage } = require('./a11y.e2e.cjs');

function measure() {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  /** Couleur CSS quelconque → [r, g, b, a]. */
  const rgba = (c) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = c;
    canvas.fillRect(0, 0, 1, 1);
    const d = canvas.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3]));
  const lum = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const token = (n) => rgba(getComputedStyle(document.documentElement).getPropertyValue(n).trim());
  const visible = (el) =>
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getClientRects().length > 0;
  const off = (el) => !!el.closest(':disabled, [aria-disabled="true"], [aria-hidden="true"], [inert]');
  /** Fond opaque derrière un élément ; null si une image s'y trouve. */
  const behind = (el) => {
    const stack = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== 'none') return null;
      const c = rgba(cs.backgroundColor);
      if (c[3] > 0) stack.push(c);
      if (c[3] === 1) break;
    }
    return stack.reverse().reduce((b, f) => over(f, b), [0, 0, 0]);
  };
  const name = (el) =>
    `${el.tagName.toLowerCase()}${[...el.classList].map((c) => `.${c}`).join('')}${el.id ? `#${el.id}` : ''}`;
  const out = [];
  const EPS = 0.002;

  // ===== Bordures des champs =====
  const minBorder = lum(token('--fd-color-border-field'));
  let fields = 0;
  const SEL =
    'input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=color], [type=hidden]), textarea, select, [role=combobox]';
  for (const el of document.querySelectorAll(SEL)) {
    if (!visible(el) || off(el)) continue;
    // Champ sans bordure propre : celle de son cadre immédiat (recherche, champ à préfixe)
    let box = null;
    for (let i = 0, e = el; i < 3 && e; i++, e = e.parentElement) {
      if (e.getBoundingClientRect().height > el.getBoundingClientRect().height + 24) break;
      const c = getComputedStyle(e);
      if (
        parseFloat(c.borderLeftWidth) > 0 &&
        parseFloat(c.borderBottomWidth) > 0 &&
        rgba(c.borderBottomColor)[3] > 0
      ) {
        box = e;
        break;
      }
    }
    // Champ plein sans filet (inspecteur) : rien à mesurer
    if (!box) continue;
    const cs = getComputedStyle(box);
    const bg = behind(box);
    if (!bg) continue;
    fields += 1;
    const c = over(rgba(cs.borderBottomColor), bg);
    if (lum(c) < minBorder - EPS)
      out.push({ kind: 'bordure', el: name(box), v: c.map(Math.round).join(',') });
  }

  // ===== Textes gris : contraste avec leur fond réel =====
  let texts = 0;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement;
    if (!walk.currentNode.textContent.trim() || seen.has(el)) continue;
    seen.add(el);
    if (el.closest('svg, option, iframe') || !visible(el) || off(el)) continue;
    if (el.closest('.sr-only, .visually-hidden')) continue;
    const bg = behind(el);
    if (!bg) continue;
    texts += 1;
    let c = over(rgba(getComputedStyle(el).color), bg);
    for (let e = el; e; e = e.parentElement) c = over([...c, Number(getComputedStyle(e).opacity)], bg);
    if (Math.max(...c) - Math.min(...c) > 40) continue; // texte coloré (lien, alerte) : axe le contrôle
    const [hi, lo] = [lum(c), lum(bg)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const px = parseFloat(getComputedStyle(el).fontSize);
    const large = px >= 24 || (px >= 18.66 && Number(getComputedStyle(el).fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5))
      out.push({
        kind: 'texte',
        el: name(el),
        v: `${ratio.toFixed(2)}:1 (${c.map(Math.round).join(',')} sur ${bg.map(Math.round).join(',')}) « ${el.textContent.trim().slice(0, 40)} »`,
      });
  }
  return { out, fields, texts };
}

(async () => {
  const only = process.argv.slice(2);
  const b = await chromium.launch();
  const total = { bordure: 0, texte: 0, fields: 0, texts: 0 };
  const pages = APP_PAGES.filter(
    (s) => !only.length || only.some((o) => s.name.toLowerCase().includes(o.toLowerCase())),
  );
  // Quatre pages à la fois : chacune passe l'essentiel de son temps à attendre
  const queue = [...pages];
  const work = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) await one(s);
  };
  const one = async (s) => {
    try {
      const m = await appPage(b, s, 'dark', async (p) => {
        // Une fenêtre en cours d'ouverture est encore translucide : on attend la fin des animations. La mesure se
        // fait dans le même appel : entre deux appels, une couleur peut se remettre à changer (données qui arrivent)
        const fini = await p.waitForFunction(
          `document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity) && (${measure})()`,
        );
        return fini.jsonValue();
      });
      total.fields += m.fields;
      total.texts += m.texts;
      for (const x of m.out) total[x.kind] += 1;
      console.log(
        `${m.out.length ? 'NOT OK' : 'ok'} - ${s.name} : ${m.fields} champ(s), ${m.texts} texte(s)`,
      );
      for (const x of m.out) console.log(`    ${x.kind} ${x.el} ${x.v}`);
      if (m.out.length) process.exitCode = 1;
    } catch (e) {
      console.log(`NOT OK - ${s.name} : mesure impossible (${e.message.split('\n')[0]})`);
      process.exitCode = 1;
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  await b.close();
  console.log(
    `\n${total.bordure} bordure(s) sur ${total.fields} champs, ${total.texte} texte(s) sur ${total.texts} (${pages.length} pages)`,
  );
})();
