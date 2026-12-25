import { TRANSPARENT_GIF, neutralText, neutralizeText, type HtmlOp } from './htmlOps';

/**
 * Publication d'une page HTML : les modifications de l'auteur sont appliquées au fichier publié, pas seulement à
 * l'affichage. Les opérations restent dans le manifeste (le lecteur les rejoue : flou visible, texte et variables) ;
 * elles retrouvent leurs éléments, car aucun n'est retiré ni déplacé : il est vidé sur place.
 *
 * Sections : 1. masquages · 2. images · 3. éléments · 4. page.
 */

// ───────────────────────── 1. Masquages ─────────────────────────

/** Opérations qui cachent un contenu : la page qui en porte une est montrée en copie fixe, jamais en vivant. */
const MASKS: readonly string[] = ['blur', 'mask', 'hide', 'remove'];
export const hasHtmlMask = (ops: ReadonlyArray<{ op: string }> | null | undefined) =>
  !!ops?.some((o) => MASKS.includes(o.op));

/** Opérations dont le fichier publié dépend (même liste que publish_demo, qui en tire le nom du fichier). */
const BAKED: readonly string[] = [...MASKS, 'text', 'image'];
export const bakesHtml = (ops: ReadonlyArray<{ op: string }> | null | undefined) =>
  !!ops?.some((o) => BAKED.includes(o.op));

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

/** Dessin vectoriel : une petite icône reste, un graphique ou une signature est vidé. */
function emptyDrawing(svg: Element) {
  const [, , w = 0, h = 0] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  if (!(w > 0 && w <= 32 && h > 0 && h <= 32)) svg.replaceChildren();
}

async function blurElement(el: Element, selectors: string, make: RedrawImage) {
  neutralizeText(el);
  for (const e of [el, ...el.querySelectorAll('*')]) {
    stripAttributes(e, selectors);
    if (e.tagName === 'IMG') await redraw(e, 'blur', make);
    else if (e.tagName.toLowerCase() === 'svg') emptyDrawing(e);
  }
}

function emptyElement(el: Element, selectors: string) {
  el.replaceChildren();
  stripAttributes(el, selectors);
  for (const a of ['alt', 'title', 'aria-label', 'placeholder', 'value']) el.removeAttribute(a);
  if (el.tagName === 'IMG') el.setAttribute('src', TRANSPARENT_GIF);
}

// ───────────────────────── 4. Page ─────────────────────────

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
  // Éléments trouvés avant toute modification : une opération n'empêche pas de retrouver la suivante
  const found = ops.flatMap((o) => {
    try {
      const el = BAKED.includes(o.op) ? doc.querySelector(o.sel) : null;
      return el ? [{ o, el }] : [];
    } catch {
      return [];
    }
  });
  const masked = new Set<Element>();
  for (const { o, el } of found)
    if (MASKS.includes(o.op)) for (const e of [el, ...el.querySelectorAll('*')]) masked.add(e);
  dropBackgrounds(doc, masked);
  for (const { o, el } of found) {
    if (o.op === 'text') {
      // Une variable est résolue par le lecteur : le fichier ne porte ni l'ancien texte ni « {{…}} »
      const value = typeof o.value === 'string' ? o.value : '';
      el.textContent = value.includes('{{') ? '' : value;
    } else if (o.op === 'blur') await blurElement(el, used, make);
    else if (o.op === 'mask' || o.op === 'image') {
      if (el.tagName !== 'IMG') continue;
      await redraw(el, 'blank', make);
      if (o.op === 'mask') el.setAttribute('alt', '');
    } else emptyElement(el, used);
  }
  return `${doc.doctype ? '<!doctype html>' : ''}${doc.documentElement.outerHTML}`;
}
