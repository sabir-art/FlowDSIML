/**
 * Nettoyage d'un SVG déposé (logo de l'espace, du Centre, d'une démo, médiathèque). Pur, sans dépendance, testé.
 * Le fichier est relu balise par balise et reconstruit à partir de listes fermées : rien n'est recopié tel quel, tout ce
 * qui n'est pas admis disparaît. Ce qui sert à l'affichage d'un dessin ordinaire est admis, pour qu'il reste identique.
 */

// ===== Lecture et reconstruction =====
/**
 * SVG sûr, ou null si le fichier n'est pas un SVG bien formé ou définit des entités. Un DOCTYPE simple (celui des logiciels
 * de dessin) est retiré.
 */
export function sanitizeSvg(src: string): string | null {
  const text = src.replace(/^\uFEFF/, '');
  const out: string[] = [];
  const stack: Array<{ name: string; mode: 'kept' | 'unwrapped' | 'style' | 'dropped' }> = [];
  let dropped = 0;
  let sawRoot = false;
  let css = '';
  let pos = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index !== pos) return null;
    const tok = m[0];
    pos += tok.length;
    const top = stack[stack.length - 1];
    if (tok.startsWith('<!--')) continue;
    if (tok.startsWith('<?')) {
      if (sawRoot || !/^<\?xml\s/.test(tok)) return null;
      continue;
    }
    if (tok.startsWith('<![CDATA[')) {
      if (top?.mode === 'style') css += tok.slice(9, -3);
      else if (!dropped) return null;
      continue;
    }
    if (tok.startsWith('<!')) {
      if (sawRoot || !/^<!DOCTYPE\s[^[\]]*>$/i.test(tok)) return null;
      continue;
    }
    if (tok === '<') return null;
    // Fermeture
    if (m[1]) {
      if (top?.name !== m[1]) return null;
      stack.pop();
      if (top.mode === 'kept') out.push(`</${top.name}>`);
      if (top.mode === 'dropped') dropped--;
      if (top.mode === 'style') {
        const kept = styleSheet(css);
        if (kept) out.push(`<style>${kept}</style>`);
      }
      continue;
    }
    // Ouverture
    if (m[2]) {
      const name = m[2];
      const alone = m[4] === '/';
      if (!stack.length && (sawRoot || name !== 'svg')) return null;
      if (top?.mode === 'style') return null;
      sawRoot = true;
      const mode = dropped
        ? 'dropped'
        : ELEMENTS.has(name)
          ? 'kept'
          : UNWRAPPED.has(name)
            ? 'unwrapped'
            : name === 'style'
              ? 'style'
              : 'dropped';
      if (mode === 'kept') out.push(`<${name}${attributes(name, m[3] ?? '')}${alone ? '/>' : '>'}`);
      if (alone) continue;
      stack.push({ name, mode });
      if (mode === 'dropped') dropped++;
      if (mode === 'style') css = '';
      continue;
    }
    // Texte
    if (top?.mode === 'style') css += decodeRefs(tok);
    else if (stack.length && !dropped) out.push(escText(tok));
  }
  return pos === text.length && sawRoot && !stack.length ? out.join('') : null;
}

// ===== Listes admises (XML : majuscules et minuscules comptent) =====
const list = (s: string) => new Set(s.trim().split(/\s+/));

const ELEMENTS = list(`
  svg g defs title desc symbol use switch path rect circle ellipse line polyline polygon image
  text tspan textPath marker linearGradient radialGradient stop clipPath mask pattern filter
  feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap
  feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feMerge feMergeNode feMorphology
  feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence`);

const ATTRS = list(`
  id class style role aria-label aria-hidden focusable xmlns xmlns:xlink xml:space version href xlink:href
  viewBox preserveAspectRatio width height x y x1 x2 y1 y2 cx cy r rx ry fx fy fr d points pathLength transform
  transform-origin color opacity visibility display overflow fill fill-opacity fill-rule clip-rule clip-path mask filter
  stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset
  paint-order vector-effect shape-rendering text-rendering image-rendering color-interpolation
  color-interpolation-filters mix-blend-mode isolation
  offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod
  patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits
  marker marker-start marker-mid marker-end markerWidth markerHeight markerUnits refX refY orient
  font-family font-size font-weight font-style font-variant font-stretch text-anchor text-decoration dominant-baseline
  alignment-baseline baseline-shift letter-spacing word-spacing writing-mode dx dy rotate textLength lengthAdjust
  startOffset method spacing systemLanguage requiredFeatures
  filterUnits primitiveUnits in in2 result mode values type operator k1 k2 k3 k4 stdDeviation flood-color flood-opacity
  lighting-color tableValues slope intercept amplitude exponent radius baseFrequency numOctaves seed stitchTiles scale
  xChannelSelector yChannelSelector order kernelMatrix divisor bias targetX targetY edgeMode preserveAlpha surfaceScale
  diffuseConstant specularConstant specularExponent azimuth elevation z pointsAtX pointsAtY pointsAtZ
  limitingConeAngle`);

