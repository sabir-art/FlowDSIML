import { pairsOf } from './liveCapture';
import type { LiveSend } from './htmlUpload';

/**
 * Page vivante interdite quand une valeur masquée y reste lisible (décision du chef, 25 décembre).
 *
 * L'enregistrement vivant réécrit le document, les scripts écrits dans la page et les réponses, mais pas les
 * fichiers de code du site (scripts externes, modules, scripts à la demande) : une valeur masquée dans la copie
 * fixe, écrite aussi dans ce code, réapparaîtrait à la relecture. Avant l'envoi, les valeurs masquées de TOUTE la
 * capture sont donc cherchées dans l'enregistrement de CHAQUE page (le lecteur réunit les réponses, les scripts
 * à la demande et les cadres de toutes les pages d'une démo). Une seule trouvée : l'enregistrement de cette page
 * ne part pas, le lecteur montre sa copie fixe. Dans le doute, la copie fixe.
 *
 * Rien ne sort d'ici : ni la valeur, ni le fichier, ni l'adresse. Seulement oui ou non.
 */

// ===== Valeurs à chercher =====
/** Longueur minimale d'une valeur cherchée : la même que le remplacement dans le texte (`redactText`). */
const MIN = 3;

/**
 * Valeurs masquées de toute la capture, sans celles que l'auteur garde sur leur page (`kept` : leurs
 * identifiants). Une valeur gardée sur une page et masquée sur une autre reste cherchée.
 */
export function maskedValues(
  pages: ReadonlyArray<{ piiOriginals?: Parameters<typeof pairsOf>[0]; kept: readonly string[] }>,
): string[] {
  const out = new Set<string>();
  for (const p of pages)
    for (const [original] of pairsOf(p.piiOriginals, new Set(p.kept))) {
      const v = original.trim();
      if (v.length >= MIN) out.add(v);
    }
  return [...out];
}

// ===== Formes échappées =====
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  aacute: 'á',
  atilde: 'ã',
  aring: 'å',
  aelig: 'æ',
  ccedil: 'ç',
  egrave: 'è',
  eacute: 'é',
  ecirc: 'ê',
  euml: 'ë',
  igrave: 'ì',
  iacute: 'í',
  icirc: 'î',
  iuml: 'ï',
  ntilde: 'ñ',
  ograve: 'ò',
  oacute: 'ó',
  ocirc: 'ô',
  otilde: 'õ',
  ouml: 'ö',
  oslash: 'ø',
  oelig: 'œ',
  ugrave: 'ù',
  uacute: 'ú',
  ucirc: 'û',
  uuml: 'ü',
  yacute: 'ý',
  yuml: 'ÿ',
  szlig: 'ß',
  Agrave: 'À',
  Acirc: 'Â',
  Auml: 'Ä',
  Aacute: 'Á',
  Ccedil: 'Ç',
  Egrave: 'È',
  Eacute: 'É',
  Ecirc: 'Ê',
  Euml: 'Ë',
  Icirc: 'Î',
  Iuml: 'Ï',
  Ntilde: 'Ñ',
  Ocirc: 'Ô',
  Ouml: 'Ö',
  Ugrave: 'Ù',
  Ucirc: 'Û',
  Uuml: 'Ü',
  rsquo: '’',
  lsquo: '‘',
  ndash: '–',
  mdash: '—',
};
const point = (n: number) => {
  try {
    return String.fromCodePoint(n);
  } catch {
    return '';
  }
};
/**
 * Code ou texte, échappements défaits : JavaScript et JSON (`\\u00e9`, `\\u{e9}`, `\\xe9`, `\\'`, `\\/`) puis
 * entités HTML (`&eacute;`, `&#233;`, `&#xe9;`). Sert à chercher, jamais à exécuter ni à envoyer.
 */
export function decodeCode(text: string): string {
  return text
    .replace(
      /\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|\\(['"`/\\-])/g,
      (_m, a, b, c, d) => (d !== undefined ? d : point(parseInt(a ?? b ?? c, 16))),
    )
    .replace(/&#x([0-9a-fA-F]{1,6});|&#([0-9]{1,7});|&([a-zA-Z]{2,7});/g, (m, hex, dec, name) =>
      hex !== undefined
        ? point(parseInt(hex, 16))
        : dec !== undefined
          ? point(Number(dec))
          : (NAMED[name] ?? m),
    );
}

// ===== Recherche =====
const quote = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Par paquets : une seule expression pour des centaines de valeurs serait trop lourde à compiler. */
const BATCH = 200;
/** Mot entier : ni lettre ni chiffre collé avant ou après (« Ana » n'est pas trouvé dans « Analytics »). */
function finders(values: readonly string[]): RegExp[] {
  const sorted = [...new Set(values.map((v) => v.trim()).filter((v) => v.length >= MIN))].sort(
    (a, b) => b.length - a.length,
  );
  const out: RegExp[] = [];
  for (let i = 0; i < sorted.length; i += BATCH)
    out.push(
      new RegExp(
        `(?<![\\p{L}\\p{N}])(?:${sorted
          .slice(i, i + BATCH)
          .map(quote)
          .join('|')})(?![\\p{L}\\p{N}])`,
        'u',
      ),
    );
  return out;
}

type Part = Pick<LiveSend, 'html' | 'scripts' | 'modules' | 'chunks' | 'responses'>;
/** Tous les textes d'un enregistrement : document, scripts, modules, scripts à la demande, réponses. */
function* textsOf(part: Part): Generator<string> {
  yield part.html;
  for (const s of part.scripts) yield s.code;
  for (const m of part.modules ?? []) yield m.code;
  for (const c of part.chunks ?? []) yield c.code;
  for (const r of part.responses) yield r.body;
}

/**
 * Vrai si une des valeurs reste lisible dans l'enregistrement prêt à l'envoi (déjà passé par `redactLive`), cadres
 * compris, sous sa forme brute ou échappée.
 */
export function hasMasked(live: LiveSend, values: readonly string[]): boolean {
  const find = finders(values);
  if (!find.length) return false;
  const seen = (text: string) => {
    if (!text) return false;
    if (find.some((re) => re.test(text))) return true;
    const plain = decodeCode(text);
    return plain !== text && find.some((re) => re.test(plain));
  };
  for (const t of textsOf(live)) if (seen(t)) return true;
  for (const f of live.frames ?? []) {
    if (f.fixed && seen(f.fixed)) return true;
    if (f.live) for (const t of textsOf(f.live)) if (seen(t)) return true;
  }
  return false;
}

// ===== Images floutées =====
/**
 * Vrai si la copie fixe floute une image (ou un élément qui en contient ou en porte une) : la page vivante la
 * rechargerait nette.
 */
export function blurredImage(html: string): boolean {
  if (!html.includes('data-fd-blurred')) return false;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const media = 'img, picture, svg, canvas, video';
  return [...doc.querySelectorAll('[data-fd-blurred]')].some(
    (el) =>
      el.matches(media) ||
      !!el.querySelector(media) ||
      /url\(/i.test(
        `${el.getAttribute('style') ?? ''} ${[...el.querySelectorAll('[style]')].map((x) => x.getAttribute('style')).join(' ')}`,
      ),
  );
}

// ===== Base pas encore à jour =====
/**
 * Vrai si la base a refusé l'étape à cause de la marque `liveSkip` (contrainte `steps_html_ok` d'une base qui ne
 * la connaît pas encore). L'appelant renvoie alors l'étape sans la marque : la page part en copie fixe, la capture
 * n'est pas perdue.
 */
export function markRefused(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && error.code === '23514' && /steps_html_ok/.test(error.message ?? '');
}
