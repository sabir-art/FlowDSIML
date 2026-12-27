import { TRANSPARENT_GIF, neutralText, neutralizeText, type HtmlOp } from './htmlOps';

/**
 * Publication d'une page HTML : les modifications de l'auteur sont appliquées au fichier publié, pas seulement à
 * l'affichage. Les opérations restent dans le manifeste (le lecteur les rejoue : flou visible, texte et variables) ;
 * elles retrouvent leurs éléments, car aucun n'est retiré ni déplacé : il est vidé sur place.
 *
 * Sections : 1. contenus masqués ou remplacés · 2. images · 3. éléments · 4. page · 5. valeurs d'origine ·
 * 6. titre et descriptions.
 */

// ───────────────────────── 1. Contenus masqués ou remplacés ─────────────────────────

/**
 * Opérations après lesquelles un contenu d'origine ne doit plus se lire : appliquées au fichier publié, et la page est
 * montrée en copie fixe, jamais en vivant (son enregistrement porte encore l'original). Même liste que publish_demo
 * (private.html_ops_masked) et open-demo.
 */
const MASKS: readonly string[] = ['blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart'];
export const hasHtmlMask = (ops: ReadonlyArray<{ op: string }> | null | undefined) =>
  !!ops?.some((o) => MASKS.includes(o.op));

// ───────────────────────── 2. Images ─────────────────────────

/** Rend l'image de même taille : illisible (flou) ou vide. Fourni par l'app (canvas) ; null : image illisible. */
export type RedrawImage = (src: string, how: 'blur' | 'blank') => Promise<string | null>;

