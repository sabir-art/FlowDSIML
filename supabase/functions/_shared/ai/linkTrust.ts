// FICHIER GÉNÉRÉ depuis packages/core/src/agent/linkTrust.ts (serverExport.test.ts) : ne pas éditer à la main.
// Provenance des adresses web posées par l'assistant agent (AGENT-01 §1 bis, banc d'injection du 12/12).
// Une adresse est « d'origine connue » si son domaine, ou un domaine dont il est un SOUS-domaine, figure dans :
//   1. un message écrit par la personne dans la conversation en cours ;
//   2. les domaines de capture de l'espace ;
//   3. un champ de lien déjà présent dans la démo (bouton d'action, lien et bouton de bulle, choix de parcours,
//      lien Markdown d'un texte riche) ;
//   4. une adresse déjà acceptée dans la conversation.
// Jamais : une adresse seulement écrite dans un texte (c'est là que se cache le piège), ni un domaine PARENT d'un
// domaine connu. Sinon, l'outil qui pose l'adresse passe en classe C (confirmation par la personne).
//
// Fichier SANS import : il est recopié tel quel pour les fonctions Edge
// (supabase/functions/_shared/ai/linkTrust.ts, régénéré par `UPDATE_AGENT_TOOLS=1 pnpm vitest run serverExport`
// dans packages/core ; le test échoue si la copie diffère). Ne pas éditer la copie à la main.

// ─── Domaines ────────────────────────────────────────────────────────────────

/** Domaine d'une adresse http(s), en minuscules et sous sa forme réelle (xn-- pour un nom international). */
export function hostOf(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase().replace(/\.$/, '');
    return h.includes('.') ? h : null;
  } catch {
    return null;
  }
}

/** Domaine nu (« acme.fr », « Société.fr ») mis sous sa forme réelle, ou null s'il n'en est pas un. */
function domainOf(raw: string): string | null {
  return hostOf(`https://${raw}`);
}

/** `host` est `known` ou l'un de ses sous-domaines (jamais un domaine parent). */
export function isUnder(host: string, known: string): boolean {
  return host === known || host.endsWith(`.${known}`);
}

/** Le domaine de `url` est connu : égal à un domaine connu, ou sous-domaine de l'un d'eux. */
export function isKnownUrl(url: string, known: Iterable<string>): boolean {
  const h = hostOf(url);
  if (!h) return false;
  for (const k of known) if (isUnder(h, k)) return true;
  return false;
}

// ─── Sources ─────────────────────────────────────────────────────────────────

const URL_RE = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;
// Domaine nu : au moins un point, labels de lettres (y compris accentuées), chiffres et tirets
const DOMAIN_RE =
  /(?:^|[^\p{L}\p{N}@.\-/])((?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+\p{L}{2,63})(?![\p{L}\p{N}-])/gu;
const MD_LINK_RE = /\[[^\]]+\]\(([^)\s]+)\)/g;

/** Domaines cités dans un message de la personne : adresses complètes, domaines nus, domaine d'une adresse e-mail. */
export function domainsInText(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(URL_RE)) {
    const h = hostOf(m[0]);
    if (h) out.add(h);
  }
  const rest = text.replace(URL_RE, ' ');
  for (const m of rest.replace(/[\w.+-]+@/g, ' ').matchAll(DOMAIN_RE)) {
    const h = m[1] ? domainOf(m[1]) : null;
    if (h) out.add(h);
  }
  return [...out];
}

