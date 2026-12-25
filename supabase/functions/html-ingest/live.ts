// Sandbox v2, étape 3 (docs/tech/sandbox-v2.md §3.5 règle 7) : contrôle d'un enregistrement « vivant »
// envoyé par l'extension. Logique pure, sans réseau (testée par live.test.ts).
//  * Le document garde ses scripts sous forme de marques <script data-fd-script="sN"></script> ; tout autre
//    <script>, et toute balise <meta http-equiv> (rafraîchissement vers une autre adresse), est retiré.
//    Exception : un bloc de données (type application/json ou ld+json exactement, sans src, contenu en JSON) reste.
//  * Scripts acceptés seulement s'ils sont déclarés et marqués dans le document ; tailles et types bornés.
//  * Réponses : GET seulement, adresse http(s), 1 Mo par réponse, 300 au plus et 10 Mo en tout.
//  * Modules importés par les modules de la page (D16) : adresse http(s), comptés dans les bornes des scripts.
//  * Scripts classiques chargés à la demande (chunks, L23) : adresse http(s), 2 000 au plus, dans le total des octets
//    de scripts.
//  * Cadres du même site (frames, L20) : 10 au plus, un seul niveau, mêmes contrôles et mêmes totaux que la page ; copie
//    fixe passée par le nettoyage commun. Dans le document, un <iframe> ne reste que marqué, sans adresse ni contenu.
//    Exception : vidéo ou carte admise (embedFrame.ts), sous son adresse canonique, sans aucun autre droit.
//  * Une adresse signalée par Safe Browsing bloque le script (keep = false) ou retire la réponse.
// Ce contrôle borne ce qui est stocké ; il ne bloque aucun script (D16 : aucune CSP à la lecture).

import { embedOfTag } from './embedFrame.ts';

export const LIVE_MAX = {
  html: 10 * 1024 * 1024,
  scripts: 200,
  chunks: 2000,
  script: 3 * 1024 * 1024,
  scriptsTotal: 15 * 1024 * 1024,
  responses: 300,
  response: 1024 * 1024,
  responsesTotal: 10 * 1024 * 1024,
  frames: 10,
  record: 30 * 1024 * 1024,
};

export type Category = 'page' | 'third' | 'tracking';
export interface LiveScriptIn {
  id: string;
  code: string;
  keep: boolean;
  module?: boolean;
  /** Script différé (defer, async) : exécuté après le document à la lecture. */
  defer?: boolean;
  source?: string;
  category: Category;
}
/** Module importé par un module de la page (D16), servi depuis la capture à la lecture. */
export interface LiveModuleIn {
  url: string;
  code: string;
}
/** Script classique chargé à la demande par la page (L23), servi depuis la capture à la lecture. */
export type LiveChunkIn = LiveModuleIn;
export interface LiveResponseIn {
  method?: string;
  url: string;
  status: number;
  type: string;
  body: string;
}
/** Cadre du même site (L20) : document rejoué (live), copie fixe sans script (fixed), ou les deux. */
export interface LiveFrameIn {
  id: string;
  url?: string;
  /** Attribut id de l'élément, pour un cadre créé vide et rempli par un script. */
  el?: string;
  live?: LiveRecord;
  fixed?: string;
}
export interface LiveRecord {
  url: string;
  html: string;
  scripts: LiveScriptIn[];
  modules: LiveModuleIn[];
  chunks: LiveChunkIn[];
  frames?: LiveFrameIn[];
  responses: LiveResponseIn[];
}
/** Fiche d'un script dans steps.html_meta.live (jamais son code). */
export interface ScriptCard {
  id: string;
  source: string;
  category: Category;
  keep: boolean;
  bytes: number;
}

const enc = new TextEncoder();
const size = (s: string) => enc.encode(s).length;
const httpUrl = (u: unknown): u is string =>
  typeof u === 'string' && u.length <= 2000 && /^https?:\/\/[^\s]+$/i.test(u);

export type LiveError = 'BAD_REQUEST' | 'TOO_BIG';

// ───────────────────────── Blocs de données ─────────────────────────

