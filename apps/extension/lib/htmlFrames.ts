import { splitSelectors } from './htmlShadow';

/**
 * Copie HTML et cadres (iframes) du MÊME site (lot 17, décision du chef d'orchestre du 24/12).
 *
 * Le nettoyage commun retire tout cadre qui n'est pas une vidéo ou une carte connue : l'éditeur de texte
 * d'un logiciel (TinyMCE), un graphique ou un formulaire qui vivent dans un cadre laissaient un trou dans la
 * copie (4 vrais sites sur 23 aux lots 15 et 16).
 *
 * Un cadre dont le document est lisible d'ici (même site : aucune permission de plus) est donc recopié À
 * PLAT dans la copie fixe : un bloc de la taille du cadre, qui contient le corps de son document. Ses styles
 * sont recopiés, limités à ce bloc par un attribut (`data-fd-frame`). Le contenu importé rejoint la table
 * « nœud vivant → nœud copié » : il passe par la même détection de données personnelles, le même rangement
 * des images et le même nettoyage commun que le reste de la page. Un cadre d'un autre site n'est pas
 * lisible : il reste traité comme avant.
 *
 * Tout ce module lit des nœuds d'une autre fenêtre : `instanceof Element` y est faux, on teste `nodeType`
 * et `tagName`.
 */

/** Adresse absolue (inchangée si elle est illisible). */
const abs = (u: string, base: string) => {
  try {
    return new URL(u, base).href;
  } catch {
    return u;
  }
};

// ───────────────────────── 1. Quels cadres ─────────────────────────

/** Au-delà, le cadre n'est pas recopié (la copie entière est bornée par ailleurs). */
const FRAME_MAX_CHARS = 2_000_000;

/** Document d'un cadre du même site, sinon null (autre site : l'accès est refusé par le navigateur). */
function docOf(frame: HTMLIFrameElement): Document | null {
  try {
    return frame.contentDocument;
  } catch {
    return null;
  }
}

const originOf = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

/** Cadres à recopier : lisibles, affichés, avec un corps, hors interface de l'extension. */
export function flatFrames(doc: Document): Array<{ frame: HTMLIFrameElement; inner: Document }> {
  const out: Array<{ frame: HTMLIFrameElement; inner: Document }> = [];
  for (const frame of doc.querySelectorAll('iframe')) {
    if (frame.closest('[data-fd-ui]')) continue;
    const inner = docOf(frame);
    if (!inner?.body || !inner.documentElement) continue;
    // Cadre qui annonce une adresse : son document doit être celui de ce site. Un cadre d'un autre site qui
    // n'a pas (encore) chargé montre une page vide lisible d'ici : il n'est pas à nous.
    const src = frame.getAttribute('src');
    const target = src ? abs(src, doc.baseURI) : '';
    if (/^https?:/i.test(target) && originOf(target) !== originOf(inner.URL)) continue;
    // Document vide : rien à recopier
    if (!inner.body.childNodes.length) continue;
    const r = frame.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (inner.documentElement.outerHTML.length > FRAME_MAX_CHARS) continue;
    out.push({ frame, inner });
  }
  return out;
}

// ───────────────────────── 2. Styles du cadre, limités à son bloc ─────────────────────────

