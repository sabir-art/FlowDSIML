import { freezeFormState } from './htmlFormState';
import { freezeScroll, pageScroll } from './htmlScroll';
import { MISSING_CSS, markMissing } from './missingImage';
import { cloneFlat, shadowRoots } from './htmlShadow';
import { frameCss, importFrames } from './htmlFrames';
import type { LiveRaw } from './liveCapture';
import { frameImage, videoFrames } from './videoFrames';
import { isVisible, openMenu, screenName } from './screenChange';
import { hotspotRect, type RelRect } from './geometry';
import {
  type HtmlRemovedItem,
  type HtmlSecurityCounts,
  HTML_MAX_BYTES,
  collectRemoved,
  maskExcerpt,
  piiItem,
  neutralText,
  neutralizeText,
  sanitizeCss,
  sanitizeDom,
  stableSelector,
  type SelectorMemo,
} from '@flowdsiml/core';
import { PII_ATTR, type PiiOriginal } from './htmlKeep';
import { hideWidget, thirdPartyScriptSites, thirdPartyWidgets } from './htmlWidgets';
import { scanNodes } from './scan';
import { linkLabel } from './labelText';
import { markBackdrops } from './liveFrames';

/**
 * A8 (L20) : capture HTML de la page courante, dans la page (script de contenu). Copie du DOM
 * rendu, styles et images intégrés (fichier unique), données repérées remplacées dans la source
 * (« Xxxxxx Xxxxxx ») et floutées, puis assainie. Rien n'est envoyé ici.
 */
export interface HtmlCapture {
  /** Sandbox v2 (étape 3) : enregistrement vivant brut, données personnelles remplacées à l'envoi. */
  live?: LiveRaw;
  html: string;
  bytes: number;
  tooBig: boolean;
  /** 0.4.31 : l'enregistrement vivant de cette page a été abandonné pour son poids : elle part en copie fixe. */
  liveHeavy?: boolean;
  title: string;
  /** L60 : nom lisible de l'écran copié (titre principal, puis l'onglet choisi s'il y en a un). */
  heading?: string;
  url: string;
  viewport: { w: number; h: number };
  /** 0.4.34 : images de la page qui n'ont pas pu être copiées (trop lentes, refusées) ; zones neutres dans la copie. */
  missingImages?: number;
  /** 0.4.31 : défilement de la page au moment de la copie (absent si elle est en haut) ; le lecteur le repose. */
  scroll?: { x: number; y: number };
  /** Liens de la page (sélecteur stable, href absolu, libellé) : liaison du Sandbox. */
  links: Array<{ sel: string; href: string; label: string }>;
  /** Éléments dont le texte a été remplacé et flouté. */
  blurred: number;
  /** Graphiques canvas convertis en image (non modifiables comme du texte). */
  canvases: number;
  /** L49 §3 : rapport d'analyse (ce qui a été retiré ou neutralisé sur la page d'origine). */
  security: HtmlSecurityCounts;
  /**
   * EXT-02 §2 : éléments retirés ou remplacés, un par un, classés par raison (écran de vérification).
   * Absent des pages capturées avant la version 0.2.
   */
  removed?: HtmlRemovedItem[];
  /**
   * EXT-02 §2.3 : texte d'origine des données remplacées, par identifiant de `removed`. Gardé dans le
   * navigateur pour « Garder » ; jamais affiché, jamais envoyé avec la page.
   */
  piiOriginals?: Record<string, PiiOriginal>;
  /**
   * En-tête de la colonne de tableau d'où vient chaque donnée repérée (par identifiant), quand il y en a un. Sert à
   * l'écran de vérification, pour proposer une seule ligne par colonne ; jamais envoyé.
   */
  piiColumns?: Record<string, string>;
  /**
   * Gêne lot B : menu ouvert pendant la copie, et l'élément qui l'a ouvert (survolé ou déplié). La page
   * précédente, même page menu fermé, est reliée d'office à cet état par cet élément.
   */
  menu?: { sel: string; label: string; rect: RelRect };
}

/** Récupère une ressource (image → data: WebP, police → data:, CSS → texte) par le service. */
export type FetchAsset = (url: string, kind: 'image' | 'font' | 'css') => Promise<string | null>;

const BLUR = 'filter:blur(6px)!important';

