/**
 * Vidéos et cartes d'un autre site, gardées dans une page capturée : la seule liste et la seule règle, pour l'extension
 * (capture), la réception (fonction Edge html-ingest) et le lecteur (garde des cadres d'une page vivante). Tout autre
 * cadre d'un autre site est retiré ou remplacé par un encart. Les fonctions Edge n'importent pas les paquets : leur
 * copie, supabase/functions/html-ingest/embedFrame.ts, est comparée mot à mot par scripts/check-parite-regles.mjs.
 */

export interface EmbedRule {
  service: 'youtube' | 'vimeo' | 'loom' | 'openstreetmap' | 'google-maps';
  kind: 'video' | 'map';
  /** Hôtes admis, exactement. */
  hosts: string[];
  /** Vidéo : début du chemin, l'identifiant suit. Carte : chemin entier. */
  path: string;
  /** Vidéo : forme de l'identifiant (expression régulière). */
  id?: string;
  /** Carte : seuls réglages gardés. */
  params?: string[];
  /** Carte : il en faut au moins un, sinon l'adresse ne désigne aucun lieu. */
  oneOf?: string[];
  /** Carte : réglage exigé tel quel, et réécrit (« output=embed » : la page Google Maps entière n'est pas admise). */
  fixed?: string;
  /** Adresse canonique, à laquelle s'ajoute l'identifiant ou les réglages. */
  out: string;
}

const both = (host: string) => [host, `www.${host}`];
/** Pays de Google Maps admis : jamais « google.* ». */
const GOOGLE = ['com', 'fr', 'be', 'ch', 'ca', 'lu', 'de', 'es', 'it', 'nl', 'pt', 'ma', 'tn', 'dz', 'co.uk'];

export const EMBED_RULES: readonly EmbedRule[] = [
  {
    service: 'youtube',
    kind: 'video',
    hosts: [...both('youtube.com'), ...both('youtube-nocookie.com')],
    path: '/embed/',
    // « videoseries » (liste) et « live_stream » (direct) ont 11 signes aussi, sans être des vidéos
    id: '^(?!videoseries$|live_stream$)[A-Za-z0-9_-]{11}$',
    out: 'https://www.youtube-nocookie.com/embed/',
  },
  {
    service: 'vimeo',
    kind: 'video',
    hosts: ['player.vimeo.com'],
    path: '/video/',
    id: '^[0-9]{1,12}$',
    out: 'https://player.vimeo.com/video/',
  },
  {
    service: 'loom',
    kind: 'video',
    hosts: both('loom.com'),
    path: '/embed/',
    id: '^[0-9a-f]{32}$',
    out: 'https://www.loom.com/embed/',
  },
  {
    service: 'openstreetmap',
    kind: 'map',
    hosts: both('openstreetmap.org'),
    path: '/export/embed.html',
    params: ['bbox', 'layer', 'marker'],
    out: 'https://www.openstreetmap.org/export/embed.html',
  },
  {
    service: 'google-maps',
    kind: 'map',
    hosts: GOOGLE.flatMap((d) => both(`google.${d}`)),
    path: '/maps/embed',
    params: ['pb'],
    out: 'https://www.google.com/maps/embed',
  },
  {
    // Ancienne forme, « maps.google.com/maps?q=…&output=embed » : Google la redirige vers la précédente
    service: 'google-maps',
    kind: 'map',
    hosts: GOOGLE.flatMap((d) => [...both(`google.${d}`), `maps.google.${d}`]),
    path: '/maps',
    params: ['q', 'll', 'z', 't'],
    oneOf: ['q', 'll'],
    fixed: 'output=embed',
    out: 'https://www.google.com/maps',
  },
];

export interface EmbedFrame {
  service: EmbedRule['service'];
  kind: EmbedRule['kind'];
  /** Adresse canonique : rien d'autre de l'adresse d'origine n'est gardé. */
  src: string;
  /** Vidéo : identifiant contrôlé, vide s'il est illisible. */
  id: string;
}

/**
 * Règle appliquée à une adresse, ou null si le cadre n'est pas admis : https seulement, hôte exact, sans port ni
 * identifiants. Elle n'utilise que ses paramètres : le lecteur en écrit le texte dans la page vivante.
 */
export function embedWith(rules: readonly EmbedRule[], src: string, base?: string): EmbedFrame | null {
  let u: URL;
  try {
    u = new URL(src, base);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
  for (const r of rules) {
    if (r.hosts.indexOf(u.hostname) < 0) continue;
    if (r.kind === 'video') {
      if (u.pathname.indexOf(r.path) !== 0) continue;
      const raw = u.pathname.slice(r.path.length).replace(/\/$/, '');
      const id = new RegExp(r.id || '^$').test(raw) ? raw : '';
      return { service: r.service, kind: r.kind, src: r.out + id, id: id };
    }
    if (u.pathname !== r.path) continue;
    const kept: string[] = [];
    if (r.fixed) {
      const f = r.fixed.split('=');
      if (u.searchParams.get(f[0]!) !== f[1]) continue;
    }
    if (r.oneOf && !r.oneOf.some((k) => u.searchParams.get(k))) continue;
    for (const k of r.params || []) {
      const v = u.searchParams.get(k);
      if (v && v.length <= 1500) kept.push(k + '=' + encodeURIComponent(v));
    }
    if (r.fixed) kept.push(r.fixed);
    return {
      service: r.service,
      kind: r.kind,
      src: r.out + (kept.length ? '?' + kept.join('&') : ''),
      id: '',
    };
  }
  return null;
}

/** Cadre d'un autre site gardé dans une page capturée, ou null (il est retiré). */
export const embedFrame = (src: string, base?: string): EmbedFrame | null =>
  embedWith(EMBED_RULES, src, base);

// ───────────────────────── Copie fixe ─────────────────────────

/** Marque laissée dans la copie fixe à la place d'une vidéo : un cadre vide, où le lecteur pose son encart. */
export const VIDEO_MARK = 'data-tc-video';

/**
 * Attributs d'un cadre de la copie fixe : ceux de la marque si c'est une vidéo admise, ou une marque déjà posée, sinon
 * null (le cadre est retiré). Ni adresse, ni contenu : class, width, height, et style passé au filtre de la copie (css),
 * sans aucune adresse.
 */
export function videoMark(
  attrs: Readonly<Record<string, string>>,
  css: (style: string) => string,
  base?: string,
): Record<string, string> | null {
  const src = attrs.src;
  if (src === undefined ? !(VIDEO_MARK in attrs) : embedFrame(src, base)?.kind !== 'video') return null;
  const out: Record<string, string> = { [VIDEO_MARK]: '' };
  if (attrs.class) out.class = attrs.class;
  // Une adresse, même écrite avec un échappement CSS, ferait partir une requête : tout le style est alors laissé
  if (attrs.style && !/url|image-set|src\(|expression|@|\\/i.test(attrs.style)) out.style = css(attrs.style);
  for (const k of ['width', 'height'])
    if (/^\d{1,5}(\.\d+)?(px|%)?$/.test(attrs[k] ?? '')) out[k] = attrs[k]!;
  return out;
}
