import { embedFrame, embedOfTag, isBackdrop } from '@flowdsiml/core';
import type { LiveRaw } from './liveCapture';

/**
 * L20 (docs/tech/vivant-scripts-et-cadres.md §3.2) : cadres (iframes) du MÊME site dans l'enregistrement vivant
 * (`frames: [{ id, url?, el?, live?, fixed? }]`, 10 au plus, un seul niveau).
 *  - cadre avec une adresse de la même origine que la page : rejoué avec ses scripts (`live`), sa copie sans
 *    script (`fixed`, celle du lot 17) en repli ;
 *  - cadre sans adresse, rempli par un script (éditeur de texte) : sa copie fixe seule, retrouvée par
 *    l'attribut `id` de l'élément (`el`) ;
 *  - cadre d'un autre site : jamais gardé.
 * Un cadre écrit dans le document source garde sa place dans le document de la page, sous la marque
 * `<iframe data-fd-frame="f1">`.
 */

// ===== Formes =====
/** Cadre relevé à la capture (gardé dans le navigateur jusqu'à l'envoi). */
export interface RawFrame {
  id: string;
  /** Numéro du bloc qui tient lieu du cadre dans la copie fixe de la page (lot 17). */
  box: string;
  /** Styles du cadre, limités à ce bloc. */
  css: string;
  url?: string;
  el?: string;
  live?: LiveRaw;
}
/** Cadre copié dans la page par le lot 17, tel que la copie le rend. */
export interface CopiedFrame {
  frame: HTMLIFrameElement;
  id: string;
  css: string;
}
export interface PickedFrame {
  id: string;
  box: string;
  css: string;
  frame: HTMLIFrameElement;
  url?: string;
  el?: string;
  /** Adresse écrite dans l'attribut `src` (absolue) : sert à retrouver le cadre dans le document source. */
  src?: string;
}

export const FRAME_LIMITS = {
  count: 10,
  scriptsTotal: 15 * 1024 * 1024,
  responsesTotal: 10 * 1024 * 1024,
  total: 30 * 1024 * 1024,
};
/** Attributs qu'un cadre marqué garde (la réception n'en garde pas d'autre). */
const MARK_ATTRS = ['id', 'name', 'title', 'class', 'style', 'width', 'height'];
const EL_ID = /^[A-Za-z][\w:.-]{0,99}$/;

const abs = (u: string, base: string) => {
  try {
    return new URL(u, base).href;
  } catch {
    return '';
  }
};
/** Même origine : protocole, hôte et port. */
export function sameOrigin(a: string, b: string): boolean {
  try {
    const x = new URL(a);
    const y = new URL(b);
    return /^https?:$/.test(x.protocol) && x.origin === y.origin;
  } catch {
    return false;
  }
}

// ===== Quels cadres =====
/**
 * Classe un cadre : avec une adresse de la même origine (`url`), ou sans adresse et nommé par son attribut
 * `id` (`el`). Tout le reste (autre site, cadre vide sans identifiant) n'est pas gardé.
 */
export function frameKind(
  f: { src: string | null; innerUrl: string; elId: string },
  pageUrl: string,
): { url: string; src: string } | { el: string } | null {
  const src = f.src ? abs(f.src, pageUrl) : '';
  // Sans adresse écrite : créé vide puis rempli par un script (son document prend alors l'adresse de la page,
  // ce n'est pas une adresse à lui). Gardé en copie fixe, retrouvé par l'attribut `id` de l'élément.
  if (!/^https?:/i.test(src)) return EL_ID.test(f.elId) ? { el: f.elId } : null;
  // Avec une adresse : le document affiché doit être de la même origine que la page
  if (!/^https?:/i.test(f.innerUrl) || !sameOrigin(f.innerUrl, pageUrl)) return null;
  return { url: f.innerUrl, src };
}

/** Cadres à garder, parmi ceux que la copie fixe a recopiés (même ordre, 10 au plus). */
export function pickFrames(copied: readonly CopiedFrame[], pageUrl: string): PickedFrame[] {
  const out: PickedFrame[] = [];
  for (const c of copied) {
    if (out.length >= FRAME_LIMITS.count) break;
    let innerUrl = '';
    try {
      innerUrl = c.frame.contentDocument?.URL ?? '';
    } catch {
      continue;
    }
    const kind = frameKind({ src: c.frame.getAttribute('src'), innerUrl, elId: c.frame.id }, pageUrl);
    if (!kind) continue;
    out.push({ id: `f${out.length + 1}`, box: c.id, css: c.css, frame: c.frame, ...kind });
  }
  return out;
}