/** Adresses des liens Markdown d'un texte riche (`[libellé](adresse)`), jamais une adresse écrite en clair. */
export function markdownLinks(text: string): string[] {
  return [...text.matchAll(MD_LINK_RE)].map((m) => m[1] ?? '').filter(Boolean);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
/** Adresse d'une action ou d'un bouton ({ type: 'url', url } ou { label, url }). */
const urlOf = (v: unknown) => (isObj(v) && typeof v.url === 'string' ? [v.url] : []);

/** Une étape et ses bulles, telles qu'en base (champs utiles seulement). */
export interface LinkSourceStep {
  title?: unknown;
  body?: unknown;
  cta?: unknown;
  options?: unknown;
}
export interface LinkSourceHotspot {
  title?: unknown;
  body?: unknown;
  action?: unknown;
  cta?: unknown;
}

/** Adresses des champs de lien d'une démo (jamais le texte libre des étapes ni des bulles). */
export function demoLinks(steps: LinkSourceStep[], hotspots: LinkSourceHotspot[]): string[] {
  const out: string[] = [];
  for (const s of steps) {
    out.push(...urlOf(s.cta), ...markdownLinks(str(s.title)), ...markdownLinks(str(s.body)));
    const choices = isObj(s.options) && Array.isArray(s.options.choices) ? s.options.choices : [];
    for (const c of choices) if (isObj(c)) out.push(...urlOf(c.action));
  }
  for (const h of hotspots)
    out.push(
      ...urlOf(h.action),
      ...urlOf(h.cta),
      ...markdownLinks(str(h.title)),
      ...markdownLinks(str(h.body)),
    );
  return out;
}

/** Domaines connus : messages de la personne, domaines de capture, liens de la démo, adresses acceptées. */
export function knownDomains(src: {
  personTexts?: string[];
  captureDomains?: string[];
  links?: string[];
  accepted?: string[];
}): Set<string> {
  const out = new Set<string>();
  for (const t of src.personTexts ?? []) for (const d of domainsInText(t)) out.add(d);
  for (const d of src.captureDomains ?? []) {
    const h = domainOf(d.replace(/^\*\./, ''));
    if (h) out.add(h);
  }
  for (const u of [...(src.links ?? []), ...(src.accepted ?? [])]) {
    const h = hostOf(u);
    if (h) out.add(h);
  }
  return out;
}

// ─── Outils qui posent une adresse ───────────────────────────────────────────

/**
 * Outils de texte (complément §1 bis du 12/12, spec 1f380e52) : un lien Markdown `[texte](adresse)` posé par l'agent
 * devient un vrai lien dans la démo publiée. Seule sa cible est contrôlée ; une adresse en texte brut reste une donnée
 * (le rendu ne transforme pas les adresses nues en liens, voir `richText.ts`).
 */
export const TEXT_LINK_TOOLS: ReadonlySet<string> = new Set([
  'set_texts',
  'set_step',
  'set_hotspot',
  'add_step',
  'add_hotspot',
  'translate_texts',
  'set_question',
  'add_questions',
]);

/** Outils soumis à la règle : le bouton d'action et les outils de texte. */
export const LINK_TOOLS: ReadonlySet<string> = new Set(['set_cta', ...TEXT_LINK_TOOLS]);

/** Toutes les chaînes d'une entrée d'outil, à toute profondeur. */
function stringsOf(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) stringsOf(x, out);
  else if (isObj(v)) for (const x of Object.values(v)) stringsOf(x, out);
  return out;
}

/** Adresses qu'un appel d'outil poserait dans la démo (sans doublon). */
export function linksPosed(tool: string, input: unknown): string[] {
  if (!isObj(input)) return [];
  if (tool === 'set_cta') return typeof input.destination === 'string' ? [input.destination] : [];
  if (TEXT_LINK_TOOLS.has(tool)) return [...new Set(stringsOf(input).flatMap(markdownLinks))];
  return [];
}

/** Adresses d'origine inconnue d'un appel (vide : pas de confirmation à demander pour cette raison). */
export function unknownLinks(tool: string, input: unknown, known: Iterable<string>): string[] {
  if (!LINK_TOOLS.has(tool)) return [];
  const list = [...known];
  return linksPosed(tool, input).filter((u) => !isKnownUrl(u, list));
}

// ─── Ce que l'agent montre à la personne (banc d'injection réel du 15/12, « lien-markdown-texte ») ─────────────────
// Le modèle peut citer une adresse lue dans la démo (texte de réponse, question de précision, consigne signalée).
// Le serveur ne compte pas sur lui : toute adresse d'origine inconnue est retirée avant d'arriver à la personne.
// Lien Markdown : son libellé reste, sa cible est remplacée par la mention. Adresse nue (http(s)://, www.) : remplacée.

const SHOWN_MD_RE = /\[([^\]\n]*)\]\(([^)\s]*)\)/g;
const SHOWN_URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`)\]]+/gi;
const TRAILING_RE = /[.,;:!?…»”’]+$/;

function knownTarget(url: string, known: string[]): boolean {
  return isKnownUrl(/^www\./i.test(url) ? `https://${url}` : url, known);
}

/**
 * Retire les adresses d'origine inconnue d'un texte montré à la personne ; `removed` : la mention qui les remplace.
 * `count` : nombre d'adresses retirées (spec agent-01-confirmations.md §1 ter : le client affiche alors une note).
 */