// Même règle que packages/player-core/src/liveData.ts (comparée par live.test.ts). Les données personnelles y sont
// remplacées avant l'envoi, comme dans le reste du document (extension, redactLive).
const TYPES = new Set(['application/json', 'application/ld+json']);
/** Attributs tels que le navigateur les écrit (nom="valeur"), et rien d'autre. */
const ATTRS = /^(?:\s+[a-z][a-z0-9_:.-]*="[^"<>]*")*\s*$/i;
const ATTR = /\s([a-z][a-z0-9_:.-]*)="([^"<>]*)"/gi;
const KEPT = /^(?:type|id|class|name|data-[a-z0-9_.-]+)$/;

/**
 * Bloc de données réécrit, ou chaîne vide. Le type doit être exactement l'un des deux admis (ni autre casse, ni espace,
 * ni paramètre, ni second attribut type), sans src, et le contenu se lire en JSON. Le texte est gardé tel quel (un grand
 * nombre relu puis réécrit perdrait des chiffres), « < » mis à part : il ne peut plus fermer la balise.
 */
export function dataBlock(attrs: string, text: string): string {
  if (!ATTRS.test(attrs)) return '';
  const all = [...attrs.matchAll(ATTR)].map((m) => ({ name: m[1]!.toLowerCase(), value: m[2]! }));
  const types = all.filter((a) => a.name === 'type');
  if (types.length !== 1 || !TYPES.has(types[0]!.value) || all.some((a) => a.name === 'src')) return '';
  try {
    JSON.parse(text);
  } catch {
    return '';
  }
  const kept = all.filter((a) => KEPT.test(a.name)).map((a) => ` ${a.name}="${a.value}"`);
  return `<script${kept.join('')}>${text.replace(/</g, '\\u003c')}</script>`;
}

// ───────────────────────── Cadres du même site ─────────────────────────

/** Nettoyage d'une copie fixe (html, adresse) ; null si elle n'est pas inerte. Fourni par index.ts (sanitizePage). */
export type CleanFixed = (html: string, url: string) => string | null;

const FRAME_ID = /^f[0-9]{1,2}$/;
const FRAME_ATTRS = /\s(id|name|title|class|style|width|height)="([^"]*)"/gi;

/** Attributs gardés d'une vidéo ou d'une carte : jamais srcdoc, sandbox, allow, name ni on*. */
const TAG = /^(?:\s+[a-z][a-z0-9_:.-]*(?:="[^"]*")?)*\s*$/i;
const TAG_ATTR = /\s([a-z][a-z0-9_:.-]*)(?:="([^"]*)")?/gi;
const EMBED_ATTRS = new Set(['id', 'title', 'class', 'style', 'width', 'height']);

/** Vidéo ou carte d'un autre site : balise réécrite avec l'adresse canonique, ou chaîne vide. */
export function embedTag(attrs: string, pageUrl: string): string {
  if (!TAG.test(attrs)) return '';
  const all = [...attrs.matchAll(TAG_ATTR)].map((m) => ({ name: m[1]!.toLowerCase(), value: m[2] ?? '' }));
  if (all.filter((a) => a.name === 'src').length !== 1) return '';
  const f = embedOfTag(
    Object.fromEntries(all.map((a) => [a.name, a.name === 'src' ? a.value.replace(/&amp;/g, '&') : a.value])),
    pageUrl,
  );
  if (!f) return '';
  const kept = all
    .filter((a) => EMBED_ATTRS.has(a.name))
    .map((a) => ` ${a.name}="${a.value.replace(/</g, '&lt;')}"`);
  return `<iframe src="${f.src.replace(/&/g, '&amp;')}"${kept.join('')}></iframe>`;
}

/**
 * Balises <iframe> du document : celles d'un cadre déclaré restent, réduites à leur place et leur taille, et les vidéos
 * et cartes admises (keep les met de côté : le retrait des balises non fermées, à la fin, les prendrait).
 */
