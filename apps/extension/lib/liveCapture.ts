/**
 * Sandbox v2, étape 3 (docs/tech/sandbox-v2.md §3.1) : enregistrement « vivant » d'une page, à côté de la
 * copie inerte de htmlCapture.
 *  - collectLive (dans la page, monde isolé) : document SOURCE (tel que le serveur l'a envoyé, avant les
 *    scripts), CSS et images intégrés, scripts remplacés par des marques à leur place et téléchargés,
 *    réponses GET relevées par l'enregistreur (liveRecorder) ou relues d'après performance.
 *  - redactLive (pur, au moment de l'envoi) : données personnelles remplacées dans le document et les
 *    réponses, avec les mêmes valeurs neutres que la copie inerte (sauf celles que l'auteur a gardées).
 * Rien n'est envoyé ici : l'enregistrement brut reste dans l'extension jusqu'à « Envoyer ».
 */
import { MISSING_CSS, markMissing } from './missingImage';
import { classifyRemoved, labelType, matchText, neutralText, plausibleValue } from '@flowdsiml/core';

import { collectChunks, type LiveChunk } from './liveChunks';
import { keepEmbeds, markFrames, type RawFrame } from './liveFrames';

export type LiveKind = 'image' | 'font' | 'css' | 'js' | 'data';
export type LiveFetch = (url: string, kind: LiveKind) => Promise<string | null>;

export interface LiveScript {
  id: string;
  code: string;
  keep: boolean;
  module?: boolean;
  /** Script différé (defer ou async, avec src) : la lecture l'exécute après le document. */
  defer?: boolean;
  source: string;
  category: 'page' | 'third' | 'tracking';
}
/** Module importé par un module de la page (morceau d'une application), servi depuis la capture à la lecture. */
export interface LiveModule {
  url: string;
  code: string;
}
export interface LiveResponse {
  method: 'GET';
  url: string;
  status: number;
  type: string;
  body: string;
}
/** Enregistrement brut (avant le remplacement des données personnelles). */
export interface LiveRaw {
  url: string;
  html: string;
  scripts: LiveScript[];
  /** Modules importés par les modules de la page (statiquement ou à la demande). Absent avant D16. */
  modules?: LiveModule[];
  /** L23 : scripts classiques chargés à la demande (lib/liveChunks.ts). Absent tant que le réglage est éteint. */
  chunks?: LiveChunk[];
  /** L20 : cadres du même site (lib/liveFrames.ts). Absent tant que le réglage est éteint. */
  frames?: RawFrame[];
  responses: LiveResponse[];
  /** Scripts de la page que l'extension n'a pas pu lire (adresse refusée, trop lourds). */
  missing: number;
}

/**
 * Imports d'un module dont l'adresse est relative ou depuis la racine. Deux familles : ceux du démarrage (statiques
 * et effets de bord : sans eux le module ne tourne pas) et ceux chargés à la demande (`import(…)`).
 * Les minifieurs récents écrivent l'import à la demande entre accents graves (`import(\`./route.js\`)`) : accepté
 * quand c'est une adresse entière, pas un gabarit à compléter (`\${…}`).
 */