/** Associe chaque nœud vivant à son clone (cloneNode conserve l'ordre). */
function mapClone(live: Node, clone: Node): Map<Node, Node> {
  const m = new Map<Node, Node>();
  const a = document.createTreeWalker(live, NodeFilter.SHOW_ALL);
  const b = document.createTreeWalker(clone, NodeFilter.SHOW_ALL);
  m.set(live, clone);
  for (let x = a.nextNode(), y = b.nextNode(); x && y; x = a.nextNode(), y = b.nextNode()) m.set(x, y);
  return m;
}

const abs = (u: string, base: string) => {
  try {
    return new URL(u, base).href;
  } catch {
    return '';
  }
};

/** Lectures menées de front : images et polices d'une feuille de style, images de la page. */
const CSS_FETCH_POOL = 12;
const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;

/**
 * Remplace les url(...) d'un CSS par des data: (images et polices).
 * Lot 16 (D18) : les adresses sont lues par douze à la fois, puis remplacées en une passe. Lues une à une,
 * les 746 icônes et polices référencées par la feuille d'un site de l'État (DSFR) prenaient plus d'une
 * minute, pendant laquelle la barre restait sur « Capture de la page… ».
 */
async function inlineCssUrls(css: string, base: string, fetchAsset: FetchAsset, budget: { left: number }) {
  const urls = new Set<string>();
  for (const m of css.matchAll(CSS_URL))
    if (m[2] && !m[2].startsWith('data:') && !m[2].startsWith('#')) urls.add(m[2]);
  if (!urls.size) return css;
  const got = new Map<string, string>();
  const todo = [...urls];
  const worker = async () => {
    for (let u = todo.shift(); u !== undefined; u = todo.shift()) {
      const full = abs(u, base);
      // Adresse illisible, ou place épuisée dans la copie : l'adresse est retirée
      if (!/^https?:/.test(full) || budget.left <= 0) {
        got.set(u, '');
        continue;
      }
      const kind = /\.(woff2?|ttf|otf|eot)(\?|#|$)/i.test(full) ? 'font' : 'image';
      const data = await fetchAsset(full, kind);
      budget.left -= data?.length ?? 0;
      got.set(u, data ?? '');
    }
  };
  await Promise.all(Array.from({ length: Math.min(CSS_FETCH_POOL, todo.length) }, worker));
  return css.replace(CSS_URL, (whole: string, _q: string, u: string) =>
    got.has(u) ? whole.replace(u, () => got.get(u) ?? '') : whole,
  );
}

async function collectCss(
  fetchAsset: FetchAsset,
  budget: { left: number },
  /** Styles des arbres cachés des composants, déjà limités à leur composant. */
  extra = '',
): Promise<string> {
  const out: string[] = [];
  const read = async (sheet: CSSStyleSheet, base: string): Promise<string> => {
    let rules: CSSRuleList | null = null;
    try {
      rules = sheet.cssRules;
    } catch {
      rules = null;
    }
    if (!rules) {
      const text = sheet.href ? await fetchAsset(sheet.href, 'css') : null;
      return text ? inlineCssUrls(text, sheet.href ?? base, fetchAsset, budget) : '';
    }
    const parts: string[] = [];
    for (const r of [...rules]) {
      if (r instanceof CSSImportRule && r.styleSheet)
        parts.push(await scoped(r.styleSheet, r.href ? abs(r.href, base) : base, r.media?.mediaText ?? ''));
      else parts.push(r.cssText);
    }
    return inlineCssUrls(parts.join('\n'), sheet.href ?? base, fetchAsset, budget);
  };
  /**
   * Lot 16 (D17) : une feuille réservée à un média (`media="print"` sur le lien, sur la balise style ou sur
   * l'@import) garde sa condition dans la copie. Toutes les feuilles sont rangées dans une seule : sans
   * cela, la feuille d'impression du site s'appliquait à l'écran (en-tête, boutons et panneaux masqués).
   */
  const scoped = async (sheet: CSSStyleSheet, base: string, own = ''): Promise<string> => {
    const css = await read(sheet, base);
    // `own` : condition écrite sur la règle @import (selon la version de Chrome, la feuille importée ne la
    // porte pas elle-même)
    const media = (own || sheet.media?.mediaText || '').trim();
    return css && media && media.toLowerCase() !== 'all' ? `@media ${media} {\n${css}\n}` : css;
  };
  for (const sheet of [...document.styleSheets]) {
    const owner = sheet.ownerNode as Element | null;
    if (owner?.closest('[data-fd-ui]')) continue;
    if (sheet.disabled) continue;
    out.push(await scoped(sheet, location.href));
  }
  if (extra) out.push(await inlineCssUrls(extra, location.href, fetchAsset, budget));
  return sanitizeCss(out.join('\n'));
}

export async function captureHtml(
  fetchAsset: FetchAsset,
  opts: {
    shot?: () => Promise<string | null>;
    /** L20 : cadres du même site recopiés dans la copie (élément, numéro de leur bloc, leurs styles). */
    onFrames?: (frames: Array<{ frame: HTMLIFrameElement; id: string; css: string }>) => void;
  } = {},
): Promise<HtmlCapture> {
  const live = document.documentElement;
  // r081 : image fixe de chaque vidéo, avant le clonage (lue directement, ou découpée dans une capture)
  const videos = [...document.querySelectorAll('video')].filter((v) => !v.closest('[data-fd-ui]'));
  const frames = await videoFrames(videos, opts.shot);
  // Arbres cachés des composants : leur texte est copié aussi, donc lu aussi par la détection
  const roots = shadowRoots(document);
  const detections = [...scanNodes(document.body), ...roots.flatMap((r) => scanNodes(r))];
  // Canvas : image de l'état affiché (si lisible), avant le clonage
  const canvasData = new Map<HTMLCanvasElement, string>();
  for (const c of [...document.querySelectorAll('canvas')]) {
    try {
      canvasData.set(c, c.toDataURL('image/webp', 0.85));
    } catch {
      /* canvas « tainted » : laissé vide */
    }
  }

  // Lot 15 (D14) : l'adresse, le titre et le nom de l'écran sont lus au moment du clonage. La suite (images
  // et styles à ranger dans la copie) peut durer plusieurs secondes : si la personne change d'écran
  // entre-temps, la copie gardait le contenu de l'écran d'avant avec le titre et l'adresse du suivant.
  const at = {
    title: document.title.slice(0, 200),
    heading: screenName(document).slice(0, 200),
    menu: menuOf(),
    url: location.href.slice(0, 2000),
    viewport: { w: innerWidth, h: innerHeight },
    scroll: pageScroll(scrollX, scrollY),
  };
  // Composants à shadow DOM : la copie reprend ce qui est AFFICHÉ (arbres cachés mis à plat, menu replié
  // gardé caché). Sans composant, copie ordinaire.
  let clone: HTMLElement;
  let map: Map<Node, Node>;
  let shadowCss = '';
  if (roots.length) {
    const flat = cloneFlat(live);
    clone = flat.clone as HTMLElement;
    map = flat.map;
    shadowCss = flat.css;
  } else {
    clone = live.cloneNode(true) as HTMLElement;
    map = mapClone(live, clone);
  }
  // Vidéos de fond (§9) : lues sur la page affichée, signalées sur la copie seulement, avant le nettoyage
  markBackdrops(document, location.href, map);
  // Lot 17 : cadres du même site recopiés à plat dans la copie. Leur contenu rejoint la table des nœuds :
  // il passe par la même détection de données personnelles, les mêmes images et le même nettoyage.
  const flat = importFrames(document, map);
  for (const f of flat) {
    try {
      detections.push(...scanNodes(f.inner.body));
    } catch {
      /* cadre devenu illisible pendant la copie : son contenu reste sans détection propre */
    }
    for (const c of Array.from(f.inner.querySelectorAll('canvas'))) {
      try {
        canvasData.set(c, c.toDataURL('image/webp', 0.85));
      } catch {
        /* canvas « tainted » : laissé vide */
      }
    }
  }
  // Styles des cadres, limités à leur bloc : lus tout de suite, avant que la page ne change
  const frameStyles = Promise.all(
    flat.map((f) => frameCss(f.inner, f.id, (href) => fetchAsset(href, 'css')).catch(() => '')),
  );
  // Cases, boutons radio, listes : l'état affiché, pas seulement les attributs d'origine
  freezeFormState(map);
  // L21 : position des zones internes défilées (grille d'agenda, corps de tableau), reposée par le lecteur
  freezeScroll(map);

  // Données repérées : texte remplacé dans la source et flou
  const blurredEls = new Set<Element>();
  let piiReplaced = 0;
  // Liste de vérification : valeur masquée et type, jamais la valeur réelle. Le texte d'origine est mis
  // de côté (piiOriginals) pour « Garder », et l'élément porteur est marqué
  const piiList: Array<{ masked: string; type: (typeof detections)[number]['type'] }> = [];
  const piiOriginals: Record<string, PiiOriginal> = {};
  const piiColumns: Record<string, string> = {};
  const mark = (el: Element, id: string) =>
    el.setAttribute(PII_ATTR, `${el.getAttribute(PII_ATTR) ?? ''} ${id}`.trim());
  for (const d of detections) {
    const el = map.get(d.el) as HTMLElement | undefined;
    if (d.node && d.start !== undefined && d.end !== undefined) {
      const t = map.get(d.node) as Text | undefined;
      if (t) {
        const original = t.data.slice(d.start, d.end);
        const masked = neutralText(original);
        t.data = t.data.slice(0, d.start) + masked + t.data.slice(d.end);
        piiReplaced++;
        const id = `p${piiList.push({ masked: maskExcerpt(d.type, original), type: d.type })}`;
        const host = el ?? t.parentElement;
        if (host) {
          // Place de l'extrait : rang de son nœud texte dans l'élément, et position dans ce nœud
          let node = -1;
          const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(), k = 0; n; n = w.nextNode(), k++) if (n === t) node = k;
          piiOriginals[id] = { masked, original, node, start: d.start };
          if (d.column) piiColumns[id] = d.column;
          mark(host, id);
        }
      }
    }
    if (!el) continue;
    if (!d.node) {
      const texts: string[] = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) texts.push(n.nodeValue ?? '');
      const value = el.getAttribute('value') ?? undefined;
      neutralizeText(el);
      piiReplaced++;
      const id = `p${piiList.push({ masked: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), type: d.type })}`;
      piiOriginals[id] = { texts, value };
      mark(el, id);
    }
    // Le nom de colonne ou la libellé ne sont pas floutés : seulement l'élément porteur
    el.setAttribute('style', `${el.getAttribute('style') ?? ''};${BLUR}`);
    el.setAttribute('data-fd-blurred', '');
    blurredEls.add(el);
  }
  // Ce texte ne doit jamais rester : les attributs title/alt des éléments floutés aussi
  for (const el of blurredEls)
    for (const a of ['title', 'alt', 'aria-label'])
      if (el.hasAttribute(a)) el.setAttribute(a, neutralText(el.getAttribute(a) ?? ''));

  // Liens de la page : sélecteur calculé sur la page, libellé lu dans la copie (déjà neutralisée)
  const linkLabelOf = (copy: Element | undefined) => (copy ? linkLabel(copy) : '');
  const links: HtmlCapture['links'] = [];
  // Lien de la copie → son sélecteur sur la page (pour « Garder » un lien externe)
  const linkOf = new Map<Element, { sel: string; href: string }>();
  // 0.4.28 : la page ne change pas pendant cette boucle ; les tests d'unicité déjà faits sont gardés (un test
  // par lien parcourait tout le document : 6 s pour les 8 000 liens d'une grande page)
  const memo: SelectorMemo = new Map();
  for (const a of [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]) {
    if (a.closest('[data-fd-ui]')) continue;
    // Pages liées B : un lien e-mail compte parmi les liens ignorés, sans jamais garder l'adresse
    if (/^mailto:/i.test(a.href)) {
      const label = linkLabelOf(map.get(a) as Element | undefined);
      links.push({ sel: stableSelector(a, memo), href: 'mailto:', label: label.slice(0, 120) });
      continue;
    }
    if (!/^https?:/.test(a.href)) continue;
    const label = linkLabelOf(map.get(a) as Element | undefined);
    const sel = stableSelector(a, memo);
    links.push({ sel, href: a.href, label: label.slice(0, 120) });
    const copy = map.get(a) as Element | undefined;
    if (copy) linkOf.set(copy, { sel, href: a.href });
  }

  // Lot B : ajouts de scripts d'un autre site (discussion, cookies, aide), masqués et listés pour « Garder »
  const widgetItems = await markWidgets(map);

  // Interface de l'extension retirée
  for (const el of [...clone.querySelectorAll('[data-fd-ui]')]) el.remove();

  // Canvas → image
  let canvases = 0;
  for (const [c, data] of canvasData) {
    const el = map.get(c) as HTMLElement | undefined;
    if (!el?.parentNode) continue;
    const img = document.createElement('img');
    img.src = data;
    img.alt = c.getAttribute('aria-label') ?? '';
    img.width = c.width;
    img.height = c.height;
    img.setAttribute('style', c.getAttribute('style') ?? '');
    img.className = c.className;
    img.setAttribute('data-fd-canvas', '');
    el.replaceWith(img);
    canvases++;
  }

  // Images : data: WebP (srcset et <source> retirés, l'image affichée est gardée)
  const budget = { left: HTML_MAX_BYTES };
  // r081 : vidéo → image fixe (image en cours ou découpée, sinon son affiche) ; sans image, retirée plus bas
  for (const v of videos) {
    const el = map.get(v) as Element | undefined;
    if (!el?.parentNode) continue;
    let src = frames.get(v) ?? null;
    const poster = v.getAttribute('poster');
    if (!src && poster && budget.left > 0) {
      const u = new URL(poster, location.href).href;
      src = /^https?:/.test(u) ? await fetchAsset(u, 'image') : null;
    }
    if (!src) continue;
    budget.left -= src.length;
    el.replaceWith(frameImage(el, v, src));
  }
  // Images de la page, arbres cachés compris (toutes passent en data:, la copie ne lit rien sur le réseau)
  const imgs = [
    ...(roots.length
      ? [...map.keys()].filter((n): n is HTMLImageElement => n instanceof HTMLImageElement)
      : [...document.querySelectorAll('img')]),
    // Images des cadres recopiés (d'une autre fenêtre : relevées à part)
    ...flat.flatMap((f) => Array.from(f.inner.querySelectorAll('img'))),
  ];
  // L'adresse affichée de chaque image est relevée tout de suite ; les images sont ensuite lues de front
  // (lot 17 : une à une, les 129 images d'une page d'actualité retenaient la copie 17 s)
  const wanted: Array<{ el: HTMLImageElement; src: string }> = [];
  for (const img of imgs) {
    const el = map.get(img) as HTMLImageElement | undefined;
    if (!el || el.hasAttribute('data-fd-canvas')) continue;
    el.removeAttribute('srcset');
    el.removeAttribute('sizes');
    el.removeAttribute('loading');
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('data:')) continue;
    wanted.push({ el, src });
  }
  let missingImages = 0;
  const nextImage = async () => {
    for (let w = wanted.shift(); w; w = wanted.shift()) {
      const data = budget.left > 0 && /^https?:/.test(w.src) ? await fetchAsset(w.src, 'image') : null;
      budget.left -= data?.length ?? 0;
      if (data) w.el.setAttribute('src', data);
      else {
        // 0.4.34 : image non copiée. Elle garde sa place (texte de remplacement, taille, styles) et devient une
        // zone neutre, jamais une image cassée
        markMissing(w.el);
        missingImages++;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CSS_FETCH_POOL, wanted.length) }, nextImage));
  for (const s of [...clone.querySelectorAll('picture source, video, audio')]) s.remove();
  // Styles en ligne avec url(...)
  for (const el of [...clone.querySelectorAll<HTMLElement>('[style*="url("]')])
    el.setAttribute(
      'style',
      await inlineCssUrls(el.getAttribute('style') ?? '', location.href, fetchAsset, budget),
    );

  // Feuilles de style → un seul <style>
  const styles = await frameStyles;
  opts.onFrames?.(flat.map((f, i) => ({ frame: f.frame, id: f.id, css: sanitizeCss(styles[i] ?? '') })));
  const css = await collectCss(fetchAsset, budget, [shadowCss, ...styles].filter(Boolean).join('\n'));
  for (const s of [...clone.querySelectorAll('style, link')]) s.remove();
  const head =
    clone.querySelector('head') ?? clone.insertBefore(document.createElement('head'), clone.firstChild);
  const style = document.createElement('style');
  style.textContent = missingImages ? `${css}\n${MISSING_CSS}` : css;
  head.appendChild(style);
  for (const m of [...head.querySelectorAll('meta[charset]')]) m.remove();
  const meta = document.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  head.insertBefore(meta, head.firstChild);

  // Liens : absolus (liaison du Sandbox), jamais suivis dans le lecteur
  for (const a of [...clone.querySelectorAll<HTMLAnchorElement>('a[href]')]) {
    const full = abs(a.getAttribute('href') ?? '', location.href);
    if (full) a.setAttribute('href', full);
    a.removeAttribute('target');
  }

  // Liste détaillée, relevée avant l'assainissement (qui retire ces éléments de la copie)
  const removed = [
    ...collectRemoved(clone, location.href, (el) => linkOf.get(el)),
    ...piiList.map((p, i) => piiItem(i, p.masked, p.type)),
    ...widgetItems,
  ];
  const security = { ...sanitizeDom(clone, location.href), piiReplaced };
  const html = `<!doctype html>\n${clone.outerHTML}`;
  const bytes = new TextEncoder().encode(html).length;
  return {
    html,
    bytes,
    tooBig: bytes > HTML_MAX_BYTES,
    ...(missingImages ? { missingImages } : {}),
    ...at,
    links,
    blurred: blurredEls.size,
    canvases,
    security,
    removed,
    piiOriginals,
    ...(Object.keys(piiColumns).length ? { piiColumns } : {}),
  };
}

