// Second assainissement d'une capture HTML (A8), côté serveur, avant le stockage. La page arrive
// déjà assainie par l'extension ; on ne lui fait pas confiance : tout ce qui peut exécuter du code,
// charger un contenu tiers ou garder une saisie est retiré à nouveau. Bibliothèque sanitize-html (MIT).
import sanitizeHtml from 'npm:sanitize-html@2.18.1';
import { DECOR_MARK, VIDEO_MARK, videoMark } from './embedFrame.ts';
import { isExternal } from './security.ts';

export const MAX_BYTES = 10 * 1024 * 1024;

const DROP = new Set([
  'script',
  'noscript',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'base',
  'template',
  'portal',
  'link',
  'meta',
  'param',
  'video',
  'audio',
  'source',
  'track',
]);
const URL_ATTRS = new Set([
  'href',
  'src',
  'xlink:href',
  'action',
  'formaction',
  'poster',
  'background',
  'cite',
  'data',
]);
const BAD_URL = /^\s*(javascript|vbscript|data:(?!image\/(png|jpe?g|gif|webp|svg\+xml|avif)[;,]))/i;

/** L21 : position de défilement d'une zone interne (data-fd-scroll) ; même règle que packages/core. */
const SCROLL_POS = /^\d{1,7},\d{1,7}$/;