const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
/** Adresses d'un CSS rendues absolues : la copie les relit ensuite depuis la page, pas depuis le cadre. */
export const absoluteCssUrls = (css: string, base: string) =>
  css.replace(CSS_URL, (whole: string, _q: string, u: string) =>
    /^(data:|#|https?:|blob:)/i.test(u) ? whole : whole.replace(u, () => abs(u, base)),
  );

/**
 * Bloc d'un cadre, avec une priorité renforcée : chaque `:not(#…)` pèse comme un identifiant. Les règles du
 * cadre l'emportent ainsi sur celles de la page, qui s'appliquent aussi à son contenu une fois mis à plat
 * (dans un vrai cadre, elles ne l'atteignent pas).
 */
export const frameBox = (id: string) => `[data-fd-frame="${id}"]:not(#fd-0):not(#fd-1)`;

/**
 * Sélecteur d'une feuille du cadre, réécrit pour la copie à plat. `html` et `:root` deviennent le bloc qui
 * tient lieu de racine (`data-fd-fh`), `body` celui qui tient lieu de corps (`data-fd-fb`) ; tout sélecteur
 * ne vaut que dans le bloc du cadre.
 */
export function scopeFrameSelector(list: string, id: string): string {
  const root = `[data-fd-fh="${id}"]`;
  const body = `[data-fd-fb="${id}"]`;
  return splitSelectors(list)
    .map((sel) => {
      const flat = sel
        .replace(/:root\b/g, root)
        .replace(/(^|[\s>+~(,])html(?=$|[\s>+~.#[:,)])/g, `$1${root}`)
        .replace(/(^|[\s>+~(,])body(?=$|[\s>+~.#[:,)])/g, `$1${body}`);
      return `${frameBox(id)} ${flat}`;
    })
    .join(', ');
}

/**
 * Base d'un cadre mis à plat, en tête de ses styles : les règles de la page sont annulées dans le bloc
 * (`all:revert` rend à chaque élément le style par défaut du navigateur, comme dans un document neuf), et la
 * racine n'hérite de rien (`all:initial`). Les règles du cadre, écrites après avec la même priorité, priment.
 */
export const frameBaseCss = (id: string) =>
  [
    `${frameBox(id)} *{all:revert}`,
    `${frameBox(id)} > [data-fd-fh="${id}"]{all:initial;display:block;min-height:100%}`,
    `${frameBox(id)} [data-fd-fb="${id}"]{display:block;margin:8px}`,
  ].join('\n');

/** `matchMedia` de la fenêtre du cadre : une condition de média s'y évalue (largeur du cadre, pas de la page). */
type Matches = (condition: string) => boolean;

/**
 * Règles d'une feuille du cadre, limitées à son bloc. Une condition de média est tranchée au moment de la
 * copie, dans le cadre : ses règles sont gardées sans condition si elle est vraie, retirées sinon (dans la
 * copie, la condition porterait sur la largeur de la page entière).
 */
export function scopeFrameRules(rules: CSSRuleList, id: string, matches: Matches): string {
  const out: string[] = [];
  for (const r of Array.from(rules)) {
    const text = r.cssText;
    const open = text.indexOf('{');
    const inner = (r as CSSGroupingRule).cssRules as CSSRuleList | undefined;
    const media = (r as CSSMediaRule).media as MediaList | undefined;
    const imported = (r as CSSImportRule).styleSheet as CSSStyleSheet | null | undefined;
    if (/^@import/i.test(text)) {
      if (imported && (!media?.mediaText || matches(media.mediaText)))
        out.push(sheetRules(imported, id, matches));
    } else if ('selectorText' in r && open > 0) {
      out.push(`${scopeFrameSelector((r as CSSStyleRule).selectorText, id)} ${text.slice(open)}`);
    } else if (/^@media/i.test(text) && inner) {
      if (matches(media?.mediaText ?? 'all')) out.push(scopeFrameRules(inner, id, matches));
    } else if (inner && open > 0 && !/^@(keyframes|font-face|page|property|counter-style)/i.test(text)) {
      // @supports, @layer, @container : mêmes règles à l'intérieur
      out.push(`${text.slice(0, open)}{ ${scopeFrameRules(inner, id, matches)} }`);
    } else out.push(text);
  }
  return out.join('\n');
}

/** Règles d'une feuille lisible (ou '' : feuille d'un autre site, relue à part). */
function sheetRules(sheet: CSSStyleSheet, id: string, matches: Matches): string {
  try {
    return absoluteCssUrls(
      scopeFrameRules(sheet.cssRules, id, matches),
      sheet.href ?? sheet.ownerNode?.ownerDocument?.baseURI ?? location.href,
    );
  } catch {
    return '';
  }
}

/**
 * Styles d'un cadre, limités à son bloc. `readCss` relit le texte d'une feuille d'un autre site (illisible
 * par ses règles). En tête, la base d'un document neuf (voir frameBaseCss).
 */
export async function frameCss(
  inner: Document,
  id: string,
  readCss: (href: string) => Promise<string | null>,
): Promise<string> {
  const win = inner.defaultView;
  const matches: Matches = (condition) => {
    try {
      return !!win && win.matchMedia(condition).matches;
    } catch {
      return false;
    }
  };
  const out: string[] = [frameBaseCss(id)];
  for (const sheet of Array.from(inner.styleSheets)) {
    if (sheet.disabled) continue;
    const media = (sheet.media?.mediaText ?? '').trim();
    if (media && !matches(media)) continue;
    let css = sheetRules(sheet, id, matches);
    if (!css && sheet.href) {
      // Feuille d'un autre site : son texte est relu, puis lu comme une feuille pour en limiter les règles
      const text = await readCss(sheet.href);
      if (text) {
        try {
          const parsed = new CSSStyleSheet();
          parsed.replaceSync(text);
          css = absoluteCssUrls(scopeFrameRules(parsed.cssRules, id, matches), sheet.href);
        } catch {
          css = '';
        }
      }
    }
    if (css) out.push(css);
  }
  return out.join('\n');
}

// ───────────────────────── 3. Contenu du cadre, importé dans la copie ─────────────────────────

/** Attributs d'adresse rendus absolus à l'import (la copie les lit ensuite depuis la page). */
const URL_ATTRS = ['src', 'href', 'poster', 'action', 'data'];

/** Recopie les attributs d'un élément du cadre (racine, corps) sur le bloc qui en tient lieu. */
function copyAttributes(from: Element, to: Element): void {
  for (const a of Array.from(from.attributes)) {
    // Gestionnaires d'événements : jamais recopiés (le nettoyage commun les retirerait de toute façon)
    if (/^on/i.test(a.name)) continue;
    try {
      to.setAttribute(a.name, a.value);
    } catch {
      /* nom d'attribut refusé : ignoré */
    }
  }
}

/** Couleur de fond qui couvre la fenêtre du cadre : celle de sa racine, sinon celle de son corps. */
function canvasColor(inner: Document): string {
  const win = inner.defaultView;
  if (!win) return '';
  for (const el of [inner.documentElement, inner.body]) {
    const color = win.getComputedStyle(el).backgroundColor;
    if (color && color !== 'transparent' && !/^rgba\(0, 0, 0, 0\)$/.test(color)) return color;
  }
  return '';
}

export interface FlatFrame {
  frame: HTMLIFrameElement;
  inner: Document;
  /** Bloc qui remplace le cadre dans la copie. */
  box: HTMLElement;
  /** Corps importé (enfants du corps du cadre). */
  body: HTMLElement;
  id: string;
}

/**
 * Remplace, dans la copie, chaque cadre lisible par un bloc de sa taille qui contient le corps importé de
 * son document. `map` (nœud vivant → nœud copié) reçoit les nœuds du cadre : la suite de la copie (données
 * personnelles, images, canevas) les traite comme ceux de la page.
 */
export function importFrames(doc: Document, map: Map<Node, Node>): FlatFrame[] {
  const out: FlatFrame[] = [];
  for (const { frame, inner } of flatFrames(doc)) {
    const copy = map.get(frame) as Element | undefined;
    if (!copy?.parentNode) continue;
    const id = String(out.length + 1);
    const box = doc.createElement('div');
    // Classes et identifiant du cadre : les règles de la page qui le placent continuent de valoir
    if (frame.className) box.className = frame.className;
    if (frame.id) box.id = frame.id;
    box.setAttribute('data-fd-frame', id);
    const cs = getComputedStyle(frame);
    const r = frame.getBoundingClientRect();
    box.setAttribute(
      'style',
      [
        frame.getAttribute('style') ?? '',
        `display:${cs.display === 'inline' ? 'inline-block' : cs.display}`,
        `width:${Math.round(r.width)}px`,
        `height:${Math.round(r.height)}px`,
        'box-sizing:border-box',
        `border:${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
        `vertical-align:${cs.verticalAlign}`,
        // Le bloc tient lieu de fenêtre du cadre : il coupe ce qui dépasse et porte les éléments « fixed »
        'overflow:auto',
        'contain:layout paint',
        // Dans un document, le fond de la racine (ou du corps) couvre toute la fenêtre : le bloc le reprend
        canvasColor(inner) ? `background-color:${canvasColor(inner)}` : '',
      ]
        .filter(Boolean)
        .join(';'),
    );
    const root = doc.createElement('div');
    copyAttributes(inner.documentElement, root);
    root.setAttribute('data-fd-fh', id);
    const body = doc.importNode(inner.body, true) as HTMLElement;
    const bodyBox = doc.createElement('div');
    copyAttributes(inner.body, bodyBox);
    bodyBox.setAttribute('data-fd-fb', id);
    // Table vivant → copie, dans l'ordre du document (l'import garde l'ordre des nœuds)
    const a = inner.createTreeWalker(inner.body, NodeFilter.SHOW_ALL);
    const b = doc.createTreeWalker(body, NodeFilter.SHOW_ALL);
    for (let x = a.nextNode(), y = b.nextNode(); x && y; x = a.nextNode(), y = b.nextNode()) map.set(x, y);
    while (body.firstChild) bodyBox.appendChild(body.firstChild);
    map.set(inner.body, bodyBox);
    // Adresses relatives : résolues contre l'adresse du cadre, pas celle de la page
    const base = inner.baseURI;
    for (const [liveNode, copyNode] of map) {
      if (copyNode.nodeType !== 1 || liveNode.ownerDocument !== inner) continue;
      const el = copyNode as Element;
      for (const name of URL_ATTRS) {
        const v = el.getAttribute(name);
        if (v && !/^(data:|#|blob:|javascript:|mailto:|tel:)/i.test(v)) el.setAttribute(name, abs(v, base));
      }
      const style = el.getAttribute('style');
      if (style && style.includes('url(')) el.setAttribute('style', absoluteCssUrls(style, base));
      el.removeAttribute('srcset');
    }
    // Feuilles et scripts du cadre : ses styles sont recopiés à part (limités au bloc), ses scripts jamais
    for (const el of Array.from(bodyBox.querySelectorAll('style, link, script, base'))) el.remove();
    root.appendChild(bodyBox);
    box.appendChild(root);
    copy.replaceWith(box);
    out.push({ frame, inner, box, body: bodyBox, id });
  }
  return out;
}
