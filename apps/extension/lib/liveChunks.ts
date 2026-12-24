import type { LiveFetch } from './liveCapture';

/**
 * L23 (docs/tech/vivant-scripts-et-cadres.md §3.1) : scripts CLASSIQUES chargés à la demande, gardés dans
 * l'enregistrement vivant (`chunks: [{ url, code }]`). Ce sont les scripts absents du document source : ceux
 * qu'un chargeur (RequireJS, webpack…) ajoute après coup. À la lecture, quand la page les redemande, le
 * lecteur donne le code gardé au lieu de l'adresse du site.
 *
 * Ni les scripts du document (déjà dans `scripts`), ni les modules ES (dans `modules`), ni le JSONP : un script
 * JSONP porte des données, il échapperait au remplacement des données personnelles.
 */
export interface LiveChunk {
  url: string;
  code: string;
}

/** Bornes du contrat : au-delà, la réception refuse TOUT l'enregistrement, on coupe donc avant. */
export const CHUNK_LIMITS = { count: 2000, each: 3 * 1024 * 1024 };
/** Entrées que le navigateur garde dans `performance` (250 par défaut : une application en charge bien plus). */
export const TIMING_BUFFER = 5000;
/** Lectures menées de front. */
const POOL = 8;

const JSONP = /^(callback|jsonp|jsoncallback)$/i;
/** Adresse d'un script JSONP (paramètre callback, jsonp ou jsoncallback) : des données, pas du code. */
export function isJsonp(url: string): boolean {
  try {
    return [...new URL(url).searchParams.keys()].some((k) => JSONP.test(k));
  } catch {
    return true;
  }
}

// ===== Relevé dans la page =====
/**
 * Adresses des scripts que la page a chargés : ceux que `performance` a vus (balise `script`), ceux encore dans
 * la page, et le JavaScript lu par fetch ou XHR (noté par l'enregistreur, ou d'après l'adresse pour les lectures
 * faites avant lui). Le tri (document source, modules, JSONP) se fait dans `collectChunks`.
 */
export function laterScripts(
  readByFetch: readonly string[] = [],
  /** L20 : document et mesures d'un cadre du même site ; par défaut ceux de la page. */
  doc: Document = document,
  perf: Performance = performance,
): string[] {
  const out = new Set<string>();
  const add = (u: string) => {
    if (/^https?:/i.test(u)) out.add(u);
  };
  try {
    for (const e of perf.getEntriesByType('resource') as PerformanceResourceTiming[]) {
      if (e.initiatorType === 'script') add(e.name);
      else if (
        (e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest') &&
        /\.m?js$/i.test(e.name.split(/[?#]/)[0] ?? '')
      )
        add(e.name);
    }
  } catch {
    /* performance indisponible : les balises suffisent */
  }
  for (const el of doc.querySelectorAll<HTMLScriptElement>('script[src]'))
    if (!/^module$/i.test(el.type.trim())) add(el.src);
  for (const u of readByFetch) add(u);
  return [...out];
}

// ===== Tri et lecture =====
/**
 * Lit les scripts à la demande, dans l'ordre où la page les a chargés. `known` : adresses déjà gardées
 * (scripts du document, modules). `total` : octets de scripts déjà gardés, le plafond commun s'applique.
 * Ce qui dépasse une borne, ou ne se lit pas, est compté dans `missing`.
 */
export async function collectChunks(opts: {
  candidates: readonly string[];
  known: ReadonlySet<string>;
  get: LiveFetch;
  total: number;
  totalMax: number;
}): Promise<{ chunks: LiveChunk[]; missing: number }> {
  const seen = new Set<string>();
  const urls = opts.candidates.filter((u) => {
    if (!/^https?:/i.test(u) || opts.known.has(u) || seen.has(u) || isJsonp(u)) return false;
    seen.add(u);
    return true;
  });
  let missing = Math.max(0, urls.length - CHUNK_LIMITS.count);
  const wanted = urls.slice(0, CHUNK_LIMITS.count);
  // Lues de front, rangées dans l'ordre : le plafond de poids s'applique ensuite, dans cet ordre
  const codes = new Array<string | null>(wanted.length).fill(null);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < wanted.length; i = next++)
      codes[i] = await opts.get(wanted[i]!, 'js').catch(() => null);
  };
  await Promise.all(Array.from({ length: Math.min(POOL, wanted.length) }, worker));
  const chunks: LiveChunk[] = [];
  let total = opts.total;
  wanted.forEach((url, i) => {
    const code = codes[i];
    if (code == null || code.length > CHUNK_LIMITS.each || total + code.length > opts.totalMax) {
      missing++;
      return;
    }
    total += code.length;
    chunks.push({ url, code });
  });
  return { chunks, missing };
}
