/**
 * Noms des étapes d'une capture HTML (spec UX lot 15, P3 ; remplace le format « · après « … » » du lot B).
 * Trois règles, dans l'ordre :
 *  1. Titre nettoyé : sans le nom du site écrit après « - », « | », « · » ou « — » quand il est le même
 *     sur toutes les pages, puis coupé à 40 caractères avec « … ».
 *  2. Titre déjà pris par une étape précédente : le libellé du clic qui a mené à la page, s'il fait
 *     30 caractères au plus (« SIGN IN » s'écrit « Sign in »).
 *  3. Sinon (0.4.31) : la fin de l'adresse de la page, rendue lisible (« /docs/getting-started » donne
 *     « Getting started »), quand le site garde le même titre sur toutes ses routes.
 *  4. Dernier recours : « Titre (2) ».
 * Deux étapes ne portent jamais le même nom. Le nom reste modifiable dans l'éditeur.
 */

// ───────────────────────── 1. Titre nettoyé ─────────────────────────

export const NAME_MAX = 40;
export const CLICK_MAX = 30;

/** Ce qui suit le dernier séparateur d'un titre (« Clients - Mon CRM » → « Mon CRM »), sinon ''. */
function siteSuffix(name: string): string {
  const m = /^(.+\S)\s+[-|·—]\s+(\S[^-|·—]*)$/.exec(name);
  return m ? m[2]!.trim() : '';
}

/** Nom du site commun à toutes les pages (deux pages au moins), sinon ''. */
function sharedSite(names: string[]): string {
  if (names.length < 2) return '';
  const first = siteSuffix(names[0]!);
  return first && names.every((n) => siteSuffix(n) === first) ? first : '';
}

const cut = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** Titres sans le nom du site qu'ils partagent, coupés à 40 caractères. */
export function cleanTitles(names: string[]): string[] {
  const site = sharedSite(names);
  return names.map((n) => {
    const bare = site ? n.replace(/\s+[-|·—]\s+[^-|·—]*$/, '').trim() : n.trim();
    return cut(bare || n.trim(), NAME_MAX);
  });
}

// ───────────────────────── 2. Libellé du clic ─────────────────────────

/** Libellé tout en capitales → casse de phrase. Un sigle court (« OK », « FAQ ») reste tel quel. */
export function sentenceCase(label: string): string {
  const letters = label.replace(/[^\p{L}]/gu, '');
  const shout = letters.length > 0 && label === label.toUpperCase() && label !== label.toLowerCase();
  if (!shout || (letters.length <= 4 && !/\s/.test(label))) return label;
  const low = label.toLowerCase();
  return low.replace(/\p{L}/u, (c) => c.toUpperCase());
}

// ───────────────────────── 3. Fin de l'adresse ─────────────────────────

/**
 * Dernier segment du chemin, lisible : « /docs/getting-started.html » → « Getting started ». Rien pour une adresse
 * sans chemin, un identifiant (chiffres, suite de lettres et de chiffres sans mot) ou un segment trop long.
 */
export function addressName(url: string | undefined): string {
  let path = '';
  try {
    path = new URL(url ?? '').pathname;
  } catch {
    return '';
  }
  const last = path.split('/').filter(Boolean).pop() ?? '';
  let seg = last;
  try {
    seg = decodeURIComponent(last);
  } catch {
    /* segment mal encodé : gardé tel quel */
  }
  const words = seg
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[-_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words || words.length > CLICK_MAX) return '';
  // Identifiant : aucun mot de trois lettres, ou des chiffres mêlés aux lettres (« a81f3c », « 117857 »)
  if (!/\p{L}{3}/u.test(words) || /^\S*\d\S*$/.test(words)) return '';
  return words.replace(/\p{L}/u, (c) => c.toUpperCase());
}

// ───────────────────────── 4. Noms distincts ─────────────────────────

export function distinctNames(pages: Array<{ name: string; clickLabel?: string; url?: string }>): string[] {
  const titles = cleanTitles(pages.map((p) => p.name));
  const out: string[] = [];
  const taken = new Set<string>();
  titles.forEach((title, i) => {
    let name = title;
    if (taken.has(name)) {
      const before = sentenceCase((i > 0 ? pages[i - 1]!.clickLabel : '')?.replace(/\s+/g, ' ').trim() ?? '');
      if (before && before.length <= CLICK_MAX && !taken.has(before)) name = before;
      else {
        // 0.4.31 : le site garde le même titre sur toutes ses routes : la fin de l'adresse distingue la page
        const where = addressName(pages[i]!.url);
        if (where && !taken.has(where)) name = where;
      }
    }
    for (let n = 2; taken.has(name); n++) name = `${title} (${n})`;
    taken.add(name);
    out.push(name);
  });
  return out;
}