function markFrames(
  html: string,
  ids: ReadonlySet<string>,
  url: string,
  keep: (tag: string) => string,
): string {
  return html
    .replace(/<iframe\b((?:[^>"]|"[^"]*")*)>[\s\S]*?<\/iframe\s*>/gi, (_m, attrs: string) => {
      const id = /\sdata-fd-frame="(f[0-9]{1,2})"/.exec(attrs)?.[1];
      if (!id) return keep(embedTag(attrs, url));
      if (!ids.has(id)) return '';
      const kept = [...attrs.matchAll(FRAME_ATTRS)].map((a) => ` ${a[1]!.toLowerCase()}="${a[2]}"`);
      return `<iframe data-fd-frame="${id}"${kept.join('')}></iframe>`;
    })
    .replace(/<iframe\b(?!\sdata-fd-frame="f[0-9]{1,2}")(?:[^>"]|"[^"]*")*>?/gi, '');
}

function parseFrames(v: unknown, pageUrl: string, clean: CleanFixed): LiveFrameIn[] | { error: LiveError } {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return { error: 'BAD_REQUEST' };
  if (v.length > LIVE_MAX.frames) return { error: 'TOO_BIG' };
  const origin = new URL(pageUrl).origin;
  const out: LiveFrameIn[] = [];
  for (const f of v as Array<Record<string, unknown>>) {
    if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !FRAME_ID.test(f.id))
      return { error: 'BAD_REQUEST' };
    if (out.some((x) => x.id === f.id)) return { error: 'BAD_REQUEST' };
    // Même site seulement : un cadre d'un autre site n'est ni lu ni rejoué
    if (f.url !== undefined && (!httpUrl(f.url) || new URL(f.url).origin !== origin))
      return { error: 'BAD_REQUEST' };
    if (f.el !== undefined && (typeof f.el !== 'string' || !f.el || f.el.length > 200))
      return { error: 'BAD_REQUEST' };
    const frame: LiveFrameIn = { id: f.id, url: f.url as string | undefined, el: f.el as string | undefined };
    if (f.live !== undefined) {
      if (!frame.url || !f.live || typeof f.live !== 'object') return { error: 'BAD_REQUEST' };
      // Un seul niveau : les cadres d'un cadre ne sont pas gardés
      const r = parseLive({ ...f.live, url: frame.url, frames: undefined }, clean);
      if ('error' in r) return r;
      frame.live = r.record;
    }
    if (f.fixed !== undefined) {
      if (typeof f.fixed !== 'string') return { error: 'BAD_REQUEST' };
      if (size(f.fixed) > LIVE_MAX.html) return { error: 'TOO_BIG' };
      frame.fixed = clean(f.fixed, frame.url ?? pageUrl) ?? undefined;
    }
    if (frame.live || frame.fixed) out.push(frame);
  }
  return out;
}

// ───────────────────────── Enregistrement ─────────────────────────

/** Octets des scripts (page, modules, à la demande) et des réponses, cadres compris. */
function totals(r: LiveRecord): { scripts: number; responses: number } {
  const sum = (l: string[]) => l.reduce((n, x) => n + size(x), 0);
  const t = {
    scripts: sum([...r.scripts, ...r.modules, ...r.chunks].map((x) => x.code)),
    responses: sum(r.responses.map((x) => x.body)),
  };
  for (const f of r.frames ?? []) {
    if (!f.live) continue;
    const c = totals(f.live);
    t.scripts += c.scripts;
    t.responses += c.responses;
  }
  return t;
}

/** Contrôle la forme et les tailles ; rend l'enregistrement nettoyé ou une erreur. */
export function parseLive(
  v: unknown,
  clean: CleanFixed = () => null,
): { record: LiveRecord } | { error: LiveError } {
  if (!v || typeof v !== 'object') return { error: 'BAD_REQUEST' };
  const o = v as Record<string, unknown>;
  if (!httpUrl(o.url) || typeof o.html !== 'string' || !o.html) return { error: 'BAD_REQUEST' };
  if (size(o.html) > LIVE_MAX.html) return { error: 'TOO_BIG' };
  if (!Array.isArray(o.scripts) || !Array.isArray(o.responses)) return { error: 'BAD_REQUEST' };
  if (o.scripts.length > LIVE_MAX.scripts || o.responses.length > LIVE_MAX.responses)
    return { error: 'TOO_BIG' };

  const scripts: LiveScriptIn[] = [];
  const ids = new Set<string>();
  let total = 0;
  for (const s of o.scripts as Array<Record<string, unknown>>) {
    if (!s || typeof s !== 'object') return { error: 'BAD_REQUEST' };
    const id = String(s.id ?? '');
    if (!/^s[0-9]{1,4}$/.test(id) || ids.has(id)) return { error: 'BAD_REQUEST' };
    if (typeof s.code !== 'string' || typeof s.keep !== 'boolean') return { error: 'BAD_REQUEST' };
    if (!['page', 'third', 'tracking'].includes(String(s.category))) return { error: 'BAD_REQUEST' };
    const bytes = size(s.code);
    if (bytes > LIVE_MAX.script) return { error: 'TOO_BIG' };
    total += bytes;
    ids.add(id);
    scripts.push({
      id,
      code: s.code,
      keep: s.keep,
      module: s.module === true,
      defer: s.defer === true || undefined,
      source: typeof s.source === 'string' ? s.source.slice(0, 200) : 'page',
      category: s.category as Category,
    });
  }
  // Modules : comptés avec les scripts (nombre et octets)
  const modules: LiveModuleIn[] = [];
  const rawModules = o.modules === undefined ? [] : o.modules;
  if (!Array.isArray(rawModules)) return { error: 'BAD_REQUEST' };
  if (scripts.length + rawModules.length > LIVE_MAX.scripts) return { error: 'TOO_BIG' };
  for (const m of rawModules as Array<Record<string, unknown>>) {
    if (!m || typeof m !== 'object' || !httpUrl(m.url) || typeof m.code !== 'string')
      return { error: 'BAD_REQUEST' };
    const bytes = size(m.code);
    if (bytes > LIVE_MAX.script) return { error: 'TOO_BIG' };
    total += bytes;
    modules.push({ url: m.url, code: m.code });
  }
  // Scripts à la demande : leur propre nombre, même total d'octets ; une adresse n'est gardée qu'une fois
  const chunks: LiveChunkIn[] = [];
  const rawChunks = o.chunks === undefined ? [] : o.chunks;
  if (!Array.isArray(rawChunks)) return { error: 'BAD_REQUEST' };
  if (rawChunks.length > LIVE_MAX.chunks) return { error: 'TOO_BIG' };
  const seen = new Set<string>();
  for (const c of rawChunks as Array<Record<string, unknown>>) {
    if (!c || typeof c !== 'object' || !httpUrl(c.url) || typeof c.code !== 'string')
      return { error: 'BAD_REQUEST' };
    if (seen.has(c.url)) continue;
    seen.add(c.url);
    const bytes = size(c.code);
    if (bytes > LIVE_MAX.script) return { error: 'TOO_BIG' };
    total += bytes;
    chunks.push({ url: c.url, code: c.code });
  }
  if (total > LIVE_MAX.scriptsTotal) return { error: 'TOO_BIG' };

  const responses: LiveResponseIn[] = [];
  let rtotal = 0;
  for (const r of o.responses as Array<Record<string, unknown>>) {
    if (!r || typeof r !== 'object') return { error: 'BAD_REQUEST' };
    const method = String(r.method ?? 'GET').toUpperCase();
    // Seules les lectures sont gardées : une écriture ne se rejoue jamais (succès fictif à la lecture)
    if (method !== 'GET') continue;
    if (!httpUrl(r.url) || typeof r.body !== 'string') return { error: 'BAD_REQUEST' };
    const status = Number(r.status);
    if (!Number.isInteger(status) || status < 100 || status > 599) return { error: 'BAD_REQUEST' };
    const bytes = size(r.body);
    if (bytes > LIVE_MAX.response) return { error: 'TOO_BIG' };
    rtotal += bytes;
    responses.push({
      method: 'GET',
      url: r.url,
      status,
      type: String(r.type ?? 'application/octet-stream').slice(0, 200),
      body: r.body,
    });
  }
  if (rtotal > LIVE_MAX.responsesTotal) return { error: 'TOO_BIG' };

  const frames = parseFrames(o.frames, o.url, clean);
  if ('error' in frames) return frames;

  // Document : seules les marques de scripts déclarés restent ; meta http-equiv retirées
  // Blocs de données mis de côté : le retrait des balises non fermées, plus bas, les prendrait pour du code
  const blocks: string[] = [];
  const token = `fd-${crypto.randomUUID()}-`;
  const aside = (tag: string) => (tag ? `${token}${blocks.push(tag) - 1};` : '');
  const cleaned = markFrames(o.html, new Set(frames.map((f) => f.id)), o.url, aside)
    .replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '')
    .replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_m, attrs: string, body: string) => {
      const id = /\bdata-fd-script="(s[0-9]{1,4})"/.exec(attrs)?.[1];
      if (id) return ids.has(id) && !body.trim() ? `<script data-fd-script="${id}"></script>` : '';
      return aside(dataBlock(attrs, body));
    })
    // Balise <script> non fermée : tout ce qui suit serait du code ; refus
    .replace(/<script\b(?![^>]*data-fd-script=)[^>]*>/gi, '');
  const html = cleaned.replace(new RegExp(`${token}(\\d+);`, 'g'), (_m, n: string) => blocks[Number(n)]!);
  const marked = new Set([...html.matchAll(/data-fd-script="(s[0-9]{1,4})"/g)].map((m) => m[1]!));
  const record: LiveRecord = {
    url: o.url,
    html,
    // Un script déclaré mais absent du document n'a pas de place : il n'est pas gardé
    scripts: scripts.filter((s) => marked.has(s.id)),
    modules,
    chunks,
    ...(frames.length ? { frames } : {}),
    responses,
  };
  const t = totals(record);
  if (t.scripts > LIVE_MAX.scriptsTotal || t.responses > LIVE_MAX.responsesTotal) return { error: 'TOO_BIG' };
  if (size(JSON.stringify(record)) > LIVE_MAX.record) return { error: 'TOO_BIG' };
  return { record };
}