const STATIC_SPEC = /(?:\bfrom\s*|\bimport\s*)(["'])((?:\.{1,2})?\/[^"'\n]+)\1/g;
const LAZY_SPEC = /\bimport\s*\(\s*(["'])((?:\.{1,2})?\/[^"'\n]+)\1/g;
const LAZY_SPEC_TICK = /\bimport\s*\(\s*`((?:\.{1,2})?\/[^`\n$]+)`/g;

/** Adresses absolues, sans doublon. */
function absAll(specs: string[], base: string): string[] {
  const out = new Set<string>();
  for (const spec of specs) {
    const u = absUrl(spec, base);
    if (/^https?:/.test(u)) out.add(u);
  }
  return [...out];
}

/** Modules qu'un module importe : `first`, ceux du démarrage ; `lazy`, ceux chargés à la demande. */
export function moduleImportsSplit(code: string, base: string): { first: string[]; lazy: string[] } {
  return {
    first: absAll(
      [...code.matchAll(STATIC_SPEC)].map((m) => m[2]!),
      base,
    ),
    lazy: absAll(
      [
        ...[...code.matchAll(LAZY_SPEC)].map((m) => m[2]!),
        ...[...code.matchAll(LAZY_SPEC_TICK)].map((m) => m[1]!),
      ],
      base,
    ),
  };
}

/** Adresses absolues de tous les modules qu'un module importe. */
export function moduleImports(code: string, base: string): string[] {
  const { first, lazy } = moduleImportsSplit(code, base);
  return [...new Set([...first, ...lazy])];
}

export const LIVE_LIMITS = {
  responses: 300,
  response: 1024 * 1024,
  responsesTotal: 10 * 1024 * 1024,
  scripts: 200,
  scriptsTotal: 15 * 1024 * 1024,
};

/** Réponses relevées par l'enregistreur de la page (évènement au nom tiré au hasard). */
export function listenLive(eventName: string): {
  take: () => LiveResponse[];
  /** L23 : adresses du JavaScript lu par fetch ou XHR (jamais gardé comme une réponse). */
  takeScripts: () => string[];
  /** Des demandes de la page sont en cours : elle charge encore ses données. */
  busy: () => boolean;
} {
  const byUrl = new Map<string, LiveResponse>();
  const jsRead = new Set<string>();
  let total = 0;
  let pending = 0;
  document.addEventListener(`${eventName}:busy`, (e) => {
    pending = Number((e as CustomEvent).detail) || 0;
  });
  // Demandes parties avant l'installation de cette écoute : l'enregistreur redonne le nombre courant
  document.dispatchEvent(new CustomEvent(`${eventName}:ask`));
  document.addEventListener(eventName, (e) => {
    try {
      const d = JSON.parse(String((e as CustomEvent).detail)) as Partial<LiveResponse>;
      if (typeof d.url !== 'string' || typeof d.body !== 'string') return;
      // L23 : du JavaScript lu par fetch ou XHR est un script à la demande, pas une réponse
      if (/(java|ecma)script/i.test(String(d.type ?? ''))) {
        if (jsRead.size < 4000) jsRead.add(d.url);
        return;
      }
      if (d.body.length > LIVE_LIMITS.response) return;
      const prev = byUrl.get(d.url);
      if (!prev && byUrl.size >= LIVE_LIMITS.responses) return;
      if (total - (prev?.body.length ?? 0) + d.body.length > LIVE_LIMITS.responsesTotal) return;
      total += d.body.length - (prev?.body.length ?? 0);
      byUrl.set(d.url, {
        method: 'GET',
        url: d.url,
        status: Number(d.status) || 200,
        type: String(d.type ?? 'application/json'),
        body: d.body,
      });
    } catch {
      /* détail illisible : ignoré */
    }
  });
  return { take: () => [...byUrl.values()], takeScripts: () => [...jsRead], busy: () => pending > 0 };
}

const absUrl = (u: string, base: string) => {
  try {
    return new URL(u, base).href;
  } catch {
    return '';
  }
};
const JS_TYPE =
  /^(|text\/javascript|application\/javascript|text\/ecmascript|application\/ecmascript|module)$/i;
const DATA_TYPE = /^application\/(ld\+)?json$/i;

const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
/** Lectures menées de front (voir inlineCssUrls de la copie fixe, lot 16, D18). */
const CSS_FETCH_POOL = 12;

/** Remplace les url(...) d'un CSS par des data: (images et polices), lues par douze, en une passe. */
async function inlineUrls(
  css: string,
  base: string,
  get: LiveFetch,
  /** 0.4.31 : ressources que la page a réellement chargées ; une autre n'est pas lue (voir `usedResources`). */
  used?: ReadonlySet<string>,
): Promise<string> {
  const urls = new Set<string>();
  for (const m of css.matchAll(CSS_URL))
    if (m[2] && !m[2].startsWith('data:') && !m[2].startsWith('#')) urls.add(m[2]);
  if (!urls.size) return css;
  const got = new Map<string, string>();
  const todo = [...urls];
  const worker = async () => {
    for (let u = todo.shift(); u !== undefined; u = todo.shift()) {
      const full = absUrl(u, base);
      const kind = /\.(woff2?|ttf|otf|eot)(\?|#|$)/i.test(full) ? 'font' : 'image';
      // Police ou image déclarée par une feuille de style mais jamais chargée par la page (autre graisse, autre
      // écran) : elle n'est pas écrite dans le document, comme une ressource illisible
      const wanted = /^https?:/.test(full) && (!used || used.has(full.split('#')[0]!));
      got.set(u, (wanted ? await get(full, kind) : null) ?? '');
    }
  };
  await Promise.all(Array.from({ length: Math.min(CSS_FETCH_POOL, todo.length) }, worker));
  return css.replace(CSS_URL, (whole: string, _q: string, u: string) =>
    got.has(u) ? whole.replace(u, () => got.get(u) ?? '') : whole,
  );
}

/** Catégorie d'un script (même classement que l'écran de vérification). */
function categoryOf(el: Element, pageUrl: string, src: string): LiveScript['category'] {
  const c = classifyRemoved(el, pageUrl);
  if (c?.group === 'trackingScripts') return 'tracking';
  if (c?.reason === 'scriptThirdParty') return 'third';
  // Même hôte mais autre port : une autre origine, donc un autre service (gardé seulement par l'auteur)
  try {
    if (
      src &&
      new URL(src).port !== new URL(pageUrl).port &&
      new URL(src).hostname === new URL(pageUrl).hostname
    )
      return 'third';
  } catch {
    /* adresse illisible : classement de l'écran de vérification */
  }
  return 'page';
}

/**
 * Enregistrement brut de la page : document source, scripts, réponses. Rend null sans source lisible (la
 * copie inerte reste alors seule, comme en v1).
 */
export async function collectLive(opts: {
  source: string | null;
  pageUrl: string;
  /**
   * Réponses relevées par l'enregistreur. Une fonction (0.4.28) : elles ne sont relevées qu'au moment de les
   * ranger, quand l'enregistrement est fait en même temps que la copie fixe (elle attend la fin de la copie).
   */
  recorded: LiveResponse[] | (() => Promise<LiveResponse[]>);
  get: LiveFetch;
  /** Adresses lues par la page avant l'enregistreur (performance), relues par le service de fond. */
  earlier?: string[] | (() => string[]);
  /**
   * 0.4.31 : ressources que la page a réellement chargées (`usedResources`). Les polices et images des feuilles de
   * style qui n'y sont pas ne sont pas écrites dans le document : sur un site réel, 20 polices déclarées pour 3
   * utilisées faisaient dépasser la limite de poids, et la page perdait sa version vivante. Absent : tout est gardé.
   */
  used?: ReadonlySet<string>;
  /** 0.4.29 : fichiers de code que la page a réellement chargés (`loadedCode`) : gardés avant les autres routes. */
  loaded?: readonly string[];
  /** L23 : adresses des scripts chargés par la page (laterScripts). Absent : `chunks` n'est pas produit. */
  later?: readonly string[];
  /** L20 : cadres écrits dans la source à laisser en place, marqués (id, adresse de leur attribut `src`). */
  marks?: ReadonlyArray<{ id: string; src: string }>;
  /** 0.4.5 : garder les cadres écrits vers une vidéo ou une carte admise. Absent : ils sont retirés. */
  embeds?: boolean;
  /** Vidéos de fond vues sur la page affichée (`backdropFrames`) : gardées avec l'adresse « de fond ». */
  backdrops?: readonly string[];
}): Promise<LiveRaw | null> {
  if (!opts.source) return null;
  const doc = new DOMParser().parseFromString(opts.source, 'text/html');
  const baseEl = doc.querySelector('base[href]');
  const base = baseEl
    ? absUrl(baseEl.getAttribute('href') ?? '', opts.pageUrl) || opts.pageUrl
    : opts.pageUrl;
  // L20 : les cadres gardés restent à leur place sous une marque ; tous les autres sont retirés
  markFrames(doc, base, opts.marks ?? []);
  // 0.4.5 : les cadres écrits vers une vidéo ou une carte admise restent aussi, adresse canonique
  const embeds = opts.embeds ? keepEmbeds(doc, base, new Set(opts.backdrops ?? [])) : new Set<Element>();
  for (const el of [...doc.querySelectorAll('iframe')])
    if (!el.hasAttribute('data-fd-frame') && !embeds.has(el)) el.remove();
  doc.querySelectorAll('base, meta[http-equiv], frame, object, embed, noscript').forEach((e) => e.remove());

  // Scripts : marques à leur place ; les données (JSON) restent écrites, elles ne s'exécutent pas
  const scripts: LiveScript[] = [];
  let missing = 0;
  let total = 0;
  for (const el of [...doc.querySelectorAll('script')]) {
    const type = (el.getAttribute('type') ?? '').trim();
    if (DATA_TYPE.test(type)) {
      // Bloc de données (configuration d'une application, données structurées) : il ne s'exécute pas, il reste
      // à sa place. Sauf s'il a une adresse (rien à garder) ou s'il pourrait fermer sa balise.
      if (el.hasAttribute('src') || /<\/script/i.test(el.textContent ?? '')) el.remove();
      continue;
    }
    if (!JS_TYPE.test(type) || el.hasAttribute('nomodule') || scripts.length >= LIVE_LIMITS.scripts) {
      el.remove();
      continue;
    }
    const src = el.getAttribute('src');
    const full = src ? absUrl(src, base) : '';
    const code = src ? (/^https?:/.test(full) ? await opts.get(full, 'js') : null) : (el.textContent ?? '');
    if (code === null || total + code.length > LIVE_LIMITS.scriptsTotal) {
      missing++;
      el.remove();
      continue;
    }
    total += code.length;
    const category = categoryOf(el, opts.pageUrl, full);
    const id = `s${scripts.length + 1}`;
    const module = /^module$/i.test(type);
    scripts.push({
      id,
      code,
      // D16 : aucun script bloqué (le champ reste pour les enregistrements déjà envoyés)
      keep: true,
      module: module || undefined,
      defer: (!module && !!src && (el.hasAttribute('defer') || el.hasAttribute('async'))) || undefined,
      source: src ? full : 'page',
      category,
    });
    const mark = doc.createElement('script');
    mark.setAttribute('data-fd-script', id);
    el.replaceWith(mark);
  }

  // D16 : modules importés par les modules de la page (morceaux chargés à la demande), lus et gardés. À la
  // lecture, une origine opaque ne peut pas les charger du site (CORS) : ils sont servis depuis la capture
  const modules: LiveModule[] = [];
  const seenMod = new Set<string>();
  // Deux passes : d'abord tout ce qu'il faut pour démarrer (imports statiques, de proche en proche), puis les
  // morceaux chargés à la demande et ce dont ils ont besoin. Une grosse application en a des centaines : la
  // limite ne doit pas écarter le démarrage au profit de pages jamais ouvertes
  const todo: Array<[string, string]> = scripts
    .filter((x) => x.module)
    .map((x) => [/^https?:/.test(x.source) ? x.source : base, x.code]);
  const lazy: string[] = [];
  const take = async (u: string, queue: Array<[string, string]>) => {
    if (seenMod.has(u)) return;
    seenMod.add(u);
    if (scripts.length + modules.length >= LIVE_LIMITS.scripts) {
      missing++;
      return;
    }
    const c = await opts.get(u, 'js');
    if (c === null || total + c.length > LIVE_LIMITS.scriptsTotal) {
      missing++;
      return;
    }
    total += c.length;
    modules.push({ url: u, code: c });
    queue.push([u, c]);
  };
  const walk = async (queue: Array<[string, string]>) => {
    while (queue.length) {
      const [from, code] = queue.shift()!;
      const found = moduleImportsSplit(code, from);
      for (const u of found.first) await take(u, queue);
      lazy.push(...found.lazy);
    }
  };
  await walk(todo);
  // 0.4.29 : parmi les morceaux chargés à la demande, ceux que la page a réellement chargés passent d'abord (la
  // route affichée, ses dépendances) ; les autres routes ensuite, jusqu'à la limite. Sans cela, une application de
  // plus de 200 fichiers perdait le module de la page affichée et restait vide à la lecture.
  const loaded = new Set(opts.loaded ?? []);
  const others: string[] = [];
  const drain = async (wanted: (u: string) => boolean) => {
    while (lazy.length) {
      const next: Array<[string, string]> = [];
      for (const u of lazy.splice(0)) {
        if (wanted(u)) await take(u, next);
        else others.push(u);
      }
      await walk(next);
    }
  };
  if (loaded.size) await drain((u) => loaded.has(u));
  lazy.push(...others.splice(0));
  await drain(() => true);

  // L23 : scripts classiques chargés à la demande (absents du document source), lus et gardés
  let chunks: LiveChunk[] | undefined;
  if (opts.later) {
    const known = new Set([...scripts.map((x) => x.source), ...modules.map((m) => m.url)]);
    const got = await collectChunks({
      candidates: opts.later,
      known,
      get: opts.get,
      total,
      totalMax: LIVE_LIMITS.scriptsTotal,
    });
    chunks = got.chunks;
    missing += got.missing;
    total += chunks.reduce((n, c) => n + c.code.length, 0);
  }

  // Feuilles de style intégrées ; les autres liens (préchargement, icônes) retirés
  for (const link of [...doc.querySelectorAll('link')]) {
    const rel = (link.getAttribute('rel') ?? '').toLowerCase();
    const href = absUrl(link.getAttribute('href') ?? '', base);
    // Lot 16 (D17) : une feuille de rechange (« alternate ») ou désactivée ne s'applique pas ; une feuille
    // réservée à un média (impression) garde sa condition, sinon elle s'appliquerait à l'écran
    const applied =
      /\bstylesheet\b/.test(rel) && !/\balternate\b/.test(rel) && !link.hasAttribute('disabled');
    if (applied && /^https?:/.test(href)) {
      const css = await opts.get(href, 'css');
      if (css) {
        const style = doc.createElement('style');
        const media = link.getAttribute('media');
        if (media) style.setAttribute('media', media);
        style.textContent = await inlineUrls(css, href, opts.get, opts.used);
        link.replaceWith(style);
        continue;
      }
    }
    link.remove();
  }
  for (const style of [...doc.querySelectorAll('style')])
    style.textContent = await inlineUrls(style.textContent ?? '', base, opts.get, opts.used);
  for (const el of [...doc.querySelectorAll<HTMLElement>('[style*="url("]')])
    el.setAttribute('style', await inlineUrls(el.getAttribute('style') ?? '', base, opts.get, opts.used));
  // Images intégrées ; médias et sources multiples retirés (la CSP n'admet que data:)
  let lostImage = false;
  for (const img of [...doc.querySelectorAll('img[src]')]) {
    const src = absUrl(img.getAttribute('src') ?? '', base);
    const data = /^https?:/.test(src) ? await opts.get(src, 'image') : null;
    if (data) img.setAttribute('src', data);
    else {
      // 0.4.34 : image non copiée, zone neutre à sa place (comme dans la copie fixe)
      markMissing(img);
      lostImage = true;
    }
    img.removeAttribute('srcset');
    img.removeAttribute('loading');
  }
  if (lostImage) {
    const rule = doc.createElement('style');
    rule.textContent = MISSING_CSS;
    (doc.head ?? doc.documentElement).appendChild(rule);
  }
  doc.querySelectorAll('picture source, video, audio').forEach((e) => e.remove());

  // Réponses : relevées par l'enregistreur, puis celles lues avant lui (performance), relues en GET
  const responses = [...(typeof opts.recorded === 'function' ? await opts.recorded() : opts.recorded)];
  const earlier = typeof opts.earlier === 'function' ? opts.earlier() : opts.earlier;
  const seen = new Set(responses.map((r) => r.url));
  let rtotal = responses.reduce((n, r) => n + r.body.length, 0);
  for (const u of earlier ?? []) {
    if (seen.has(u) || responses.length >= LIVE_LIMITS.responses) continue;
    seen.add(u);
    const got = await opts.get(u, 'data');
    if (!got) continue;
    try {
      const d = JSON.parse(got) as { type: string; status: number; body: string };
      if (rtotal + d.body.length > LIVE_LIMITS.responsesTotal) continue;
      rtotal += d.body.length;
      responses.push({ method: 'GET', url: u, status: d.status, type: d.type, body: d.body });
    } catch {
      /* réponse illisible : ignorée */
    }
  }

  return {
    url: opts.pageUrl,
    html: `<!doctype html>\n${doc.documentElement.outerHTML}`,
    scripts,
    modules,
    ...(chunks ? { chunks } : {}),
    responses,
    missing,
  };
}

/** 0.4.29 : fichiers de code (.js, .mjs) que le navigateur a chargés pour cette page, d'après ses mesures. */
export function loadedCode(perf: Performance = performance): string[] {
  try {
    return (perf.getEntriesByType('resource') as PerformanceResourceTiming[])
      .map((e) => e.name)
      .filter((u) => /^https?:/.test(u) && /\.m?js$/i.test(u.split(/[?#]/)[0] ?? ''));
  } catch {
    return [];
  }
}

/** Taille par défaut de la liste des ressources que garde le navigateur : pleine, elle ne dit plus tout. */
const TIMING_DEFAULT = 250;

/**
 * 0.4.31 : adresses (sans fragment) de tout ce que le navigateur a chargé pour cette page. `undefined` quand la
 * liste peut être incomplète (pleine, ou illisible) : dans le doute, rien n'est écarté.
 */
export function usedResources(perf: Performance = performance): Set<string> | undefined {
  try {
    const all = perf.getEntriesByType('resource');
    if (!all.length || all.length >= TIMING_DEFAULT) return undefined;
    return new Set(all.map((e) => e.name.split('#')[0]!));
  } catch {
    return undefined;
  }
}

/** Adresses lues par la page (fetch, XHR) avant que l'enregistreur ne soit en place. */
export function earlierReads(perf: Performance = performance): string[] {
  try {
    return (perf.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter((e) => e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest')
      .map((e) => e.name)
      .filter((u) => /^https?:/.test(u));
  } catch {
    return [];
  }
}

/** Paire « valeur d'origine → valeur neutre » déjà appliquée dans la copie inerte. */
export type Pair = readonly [string, string];

/** Échappe une chaîne pour la retrouver telle qu'elle est écrite dans un JSON. */
const jsonEscaped = (s: string) => JSON.stringify(s).slice(1, -1);

/** Remplace dans un texte les valeurs de la copie inerte, puis les motifs sûrs (e-mail, téléphone, IBAN, NIR). */
/** Compteur des remplacements, et valeurs que l'auteur a gardées (jamais remplacées, même détectées). */
interface Redaction {
  n: number;
  keep: ReadonlySet<string>;
}

function redactText(text: string, pairs: readonly Pair[], count: Redaction): string {
  let out = text;
  for (const [orig, masked] of pairs) {
    if (orig.length < 3 || !out.includes(orig)) continue;
    count.n += out.split(orig).length - 1;
    out = out.split(orig).join(masked);
  }
  const hits = matchText(out).filter(
    (m) =>
      m.type !== 'name' &&
      m.type !== 'address' &&
      m.type !== 'birthdate' &&
      !count.keep.has(out.slice(m.start, m.end).trim()),
  );
  for (const m of [...hits].reverse()) {
    out = out.slice(0, m.start) + neutralText(out.slice(m.start, m.end)) + out.slice(m.end);
    count.n++;
  }
  return out;
}

/** Valeurs d'un JSON : la clé sert de libellé (« nom », « email », « telephone »…). */
function redactJson(
  v: unknown,
  key: string,
  pairs: readonly Pair[],
  count: Redaction,
  readable: string,
): unknown {
  if (typeof v === 'string') {
    const type = labelType(key);
    // Une valeur que la copie inerte affiche telle quelle (jugée non personnelle dans son contexte) reste
    // lisible : la démo rejouée montre ce que montre la copie
    const shown = (v.trim().length >= 3 && readable.includes(v.trim())) || count.keep.has(v.trim());
    if (type && !shown && plausibleValue(type, v, { single: true })) {
      count.n++;
      return neutralText(v);
    }
    return redactText(v, pairs, count);
  }
  if (Array.isArray(v)) return v.map((x) => redactJson(x, key, pairs, count, readable));
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, redactJson(x, k, pairs, count, readable)]),
    );
  return v;
}

/** Remplace les données personnelles dans chaque chaîne d'une valeur JSON, sans regarder les clés. */
function redactValues(v: unknown, pairs: readonly Pair[], count: Redaction): unknown {
  if (typeof v === 'string') return redactText(v, pairs, count);
  if (Array.isArray(v)) return v.map((x) => redactValues(x, pairs, count));
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactValues(x, pairs, count)]));
  return v;
}

const DATA_BLOCK =
  /(<script\b[^>]*\btype=["']?application\/(?:ld\+)?json["']?[^>]*>)([\s\S]*?)(<\/script\s*>)/gi;
/**
 * Blocs de données du document (`<script type="application/json">`) : lus comme du JSON, pour remplacer aussi
 * une valeur écrite sous forme échappée (`\\u00e9`, `\\/`), que la recherche dans le texte ne voit pas. Le bloc
 * est réécrit en JSON, sans `<` (il ne peut pas fermer sa balise). Illisible : il reste traité comme du texte.
 *
 * Chaque valeur est traitée comme le texte du document (valeurs déjà remplacées dans la copie, e-mails,
 * téléphones…), et non d'après le nom de sa clé comme une réponse : ces blocs portent la configuration de
 * l'application, et une clé qui ressemble à un libellé (« intl-tel-input ») ferait remplacer une valeur dont
 * elle a besoin pour démarrer (mesuré sur un vrai CRM).
 */
function redactDataBlocks(html: string, pairs: readonly Pair[], count: Redaction): string {
  return html.replace(DATA_BLOCK, (whole: string, open: string, body: string, close: string) => {
    if (!body.trim()) return whole;
    try {
      const before = count.n;
      const data = redactValues(JSON.parse(body), pairs, count);
      // Rien de remplacé : le texte d'origine est gardé (relire puis réécrire abîmerait un très grand nombre,
      // par exemple un identifiant long écrit sans guillemets)
      const text = count.n === before ? body : JSON.stringify(data);
      return open + text.replace(/</g, '\\u003c') + close;
    } catch {
      return whole;
    }
  });
}

/**
 * Enregistrement prêt à l'envoi : données personnelles remplacées dans le document (texte et attributs) et
 * dans les réponses ; les valeurs que l'auteur a gardées ne figurent pas dans `pairs`.
 */
export function redactLive(
  raw: LiveRaw,
  pairs: readonly Pair[],
  /** Texte lisible des copies inertes de la capture (valeurs que la détection a laissées). */
  readable = '',
  /** Valeurs que l'auteur a gardées (« Garder ») : la détection automatique ne les remplace pas non plus. */
  kept: readonly string[] = [],
): LiveRaw & { piiReplaced: number } {
  const count: Redaction = { n: 0, keep: new Set(kept.map((x) => x.trim()).filter((x) => x.length >= 3)) };
  // Document : les paires sont cherchées telles quelles et sous leur forme échappée en HTML
  const htmlPairs: Pair[] = pairs.flatMap(([o, m]) => {
    const e = o.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return e === o ? [[o, m] as const] : [[o, m] as const, [e, m] as const];
  });
  // Les scripts écrits dans la page peuvent porter des données (état initial) : traités comme du texte
  const html = redactDataBlocks(redactText(raw.html, htmlPairs, count), pairs, count);
  const scripts = raw.scripts.map((s) =>
    s.source === 'page'
      ? {
          ...s,
          code: redactText(
            s.code,
            pairs.map(([o, m]) => [jsonEscaped(o), m] as const),
            count,
          ),
        }
      : s,
  );
  const responses = raw.responses.map((r) => {
    if (/json/i.test(r.type)) {
      try {
        return { ...r, body: JSON.stringify(redactJson(JSON.parse(r.body), '', pairs, count, readable)) };
      } catch {
        /* JSON invalide : traité comme du texte */
      }
    }
    // 0.4.29 : fragment HTML lu par la page : les valeurs y sont aussi cherchées sous leur forme échappée
    return { ...r, body: redactText(r.body, /html/i.test(r.type) ? htmlPairs : pairs, count) };
  });
  return { ...raw, html, scripts, responses, piiReplaced: count.n };
}

/** Texte lisible d'une copie inerte (balises, styles et scripts retirés). */
export function readableText(html: string): string {
  return html
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
}

/** Paires de la copie inerte (piiOriginals), hors valeurs gardées par l'auteur. */
/** Valeurs d'origine des données que l'auteur a gardées (pour redactLive). */
export function keptValues(
  originals: Record<string, { original?: string; texts?: string[] }> | undefined,
  kept: ReadonlySet<string>,
): string[] {
  return Object.entries(originals ?? {}).flatMap(([id, o]) =>
    kept.has(id) ? [...(o.original ? [o.original] : []), ...(o.texts ?? [])] : [],
  );
}

export function pairsOf(
  originals: Record<string, { original?: string; masked?: string; texts?: string[] }> | undefined,
  kept: ReadonlySet<string> = new Set(),
): Pair[] {
  const out: Pair[] = [];
  for (const [id, o] of Object.entries(originals ?? {})) {
    if (kept.has(id)) continue;
    if (o.original && o.masked) out.push([o.original, o.masked]);
    for (const t of o.texts ?? []) if (t.trim().length >= 3) out.push([t.trim(), neutralText(t.trim())]);
  }
  // Les plus longues d'abord : « Camille Durand » avant « Durand »
  return out.sort((a, b) => b[0].length - a[0].length);
}