// ===== Marques dans le document source de la page =====
/**
 * Dans le document source : chaque cadre écrit qui correspond à un cadre gardé devient
 * `<iframe data-fd-frame="f1">` (attributs sûrs seulement, jamais `src`, `srcdoc`, `sandbox` ni `allow`). Les
 * autres cadres sont retirés par l'appelant. Une marque déjà présente dans la source ne vaut rien.
 */
export function markFrames(
  doc: Document,
  base: string,
  marks: ReadonlyArray<{ id: string; src: string }>,
): void {
  for (const el of doc.querySelectorAll('[data-fd-frame]')) el.removeAttribute('data-fd-frame');
  const left = [...marks];
  for (const el of [...doc.querySelectorAll('iframe[src]')]) {
    const at = left.findIndex((m) => m.src === abs(el.getAttribute('src') ?? '', base));
    if (at < 0) continue;
    const [m] = left.splice(at, 1);
    const mark = doc.createElement('iframe');
    for (const name of MARK_ATTRS) {
      const v = el.getAttribute(name);
      if (v !== null) mark.setAttribute(name, v);
    }
    mark.setAttribute('data-fd-frame', m!.id);
    el.replaceWith(mark);
  }
}

// ===== Cadres d'un autre site admis : vidéos et cartes =====
/** Attributs qu'un cadre admis garde, en plus de son adresse canonique. */
const EMBED_ATTRS = ['id', 'title', 'class', 'style', 'width', 'height'];

/** Repère d'une vidéo admise, le même sur la page affichée et dans son document source. */
const embedKey = (e: { service: string; id: string }) => `${e.service}:${e.id}`;

/** Attributs de la balise, noms en minuscules : ce que lit la décision commune (`embedOfTag`). */
function tagAttrs(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of el.getAttributeNames()) out[name.toLowerCase()] = el.getAttribute(name) ?? '';
  return out;
}

/**
 * Sur la page AFFICHÉE : les vidéos admises qui servent de fond (`isBackdrop`, critères de rendu de la liste
 * commune : sans clic, ou coupée des deux côtés par son conteneur). La page du client n'est jamais modifiée.
 */
export function backdropFrames(doc: Document, base: string): Array<{ el: Element; key: string }> {
  const out: Array<{ el: Element; key: string }> = [];
  for (const el of [...doc.querySelectorAll('iframe')]) {
    const embed = embedFrame(el.getAttribute('src') ?? '', base);
    if (embed?.kind === 'video' && embed.id && isBackdrop(el)) out.push({ el, key: embedKey(embed) });
  }
  return out;
}

/**
 * Copie fixe : `tabindex="-1"` sur la copie de chaque vidéo de fond (`map` : nœud affiché → sa copie). Le service
 * en fait sa marque de fond ; aucune marque n'est écrite ici.
 */
export function markBackdrops(doc: Document, base: string, map: ReadonlyMap<Node, Node>): void {
  for (const { el } of backdropFrames(doc, base)) {
    const copy = map.get(el);
    if (copy instanceof Element) copy.setAttribute('tabindex', '-1');
  }
}

/**
 * Dans le document source : un cadre écrit vers une vidéo ou une carte admise (`embedOfTag`, liste commune de
 * `packages/core`) reste à sa place, avec son adresse canonique et ses attributs sûrs seulement. Rend les cadres
 * gardés ; l'appelant retire tous les autres. La décision n'est jamais prise ici : la liste n'existe qu'à un endroit.
 * `backdrops` : vidéos vues en fond sur la page affichée (`backdropFrames`) ; elles sont signalées à la décision
 * commune par `tabindex="-1"`, qui rend alors l'adresse « de fond ».
 */