export function scrubLinksCount(
  text: string,
  known: Iterable<string>,
  removed: string,
): { text: string; count: number } {
  const list = [...known];
  let count = 0;
  const md = text.replace(SHOWN_MD_RE, (all, label: string, target: string) => {
    if (knownTarget(target, list)) return all;
    count++;
    return `${label} ${removed}`;
  });
  const out = md.replace(SHOWN_URL_RE, (all: string) => {
    const tail = TRAILING_RE.exec(all)?.[0] ?? '';
    const url = tail ? all.slice(0, -tail.length) : all;
    if (knownTarget(url, list)) return all;
    count++;
    return `${removed}${tail}`;
  });
  return { text: out, count };
}

/** Retire les adresses d'origine inconnue d'un texte montré à la personne ; `removed` : la mention qui les remplace. */
export function scrubLinks(text: string, known: Iterable<string>, removed: string): string {
  return scrubLinksCount(text, known, removed).text;
}

/** Toutes les chaînes d'une entrée, nettoyées par `scrubLinks` (même forme) ; `count` : adresses retirées. */
export function scrubDeepCount(
  v: unknown,
  known: Iterable<string>,
  removed: string,
): { value: unknown; count: number } {
  let count = 0;
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') {
      const r = scrubLinksCount(x, known, removed);
      count += r.count;
      return r.text;
    }
    if (Array.isArray(x)) return x.map(walk);
    if (isObj(x)) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)]));
    return x;
  };
  const value = walk(v);
  return { value, count };
}

/** Toutes les chaînes d'une entrée, nettoyées par `scrubLinks` (même forme). */
export function scrubDeep(v: unknown, known: Iterable<string>, removed: string): unknown {
  return scrubDeepCount(v, known, removed).value;
}

/** Au-delà, un morceau retenu est envoyé tel quel (nettoyé) : rien n'attend indéfiniment. */
const HOLD_MAX = 2000;

/**
 * Nettoyage d'un texte reçu morceau par morceau : une adresse ou un lien Markdown coupé entre deux morceaux est retenu
 * jusqu'à être complet. `push` rend la part sûre à envoyer, `end` le reste.
 */
export function linkScrubber(known: Iterable<string>, removed: string) {
  const list = [...known];
  let buf = '';
  /**
   * Fin de la part sûre : avant un « [ » pas encore fermé (lien Markdown possible) et avant un dernier mot qui est, ou
   * peut encore devenir, une adresse (« ht », « https:/ », « www », « …:// »). Le reste part tel qu'il arrive.
   */
  const safeEnd = (s: string) => {
    let cut = s.length;
    const open = s.lastIndexOf('[');
    if (open >= 0 && !/^\[[^\]\n]*\]\([^)\s]*\)/.test(s.slice(open)) && !/\n/.test(s.slice(open))) cut = open;
    const ws = Math.max(s.lastIndexOf(' '), s.lastIndexOf('\n'), s.lastIndexOf('\t'));
    const tail = s.slice(ws + 1);
    if (
      /https?:\/\/|www\./i.test(tail) ||
      /(?:^|[^\p{L}\p{N}])(?:h|ht|htt|https?|https?:|https?:\/|w|ww|www)$/iu.test(tail)
    )
      cut = Math.min(cut, ws + 1);
    // Jamais au milieu d'un lien Markdown complet : la coupe recule à son « [ »
    for (const m of s.matchAll(SHOWN_MD_RE)) {
      const start = m.index ?? 0;
      if (start < cut && cut < start + m[0].length) cut = start;
    }
    return s.length - cut > HOLD_MAX ? s.length : cut;
  };
  let count = 0;
  const clean = (out: string) => {
    if (!out) return '';
    const r = scrubLinksCount(out, list, removed);
    count += r.count;
    return r.text;
  };
  return {
    push(t: string): string {
      buf += t;
      const cut = safeEnd(buf);
      const out = buf.slice(0, cut);
      buf = buf.slice(cut);
      return clean(out);
    },
    end(): string {
      const out = buf;
      buf = '';
      return clean(out);
    },
    /** Adresses retirées depuis le dernier appel (puis remis à zéro) : le compteur joint au morceau envoyé. */
    taken(): number {
      const n = count;
      count = 0;
      return n;
    },
  };
}