/** Gêne lot B : élément qui a ouvert le menu affiché, s'il y en a un. */
function menuOf(): HtmlCapture['menu'] {
  const m = openMenu(document);
  if (!m) return undefined;
  const r = m.el.getBoundingClientRect();
  const box = { left: r.left, top: r.top, width: r.width, height: r.height };
  const center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return {
    sel: stableSelector(m.el),
    label: m.label,
    rect: hotspotRect(center, box, { width: innerWidth, height: innerHeight }),
  };
}

/**
 * D16 : adresse du document tel qu'il a été chargé. Dans une application à page unique, la route courante
 * (location.href) n'est souvent pas servie par le site (404, ou une autre page) : la source à rejouer est celle
 * du document chargé, la route restant l'adresse de la page à la lecture.
 */
export function documentUrl(): string {
  const nav = performance.getEntriesByType('navigation')[0];
  return nav && /^https?:/.test(nav.name) ? nav.name : location.href;
}

/** Source de la page telle que le serveur l'a envoyée (cache du navigateur d'abord), 2 s au plus. */
export async function pageSource(url: string = location.href): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2000);
  try {
    const r = await fetch(url, {
      cache: 'force-cache',
      credentials: 'include',
      signal: ctl.signal,
    });
    return r.ok && /html/.test(r.headers.get('content-type') ?? '') ? await r.text() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Lot B : éléments ajoutés par un script d'un autre site, masqués et marqués dans la copie. Sans source
 * lisible, rien n'est retiré (prudence). Le nom affiché est lu dans la copie, déjà neutralisée.
 */
async function markWidgets(map: Map<Node, Node>): Promise<HtmlRemovedItem[]> {
  const sites = thirdPartyScriptSites(document, location.href);
  if (!sites.length) return [];
  const source = await pageSource();
  if (!source) return [];
  const found = thirdPartyWidgets(
    document,
    location.href,
    source,
    { width: innerWidth, height: innerHeight },
    (el) => {
      const r = el.getBoundingClientRect();
      return {
        position: getComputedStyle(el).position,
        box: { width: r.width, height: r.height },
        visible: isVisible(el),
      };
    },
  );
  const out: HtmlRemovedItem[] = [];
  for (const el of found) {
    const copy = map.get(el) as Element | undefined;
    if (!copy) continue;
    const id = `w${out.length + 1}`;
    hideWidget(copy, id);
    const name = (copy.getAttribute('aria-label') ?? copy.textContent ?? '').replace(/\s+/g, ' ').trim();
    out.push({
      id,
      group: 'pageScripts',
      reason: 'widgetThirdParty',
      keepable: true,
      name: name.length > 60 ? `${name.slice(0, 59)}…` : name,
      source: sites.length === 1 ? sites[0]! : '',
    });
  }
  return out;
}