/** CSS sans import ni exécution (expression(), javascript:, behavior, -moz-binding). */
export function sanitizeCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, 'x(')
    .replace(/(behavior|-moz-binding)\s*:[^;}]*/gi, '')
    .replace(/url\(\s*(['"]?)\s*(javascript|vbscript):[^)]*\)/gi, 'url()');
}

const absolute = (v: string, pageUrl: string | null) => {
  try {
    return new URL(v, pageUrl ?? undefined).href;
  } catch {
    return v;
  }
};

function cleanAttribs(
  tag: string,
  attribs: Record<string, string>,
  pageUrl: string | null,
  flagged: Set<string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(attribs)) {
    const name = k.toLowerCase();
    // L49 §4 : marques réservées au serveur, jamais reprises de la page reçue
    if (name.startsWith('data-tc-')) continue;
    if (
      name.startsWith('on') ||
      ['srcdoc', 'formaction', 'autofocus', 'nonce', 'integrity', 'http-equiv'].includes(name)
    )
      continue;
    if (name === 'data-fd-scroll' && (tag === 'html' || tag === 'body' || !SCROLL_POS.test(v))) continue;
    if (URL_ATTRS.has(name) && BAD_URL.test(v)) continue;
    // Données tapées retirées (mots de passe possibles) ; l'état affiché (`checked` des cases et boutons radio,
    // `selected` des listes) est gardé, comme dans packages/core/src/htmlSanitize.ts (décision du 20/12)
    if (tag === 'input' && name === 'value') {
      const type = (attribs.type ?? 'text').toLowerCase();
      if (!['button', 'submit', 'reset', 'image'].includes(type)) continue;
    }
    if (tag === 'form' && ['action', 'method', 'target'].includes(name)) continue;
    if (tag === 'a' && name === 'target') continue;
    // L49 §4.1 : lien signalé par Google Safe Browsing, bloqué (jamais autorisable), interne ou non
    if (tag === 'a' && name === 'href' && flagged.has(absolute(v, pageUrl))) {
      out['data-tc-href'] = v;
      out['data-tc-ext'] = 'blocked';
      continue;
    }
    if (tag === 'img' && name === 'src' && flagged.has(absolute(v, pageUrl))) continue;
    // L49 §4 : lien externe désactivé par défaut ; l'adresse est gardée pour l'éditeur (autorisation)
    if (tag === 'a' && name === 'href' && isExternal(v, pageUrl)) {
      out['data-tc-href'] = v;
      out['data-tc-ext'] = 'off';
      continue;
    }
    out[k] = name === 'style' ? sanitizeCss(v) : v;
  }
  return out;
}

/**
 * `pageUrl` (adresse de la page capturée) : les liens vers un autre domaine sont désactivés (L49 §4) ;
 * `flagged` : adresses signalées par Safe Browsing, bloquées (L49 §4.1).
 */
export function sanitizePage(
  html: string,
  pageUrl: string | null = null,
  flagged: Set<string> = new Set(),
): string {
  const clean = sanitizeHtml(html, {
    allowedTags: false,
    allowedAttributes: false,
    allowVulnerableTags: true,
    // Les URL sont filtrées dans cleanAttribs (data: limité aux images)
    allowedSchemes: ['http', 'https', 'data', 'mailto', 'tel'],
    allowProtocolRelative: false,
    parseStyleAttributes: false,
    nonTextTags: ['script', 'noscript', 'textarea', 'title'],
    exclusiveFilter: (frame: { tag: string; attribs: Record<string, string> }) =>
      // Une vidéo laisse un cadre vide et marqué (videoMark) ; la marque n'est jamais reprise telle quelle
      (DROP.has(frame.tag) && !(frame.tag === 'iframe' && VIDEO_MARK in frame.attribs)) ||
      ((frame.tag === 'set' || frame.tag === 'animate') && /href/i.test(frame.attribs.attributename ?? '')),
    transformTags: {
      '*': (tagName: string, attribs: Record<string, string>) => ({
        tagName,
        attribs:
          tagName.toLowerCase() === 'iframe'
            ? (videoMark(attribs, sanitizeCss, pageUrl ?? undefined) ?? {})
            : cleanAttribs(tagName.toLowerCase(), attribs, pageUrl, flagged),
      }),
    },
  });
  // Contenu des <style> (texte brut, non filtré par la bibliothèque) : CSS assaini à part
  const styled = clean.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (_m: string, open: string, css: string, close: string) =>
      open + sanitizeCss(css).replace(/<\/?style/gi, '') + close,
  );
  // Saisies : contenu des zones de texte vidé ; marque d'une vidéo : aucun contenu
  const emptied = styled.replace(/(<(textarea|iframe)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, '$1$3');
  return `<!doctype html>\n${emptied.replace(/^\s*<!doctype[^>]*>/i, '')}`;
}

/** Marque vide d'une vidéo, telle que sanitizePage l'écrit : le seul cadre qui peut rester. */
const EMPTY_MARK = new RegExp(
  `<iframe ${VIDEO_MARK}(?:="(?:${DECOR_MARK})?")?(?: (?:class|style|width|height)="[^"<>]*")*></iframe>`,
  'g',
);
/** Dernier garde-fou : rien d'exécutable ne doit rester. */
export function inert(html: string): boolean {
  return !/<\s*(script|iframe|object|embed|base|meta\s+http-equiv)\b|\son\w+\s*=|javascript:/i.test(
    html.replace(EMPTY_MARK, ''),
  );
}

// ===== L49 P1 : réglage « Captures HTML » de l'espace =====
export type CaptureVerdict = 'ok' | 'HTML_CAPTURE_DISABLED' | 'HTML_CAPTURE_DOMAIN' | 'BAD_URL';

/**
 * Hôte de la page capturée, lu dans son adresse (celle enregistrée ensuite dans steps.html_meta.url) :
 * jamais dans un en-tête (Origin, Referer, X-Forwarded-Host…) ni une autre valeur. null si l'adresse
 * n'est pas une URL http(s).
 */
export function pageHost(url: unknown): string | null {
  if (typeof url !== 'string' || url.length > 2000) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** Verdict pour cette page ; `allows` interroge la base (RPC html_capture_allows, service_role). */
export async function captureVerdict(
  url: unknown,
  allows: (host: string) => Promise<string>,
): Promise<CaptureVerdict> {
  const host = pageHost(url);
  if (!host) return 'BAD_URL';
  const v = await allows(host);
  return v === 'HTML_CAPTURE_DISABLED' || v === 'HTML_CAPTURE_DOMAIN'
    ? v
    : v === 'ok'
      ? 'ok'
      : 'HTML_CAPTURE_DISABLED';
}