const DATA_URL = /url\(\s*(["']?)(data:[^"')]+)\1\s*\)/gi;
const noUrls = (css: string) => css.replace(/url\([^)]*\)/gi, 'none');

async function redraw(img: Element, how: 'blur' | 'blank', make: RedrawImage) {
  const src = img.getAttribute('src');
  img.removeAttribute('srcset');
  if (!src) return;
  img.setAttribute('src', (await make(src, how).catch(() => null)) ?? TRANSPARENT_GIF);
}

/** Images de fond posées par une feuille de style de la page sur un élément masqué : retirées de la feuille. */
function dropBackgrounds(doc: Document, masked: ReadonlySet<Element>) {
  for (const style of doc.querySelectorAll('style')) {
    const css = style.textContent ?? '';
    if (!/url\(\s*["']?data:/i.test(css)) continue;
    let out = css;
    // Une règle : ce qui précède « { » est son sélecteur (les règles groupées @media sont lues de l'intérieur)
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/url\(\s*["']?data:/i.test(m[2]!)) continue;
      const sel = m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/::?(before|after)\b/gi, '');
      let hit = false;
      try {
        hit = [...masked].some((e) => e.matches(sel.trim()));
      } catch {
        /* sélecteur que ce navigateur ne lit pas : la règle ne s'applique pas non plus à l'affichage */
      }
      if (hit) for (const u of m[2]!.matchAll(DATA_URL)) out = out.split(u[2]!).join(TRANSPARENT_GIF);
    }
    if (out !== css) style.textContent = out;
  }
}

// ───────────────────────── 3. Éléments ─────────────────────────

/** Attributs gardés sur un élément masqué : ce qui le place et le retrouve, jamais ce qu'il disait. */
const KEPT = /^(class|id|style|type|name|width|height|colspan|rowspan|viewbox|data-fd-.*|data-tc-ext)$/i;

function stripAttributes(el: Element, selectors: string) {
  for (const a of [...el.attributes]) {
    if (a.name === 'src' || KEPT.test(a.name)) continue;
    // Un sélecteur du manifeste s'appuie dessus : l'attribut reste
    if (selectors.includes(`[${a.name}=`)) continue;
    if (['alt', 'title', 'aria-label', 'placeholder', 'value'].includes(a.name))
      el.setAttribute(a.name, neutralText(a.value));
    else el.removeAttribute(a.name);
  }
  const style = el.getAttribute('style');
  if (style && /url\(/i.test(style)) el.setAttribute('style', noUrls(style));
}

/** Dessin vectoriel : une petite icône reste (sauf `all`), un graphique ou une signature est vidé. */
function emptyDrawing(svg: Element, all: boolean) {
  if (all) return svg.replaceChildren();
  const [, , w = 0, h = 0] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  if (!(w > 0 && w <= 32 && h > 0 && h <= 32)) svg.replaceChildren();
}

/** Contenu illisible, à la même place. `how` : « blur » (flou), « blank » (graphique redessiné par le lecteur). */
async function blurElement(
  el: Element,
  selectors: string,
  make: RedrawImage,
  how: 'blur' | 'blank' = 'blur',
) {
  neutralizeText(el);
  for (const e of [el, ...el.querySelectorAll('*')]) {
    stripAttributes(e, selectors);
    if (e.tagName === 'IMG') await redraw(e, how, make);
    else if (e.tagName.toLowerCase() === 'svg') emptyDrawing(e, how === 'blank');
  }
}

function emptyElement(el: Element, selectors: string) {
  el.replaceChildren();
  stripAttributes(el, selectors);
  for (const a of ['alt', 'title', 'aria-label', 'placeholder', 'value']) el.removeAttribute(a);
  if (el.tagName === 'IMG') el.setAttribute('src', TRANSPARENT_GIF);
}

// ───────────────────────── 4. Page ─────────────────────────

/** Éléments visés, trouvés avant toute modification : une opération n'empêche pas de retrouver la suivante. */
function targets(doc: Document, ops: readonly HtmlOp[]) {
  return ops.flatMap((o) => {
    try {
      const el = MASKS.includes(o.op) ? doc.querySelector(o.sel) : null;
      return el ? [{ o, el }] : [];
    } catch {
      return [];
    }
  });
}

/**
 * Fichier publié d'une page HTML. `selectors` : les autres sélecteurs du manifeste (points chauds, liens), dont les
 * attributs sont gardés. Un sélecteur qui ne trouve rien est ignoré, comme à l'affichage.
 */
export async function bakeHtmlOps(
  html: string,
  ops: readonly HtmlOp[],
  make: RedrawImage,
  selectors: readonly string[] = [],
): Promise<string> {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const used = [...ops.flatMap((o) => [o.sel, ...(o.sels ?? [])]), ...selectors].join('\n');
  const found = targets(doc, ops);
  const masked = new Set<Element>();
  for (const { el } of found) for (const e of [el, ...el.querySelectorAll('*')]) masked.add(e);
  dropBackgrounds(doc, masked);
  for (const { o, el } of found) {
    if (o.op === 'text') {
      // Une variable est résolue par le lecteur : le fichier ne porte ni l'ancien texte ni « {{…}} »
      const value = typeof o.value === 'string' ? o.value : '';
      el.textContent = value.includes('{{') ? '' : value;
    } else if (o.op === 'blur') await blurElement(el, used, make);
    else if (o.op === 'chart') await blurElement(el, used, make, 'blank');
    else if (o.op === 'mask' || o.op === 'image') {
      if (el.tagName !== 'IMG') continue;
      await redraw(el, 'blank', make);
      if (o.op === 'mask') el.setAttribute('alt', '');
    } else emptyElement(el, used);
  }
  return `${doc.doctype ? '<!doctype html>' : ''}${doc.documentElement.outerHTML}`;
}

// ───────────────────────── 5. Valeurs d'origine ─────────────────────────

/** En dessous, une valeur se trouverait partout par hasard (même règle que l'extension). */
const MIN_VALUE = 3;
const spaces = (s: string) => s.replace(/[\s\u00a0\u202f\u2060]+/g, ' ').trim();

/** Textes d'origine des éléments masqués ou remplacés d'une page : chaque morceau de texte, et les attributs lus. */
export function maskedValues(html: string, ops: readonly HtmlOp[]): Set<string> {
  const out = new Set<string>();
  const add = (v: string | null) => {
    const t = spaces(v ?? '');
    if (t.length >= MIN_VALUE && /[\p{L}\p{N}]/u.test(t)) out.add(t);
  };
  for (const { el } of targets(new DOMParser().parseFromString(html, 'text/html'), ops)) {
    const walker = el.ownerDocument.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) add(n.nodeValue);
    for (const e of [el, ...el.querySelectorAll('*')])
      for (const a of ['alt', 'title', 'aria-label', 'placeholder', 'value']) add(e.getAttribute(a));
  }
  return out;
}

const code = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const entities = new Map<string, string>();
/** Entité nommée (&eacute;), lue par le navigateur ; un nom inconnu reste tel quel. */
function entity(name: string): string {
  let v = entities.get(name);
  if (v === undefined) {
    const box = document.createElement('textarea');
    box.innerHTML = name;
    entities.set(name, (v = box.value));
  }
  return v;
}

/** Texte d'un enregistrement, échappements de code (une ou plusieurs fois) et entités HTML décodés. */
function decoded(s: string): string {
  return spaces(
    s
      .replace(/\\+u\{([0-9a-f]{1,6})\}|\\+u([0-9a-f]{4})|\\+x([0-9a-f]{2})/gi, (_m, a, b, c) =>
        code(parseInt(a ?? b ?? c, 16)),
      )
      .replace(/\\+[nrt]/g, ' ')
      .replace(/\\+(["'`/])/g, '$1')
      .replace(/&#x([0-9a-f]{1,6});|&#(\d{1,7});|&[a-z][a-z0-9]{1,30};/gi, (m, h, d) =>
        h ? code(parseInt(h, 16)) : d ? code(Number(d)) : entity(m),
      ),
  );
}

/** Première des valeurs lue dans le texte, en mot entier : « Nom » ne se trouve pas dans « Nombre ». */
function firstIn(text: string, values: Iterable<string>): string | null {
  const word = /[\p{L}\p{N}]/u;
  for (const v of values)
    for (let i = text.indexOf(v); i >= 0; i = text.indexOf(v, i + 1)) {
      const before = text[i - 1] ?? ' ';
      const after = text[i + v.length] ?? ' ';
      if (!(word.test(before) && word.test(v[0]!)) && !(word.test(after) && word.test(v.at(-1)!))) return v;
    }
  return null;
}

/**
 * Valeurs encore à protéger (décision du chef du 25/12) : une valeur lisible en clair dans l'une des copies fixes de la
 * démo est déjà montrée au visiteur, couper une page vivante ne la protège pas. `copies` : les copies fixes telles
 * qu'elles seront publiées ou envoyées, TOUS les masquages appliqués. La page où la valeur est masquée n'est pas
 * concernée : elle reste toujours en copie fixe. Règle commune à la publication et à l'extension.
 */
export function stillHidden(values: Iterable<string>, copies: readonly string[]): Set<string> {
  const left = new Set(values);
  for (const html of copies) {
    if (!left.size) break;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const e of [...doc.querySelectorAll('script, style, noscript, template')]) e.remove();
    const out: string[] = [];
    const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n.nodeValue ?? '');
    const text = spaces(out.join(' '));
    for (const v of [...left]) if (firstIn(text, [v]) !== null) left.delete(v);
  }
  return left;
}

/**
 * Valeur que l'enregistrement vivant (fichier JSON) contient encore, ou null. Un enregistrement illisible est tenu pour
 * suspect : chaîne vide.
 */
export function liveHolds(record: string, values: ReadonlySet<string>): string | null {
  if (!values.size) return null;
  const texts: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') texts.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  try {
    walk(JSON.parse(record));
  } catch {
    return '';
  }
  for (const raw of texts) {
    const v = firstIn(decoded(raw), values);
    if (v !== null) return v;
  }
  return null;
}

/** Page HTML d'une démo : son fichier de capture, ses opérations, la lecture de son enregistrement vivant. */
export interface DemoPage {
  id: string;
  html: string;
  ops: readonly HtmlOp[];
  live: (() => Promise<string>) | null;
}

/**
 * Pages sans contenu masqué, mais dont l'enregistrement contient encore une valeur masquée ou remplacée sur une autre
 * page : elles restent en copie fixe. Rend, pour chacune, la page d'où vient la valeur (null : enregistrement illisible).
 */
export async function heldPages(pages: readonly DemoPage[]): Promise<Map<string, string | null>> {
  const held = new Map<string, string | null>();
  const from = new Map<string, string>();
  for (const p of pages)
    if (hasHtmlMask(p.ops)) for (const v of maskedValues(p.html, p.ops)) if (!from.has(v)) from.set(v, p.id);
  if (!from.size) return held;
  // Seul le texte compte ici : les images ne sont pas refaites
  const copies = await Promise.all(
    pages.map((p) => (hasHtmlMask(p.ops) ? bakeHtmlOps(p.html, p.ops, async () => null) : p.html)),
  );
  const values = stillHidden(from.keys(), copies);
  // Un à la fois : un enregistrement peut peser 30 Mo
  for (const p of pages) {
    if (!p.live || !values.size || hasHtmlMask(p.ops)) continue;
    const v = liveHolds(await p.live(), values);
    if (v !== null) held.set(p.id, from.get(v) ?? null);
  }
  return held;
}

// ───────────────────────── 6. Titre et descriptions ─────────────────────────

/** Balises utiles au rendu : encodage, largeur, couleurs du navigateur. */
const KEPT_META = ':is([charset], [name="viewport" i], [name="color-scheme" i])';

/**
 * Fichier publié sans ce que la page d'origine dit d'elle-même et que le visiteur ne voit pas : titre de l'onglet, balises
 * de description, commentaires. Le nœud `<title>` reste, vide. Une page qui n'en a pas est rendue telle quelle.
 */
export function plainPage(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titles = [...doc.querySelectorAll('title')].filter(
    (t) => t.namespaceURI === doc.documentElement.namespaceURI && t.textContent,
  );
  const metas = [...doc.querySelectorAll(`meta:not(${KEPT_META})`)];
  const notes: Comment[] = [];
  const walker = doc.createTreeWalker(doc, 128 /* NodeFilter.SHOW_COMMENT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) notes.push(n as Comment);
  if (!titles.length && !metas.length && !notes.length) return html;
  for (const t of titles) t.textContent = '';
  // Vidées et non retirées dans le corps : les sélecteurs de l'auteur comptent les éléments
  for (const m of metas) {
    if (m.closest('head')) m.remove();
    else for (const a of [...m.attributes]) m.removeAttribute(a.name);
  }
  for (const n of notes) n.remove();
  return `${doc.doctype ? '<!doctype html>' : ''}${doc.documentElement.outerHTML}`;
}