/** Retirés, mais pas ce qu'ils contiennent (un lien autour du dessin). */
const UNWRAPPED = list('a');

// ===== Valeurs =====
/** Code, ressource externe, ou écriture CSS qui les masquerait. */
const REFUSED =
  /javascript:|vbscript:|data:|expression\(|behavior:|-moz-binding|@|\\|(?:^|[^\w-])(?:image|image-set|-webkit-image-set|cross-fade|src)\(/i;
const EMBEDDED_IMAGE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[\w+/=\s]+$/i;

/** Références numériques décodées : la valeur est contrôlée telle que le navigateur la lira. */
const decodeRefs = (v: string) =>
  v
    .replace(/&#x([0-9a-f]+);?/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16) % 0x110000))
    .replace(/&#(\d+);?/g, (_m, d: string) => String.fromCodePoint(Number(d) % 0x110000))
    .replace(/&(quot|apos|lt|gt|amp);/g, (_m, n: string) =>
      n === 'quot' ? '"' : n === 'apos' ? "'" : n === 'lt' ? '<' : n === 'gt' ? '>' : '&',
    );

/** Rien d'externe ni d'exécutable ; url() seulement vers une ancre du même fichier. */
function valueOk(v: string): boolean {
  // eslint-disable-next-line no-control-regex
  const tight = v.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[\s\u0000-\u001f]/g, '');
  if (REFUSED.test(tight)) return false;
  return [...tight.matchAll(/url\(['"]?(.?)/gi)].every((m) => m[1] === '#');
}

/** Déclarations CSS admises une à une (« fill:#fff;stroke:none »). */
const declarations = (css: string) =>
  css
    .split(';')
    .map((d) => d.trim())
    .filter((d) => /^[\w-]+\s*:/.test(d) && !/[<>{}]/.test(d) && valueOk(d))
    .join(';');

/** Feuille de style intégrée : règles simples seulement ; toute règle « @ » est retirée avec son bloc. */
function styleSheet(src: string): string {
  const css = src.replace(/\/\*[\s\S]*?\*\/|<!--|-->/g, '');
  const out: string[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const end = css.indexOf(';', i);
    const head = css.slice(i, open < 0 ? css.length : open).trim();
    if (head.startsWith('@') && end >= 0 && (open < 0 || end < open)) {
      i = end + 1;
      continue;
    }
    if (open < 0) break;
    let depth = 1;
    let close = open + 1;
    for (; close < css.length && depth > 0; close++)
      if (css[close] === '{') depth++;
      else if (css[close] === '}') depth--;
    const body = css.slice(open + 1, depth ? close : close - 1);
    i = close;
    if (!/^[\w\s.#,>+~*:()[\]="'-]+$/.test(head) || body.includes('{')) continue;
    const kept = declarations(body);
    if (kept) out.push(`${head.replace(/>/g, '&gt;')}{${kept.replace(/&/g, '&amp;')}}`);
  }
  return out.join('');
}

function attributeOk(tag: string, name: string, value: string): boolean {
  if (name === 'xmlns') return value === 'http://www.w3.org/2000/svg';
  if (name === 'xmlns:xlink') return value === 'http://www.w3.org/1999/xlink';
  if (name === 'href' || name === 'xlink:href')
    return /^#[^\s"'<>\\]+$/.test(value.trim()) || (tag === 'image' && EMBEDDED_IMAGE.test(value.trim()));
  return valueOk(value);
}

const escText = (v: string) =>
  v
    .replace(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
const escAttr = (v: string) => escText(v).replace(/"/g, '&quot;');

// ===== Balises et attributs =====
const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<\/\s*([a-zA-Z][\w:.-]*)\s*>|<([a-zA-Z][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+|</g;
const ATTR = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

function attributes(tag: string, src: string): string {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const a of src.matchAll(ATTR)) {
    const name = a[1]!;
    const raw = a[2] ?? a[3] ?? a[4] ?? '';
    const real = decodeRefs(raw);
    if (!ATTRS.has(name) || seen.has(name)) continue;
    if (name === 'style') {
      const kept = declarations(real);
      if (!kept) continue;
      out.push(` style="${kept.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
    } else if (attributeOk(tag, name, real)) out.push(` ${name}="${escAttr(raw)}"`);
    else continue;
    seen.add(name);
  }
  return out.join('');
}
