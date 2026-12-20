// r103 (retours du 19/12) : appels sortants vers une adresse donnée par une personne (fournisseur d'IA « compatible
// OpenAI »). Protection contre la falsification de requête côté serveur (SSRF) :
// - https seulement, port 443, sans identifiants dans l'adresse ;
// - refus des adresses IP privées, de bouclage, lien-local, partagées (CGNAT), réservées, multicast, et des noms
//   internes (localhost, nom sans point, .local, .internal…) ;
// - le nom est résolu (A et AAAA) et chaque adresse obtenue doit être publique ;
// - chaque redirection est revérifiée de la même façon (3 au plus) ;
// - délai et taille de la réponse bornés ;
// - la connexion part vers l'adresse IP vérifiée, sans nouvelle résolution du nom, et TLS est vérifié pour le nom
//   (pinnedFetch) : un serveur DNS hostile ne peut pas répondre une adresse interne entre le contrôle et l'envoi.
import { pinnedFetch, type PinnedFetcher } from './pinnedFetch.ts';

export type SafeError =
  | 'BAD_URL' // adresse illisible
  | 'NOT_HTTPS' // autre protocole que https
  | 'BAD_PORT' // autre port que 443
  | 'CREDENTIALS' // identifiants dans l'adresse
  | 'INTERNAL_HOST' // nom interne (localhost, sans point, .local…)
  | 'PRIVATE_ADDRESS' // adresse IP privée, de bouclage, lien-local…
  | 'DNS' // nom introuvable
  | 'TOO_MANY_REDIRECTS'
  | 'TIMEOUT'
  | 'TOO_LARGE'
  | 'NETWORK';

export class SafeFetchError extends Error {
  constructor(readonly code: SafeError) {
    super(code);
  }
}

// ===== Adresses IP =====

/** Octets d'une adresse IPv4 écrite en décimal pointé, sinon null. */
function v4(s: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const b = m.slice(1).map(Number);
  return b.every((x) => x <= 255) ? b : null;
}

function privateV4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // « ce réseau »
    a === 10 ||
    a === 127 || // bouclage
    (a === 100 && b! >= 64 && b! <= 127) || // partagée (CGNAT)
    (a === 169 && b === 254) || // lien-local (métadonnées des hébergeurs)
    (a === 172 && b! >= 16 && b! <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) || // IETF, documentation
    (a === 198 && (b === 18 || b === 19)) || // tests de performance
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a! >= 224 // multicast et réservées
  );
}

/** Groupes de 16 bits d'une adresse IPv6 (forme compressée et IPv4 finale acceptées), sinon null. */
function v6(s: string): number[] | null {
  let x = s.toLowerCase().replace(/^\[|\]$/g, '');
  const pct = x.indexOf('%');
  if (pct >= 0) x = x.slice(0, pct);
  if (!x.includes(':')) return null;
  // IPv4 finale (::ffff:1.2.3.4) : réécrite en deux groupes hexadécimaux
  const last = x.slice(x.lastIndexOf(':') + 1);
  if (last.includes('.')) {
    const b = v4(last);
    if (!b) return null;
    const hex = (n: number) => n.toString(16);
    x = `${x.slice(0, x.lastIndexOf(':') + 1)}${hex((b[0]! << 8) | b[1]!)}:${hex((b[2]! << 8) | b[3]!)}`;
  }
  const halves = x.split('::');
  if (halves.length > 2) return null;
  const part = (h: string) => (h ? h.split(':') : []);
  const head = part(halves[0]!);
  const rest = halves.length === 2 ? part(halves[1]!) : [];
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  if (fill < 0) return null;
  const groups = [...head, ...Array<string>(fill).fill('0'), ...rest];
  if (groups.length !== 8) return null;
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}

function privateV6(g: number[]): boolean {
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  // IPv4 incluse (::ffff:a.b.c.d, ::a.b.c.d, NAT64 64:ff9b::) : jugée comme IPv4
  const mapped = g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0);
  const nat64 = g[0] === 0x64 && g[1] === 0xff9b;
  if (mapped || nat64) return privateV4([g[6]! >> 8, g[6]! & 255, g[7]! >> 8, g[7]! & 255]);
  // 6to4 (2002::/16) : l'IPv4 est dans les groupes 2 et 3
  if (g[0] === 0x2002) return privateV4([g[1]! >> 8, g[1]! & 255, g[2]! >> 8, g[2]! & 255]);
  // Teredo (2001:0000::/32) : l'IPv4 du client est dans les 32 derniers bits, inversés (XOR 0xffffffff)
  if (g[0] === 0x2001 && g[1] === 0) {
    const [h, l] = [g[6]! ^ 0xffff, g[7]! ^ 0xffff];
    return privateV4([h >> 8, h & 255, l >> 8, l & 255]);
  }
  const top = g[0]!;
  return (
    (top & 0xfe00) === 0xfc00 || // adresses locales uniques fc00::/7
    (top & 0xffc0) === 0xfe80 || // lien-local fe80::/10
    (top & 0xffc0) === 0xfec0 || // site-local (obsolète)
    (top & 0xff00) === 0xff00 || // multicast
    (top === 0x2001 && g[1] === 0x0db8) || // documentation
    top === 0x0100 // rejet (discard)
  );
}

/** Vrai pour une adresse IP littérale non publique ; null si ce n'est pas une adresse IP. */
export function isPrivateIp(s: string): boolean | null {
  const a = v4(s);
  if (a) return privateV4(a);
  const b = v6(s);
  if (b) return privateV6(b);
  return null;
}

// ===== Noms =====