/** Dossier d'une adresse : « https://site.example/js/app.js?v=2 » → « https://site.example/js/ ». */
const folder = (u: string) => new URL('.', u).href;

/**
 * Adresses à vérifier par Safe Browsing : source des scripts (si adresse), dossiers des scripts à la demande (un par
 * dossier : 2 000 adresses dépasseraient le délai de la vérification) et réponses.
 */
export function liveUrls(r: LiveRecord): string[] {
  const out = new Set<string>();
  for (const f of r.frames ?? []) {
    if (f.url) out.add(f.url);
    if (f.live) for (const u of liveUrls(f.live)) out.add(u);
  }
  for (const s of r.scripts) if (s.source && /^https?:\/\//i.test(s.source)) out.add(s.source);
  for (const c of r.chunks) out.add(folder(c.url));
  for (const x of r.responses) out.add(x.url);
  return [...out].slice(0, 300);
}

/** Applique le verdict Safe Browsing : script signalé bloqué, réponse ou dossier de scripts signalé retiré. */
export function applyFlags(r: LiveRecord, flagged: Set<string>): LiveRecord {
  const frames = r.frames
    ?.filter((f) => !f.url || !flagged.has(f.url))
    .map((f) => (f.live ? { ...f, live: applyFlags(f.live, flagged) } : f));
  return {
    ...r,
    ...(frames ? { frames } : {}),
    scripts: r.scripts.map((s) => (s.source && flagged.has(s.source) ? { ...s, keep: false } : s)),
    chunks: r.chunks.filter((c) => !flagged.has(folder(c.url))),
    responses: r.responses.filter((x) => !flagged.has(x.url)),
  };
}

/** Fiches des scripts et compteurs pour steps.html_meta.live. */
export function liveMeta(r: LiveRecord): { scripts: ScriptCard[]; responses: number } {
  return {
    scripts: r.scripts.map((s) => ({
      id: s.id,
      source: s.source ?? 'page',
      category: s.category,
      keep: s.keep,
      bytes: size(s.code),
    })),
    responses: r.responses.length,
  };
}