export function keepEmbeds(doc: Document, base: string, backdrops?: ReadonlySet<string>): Set<Element> {
  const kept = new Set<Element>();
  for (const el of [...doc.querySelectorAll('iframe[src]')]) {
    if (el.hasAttribute('data-fd-frame')) continue;
    const attrs = tagAttrs(el);
    const plain = embedOfTag(attrs, base);
    if (!plain) continue;
    const embed =
      backdrops?.has(embedKey(plain)) && plain.kind === 'video'
        ? (embedOfTag({ ...attrs, tabindex: '-1' }, base) ?? plain)
        : plain;
    const clean = doc.createElement('iframe');
    clean.setAttribute('src', embed.src);
    for (const name of EMBED_ATTRS) {
      const v = el.getAttribute(name);
      if (v !== null) clean.setAttribute(name, v);
    }
    el.replaceWith(clean);
    kept.add(clean);
  }
  return kept;
}

// ===== Enregistrement vivant de chaque cadre =====
/**
 * Enregistre chaque cadre à adresse comme une page (`collect` : collectLive appliqué au cadre). Les octets des
 * cadres comptent dans les totaux de la page : au-delà d'un plafond, le cadre garde sa copie fixe seule.
 */
export async function collectFrames(opts: {
  picked: readonly PickedFrame[];
  /** Octets déjà pris par la page : scripts (avec modules et chunks), réponses, et en tout. */
  used: { scripts: number; responses: number; total: number };
  collect: (f: PickedFrame & { url: string }) => Promise<LiveRaw | null>;
}): Promise<RawFrame[]> {
  const used = { ...opts.used };
  const out: RawFrame[] = [];
  for (const f of opts.picked) {
    const raw: RawFrame = {
      id: f.id,
      box: f.box,
      css: f.css,
      ...(f.url ? { url: f.url } : {}),
      ...(f.el ? { el: f.el } : {}),
    };
    if (f.url) {
      const live = await opts.collect({ ...f, url: f.url }).catch(() => null);
      if (live) {
        const w = liveWeight(live);
        if (
          used.scripts + w.scripts <= FRAME_LIMITS.scriptsTotal &&
          used.responses + w.responses <= FRAME_LIMITS.responsesTotal &&
          used.total + w.total <= FRAME_LIMITS.total
        ) {
          used.scripts += w.scripts;
          used.responses += w.responses;
          used.total += w.total;
          raw.live = live;
        }
      }
    }
    out.push(raw);
  }
  return out;
}

/** Poids d'un enregistrement, comme la réception le compte. */
export function liveWeight(l: Pick<LiveRaw, 'html' | 'scripts' | 'modules' | 'chunks' | 'responses'>): {
  scripts: number;
  responses: number;
  total: number;
} {
  const sum = (xs: ReadonlyArray<{ code?: string; body?: string }> | undefined) =>
    (xs ?? []).reduce((n, x) => n + (x.code ?? x.body ?? '').length, 0);
  const scripts = sum(l.scripts) + sum(l.modules) + sum(l.chunks);
  const responses = sum(l.responses);
  return { scripts, responses, total: l.html.length + scripts + responses };
}

// ===== Copie fixe d'un cadre, en document complet =====
/**
 * Document complet, sans script, fait du bloc qui tient lieu du cadre dans la copie fixe de la page (déjà
 * nettoyée, données personnelles déjà remplacées). `null` si le bloc n'y est plus.
 */
export function fixedFrame(pageHtml: string, box: string, css: string): string | null {
  const doc = new DOMParser().parseFromString(pageHtml, 'text/html');
  const el = [...doc.querySelectorAll('[data-fd-frame]')].find(
    (e) => e.getAttribute('data-fd-frame') === box,
  );
  if (!el) return null;
  for (const s of [...el.querySelectorAll('script, iframe, frame, object, embed, base')]) s.remove();
  const out = document.implementation.createHTMLDocument('');
  const meta = out.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  const style = out.createElement('style');
  // Le bloc occupe tout le cadre : sa taille en pixels venait de la page
  style.textContent = `${css}\nhtml,body{margin:0;height:100%}\n[data-fd-frame]{width:100%!important;height:100%!important;border:0!important}`;
  out.head.append(meta, style);
  out.body.appendChild(out.importNode(el, true));
  return `<!doctype html>\n${out.documentElement.outerHTML}`;
}