const INTERNAL_SUFFIX =
  /\.(local|localhost|internal|intranet|lan|home|corp|localdomain|home\.arpa|in-addr\.arpa|ip6\.arpa)$/;

/** Vérifie la forme d'une adresse (sans réseau). Renvoie l'URL lue ou lève SafeFetchError. */
export function checkUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new SafeFetchError('BAD_URL');
  }
  if (u.protocol !== 'https:') throw new SafeFetchError('NOT_HTTPS');
  if (u.username || u.password) throw new SafeFetchError('CREDENTIALS');
  if (u.port && u.port !== '443') throw new SafeFetchError('BAD_PORT');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  const ip = isPrivateIp(host);
  if (ip === true) throw new SafeFetchError('PRIVATE_ADDRESS');
  if (ip === null) {
    // Écritures détournées d'une IPv4 (entier, hexadécimal, octal) : refusées
    if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) throw new SafeFetchError('PRIVATE_ADDRESS');
    if (host === 'localhost' || !host.includes('.') || INTERNAL_SUFFIX.test(host))
      throw new SafeFetchError('INTERNAL_HOST');
  }
  return u;
}

// ===== Résolution et appel =====

export type Resolver = (host: string) => Promise<string[]>;

/** Résolution A et AAAA par Deno ; un nom sans aucune adresse est une erreur DNS. */
export const denoResolver: Resolver = async (host) => {
  const out: string[] = [];
  for (const t of ['A', 'AAAA'] as const) {
    try {
      out.push(...(await Deno.resolveDns(host, t)));
    } catch {
      /* pas d'enregistrement de ce type */
    }
  }
  return out;
};

/**
 * Toutes les adresses du nom doivent être publiques (une seule privée suffit à refuser). Renvoie l'adresse IP
 * vérifiée vers laquelle la connexion part.
 */
export async function checkHost(u: URL, resolve: Resolver): Promise<string> {
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isPrivateIp(host) === false) return host;
  const addrs = await resolve(host).catch(() => []);
  if (!addrs.length) throw new SafeFetchError('DNS');
  if (addrs.some((a) => isPrivateIp(a) !== false)) throw new SafeFetchError('PRIVATE_ADDRESS');
  return addrs[0]!;
}

export interface SafeOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  resolve?: Resolver;
  /** Envoi vers l'adresse IP vérifiée (troisième argument) ; remplacé dans les tests. */
  send?: PinnedFetcher;
}

/** Réponse lue en entier (texte), statut et en-têtes. */
export interface SafeResponse {
  status: number;
  ok: boolean;
  text: string;
}

/** fetch protégé : adresse vérifiée à chaque saut, délai et taille bornés, redirections suivies à la main. */
export async function safeFetch(
  raw: string,
  init: RequestInit = {},
  o: SafeOptions = {},
): Promise<SafeResponse> {
  const timeoutMs = o.timeoutMs ?? 10_000;
  const maxBytes = o.maxBytes ?? 1_000_000;
  const maxRedirects = o.maxRedirects ?? 3;
  const resolve = o.resolve ?? denoResolver;
  // Un octet de plus que la limite : une réponse plus longue est refusée (TOO_LARGE), pas tronquée
  const send = o.send ?? pinnedFetch(maxBytes + 1);
  // Le transport épinglé n'envoie qu'un corps texte (JSON des fournisseurs)
  if (init.body != null && typeof init.body !== 'string') throw new TypeError('corps texte seulement');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    let url = checkUrl(raw);
    for (let hop = 0; ; hop++) {
      const ip = await checkHost(url, resolve);
      let res: Response;
      try {
        res = await send(
          url.href,
          { ...init, method: init.method ?? 'GET', redirect: 'manual', signal: ctl.signal },
          ip,
        );
      } catch {
        throw new SafeFetchError(ctl.signal.aborted ? 'TIMEOUT' : 'NETWORK');
      }
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        await res.body?.cancel().catch(() => {});
        if (hop >= maxRedirects) throw new SafeFetchError('TOO_MANY_REDIRECTS');
        // Une redirection est revérifiée comme l'adresse de départ ; les en-têtes (clé) ne suivent pas ailleurs
        const next = checkUrl(new URL(res.headers.get('location')!, url).href);
        if (next.host !== url.host) init = { ...init, headers: {} };
        // 303, ou 301/302 après un POST : la suite passe en GET sans corps (le corps n'est pas renvoyé ailleurs)
        const method = (init.method ?? 'GET').toUpperCase();
        if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
          const headers = new Headers(init.headers);
          headers.delete('content-type');
          headers.delete('content-length');
          init = { ...init, method: 'GET', body: undefined, headers };
        }
        url = next;
        continue;
      }
      const declared = Number(res.headers.get('content-length') ?? 0);
      if (declared > maxBytes) {
        await res.body?.cancel().catch(() => {});
        throw new SafeFetchError('TOO_LARGE');
      }
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader) {
        for (;;) {
          let part: ReadableStreamReadResult<Uint8Array>;
          try {
            part = await reader.read();
          } catch {
            throw new SafeFetchError(ctl.signal.aborted ? 'TIMEOUT' : 'NETWORK');
          }
          if (part.done) break;
          size += part.value.byteLength;
          if (size > maxBytes) {
            await reader.cancel().catch(() => {});
            throw new SafeFetchError('TOO_LARGE');
          }
          chunks.push(part.value);
        }
      }
      const all = new Uint8Array(size);
      let at = 0;
      for (const c of chunks) {
        all.set(c, at);
        at += c.byteLength;
      }
      return { status: res.status, ok: res.ok, text: new TextDecoder().decode(all) };
    }
  } finally {
    clearTimeout(timer);
  }
}
