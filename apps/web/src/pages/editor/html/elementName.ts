// r109 B1 : nommer un élément de page HTML pour un humain (fil d'éléments, pastille de la barre flottante, titre de
// l'inspecteur, alertes de « Modifications de l'étape »). Une seule fonction, nomElement : le type en français
// selon la balise ou le rôle, suivi du texte visible entre guillemets. Le sélecteur technique reste en info-bulle.

/** Niveau du fil décrit par la page (htmlFrame) : balise, rôle ARIA, texte visible ou nom accessible. */
export interface ElNode {
  tag: string;
  role?: string;
  text?: string;
}

export type ElType =
  | 'page'
  | 'link'
  | 'button'
  | 'field'
  | 'image'
  | 'heading'
  | 'table'
  | 'row'
  | 'cell'
  | 'item'
  | 'menu'
  | 'main'
  | 'header'
  | 'footer'
  | 'form'
  | 'block'
  | 'text';

// ===== Type selon la balise ou le rôle (table de la spec B1) =====

const BY_TAG: Record<string, ElType> = {
  body: 'page',
  a: 'link',
  button: 'button',
  input: 'field',
  textarea: 'field',
  select: 'field',
  img: 'image',
  svg: 'image',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  table: 'table',
  tr: 'row',
  td: 'cell',
  th: 'cell',
  li: 'item',
  nav: 'menu',
  main: 'main',
  header: 'header',
  footer: 'footer',
  form: 'form',
  section: 'block',
  div: 'block',
  article: 'block',
};

export function elType(n: Pick<ElNode, 'tag' | 'role'>): ElType {
  if (n.role === 'button') return 'button';
  return BY_TAG[n.tag.toLowerCase()] ?? 'text';
}

/** Types qui portent leur texte dans le nom ; les conteneurs (bloc, zone, menu…) gardent le type seul. */
const WITH_TEXT = new Set<ElType>(['link', 'button', 'field', 'image', 'heading', 'cell', 'item', 'text']);

const MAX = 24;
/** Texte visible ramené à une ligne, coupé à 24 caractères avec « … ». */
export function clip(text: string | undefined): string {
  const s = (text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > MAX ? `${s.slice(0, MAX - 1).trimEnd()}…` : s;
}

type T = (key: string, o?: Record<string, unknown>) => string;

/** « Texte « 312 » », « Lien « Exporter » », ou le type seul sans texte. */
export function nomElement(n: ElNode, t: T): string {
  const type = elType(n);
  const label = t(`editor.html.types.${type}`);
  const text = WITH_TEXT.has(type) ? clip(n.text) : '';
  return text ? t('editor.html.named', { type: label, text }) : label;
}

// ===== Fil d'éléments : niveaux gardés =====

/**
 * Indices des niveaux du fil à afficher (du plus haut au sélectionné). « Page » d'abord, puis les derniers niveaux
 * utiles : un bloc sans texte est sauté, sauf le parent direct de l'élément. Au plus 4 niveaux.
 */
export function crumbLevels(nodes: ElNode[]): number[] {
  const last = nodes.length - 1;
  if (last < 0) return [];
  const useful = nodes
    .map((n, i) => ({ n, i }))
    .filter(({ n, i }) => {
      if (i === 0 || i >= last - 1) return true;
      const type = elType(n);
      return type !== 'block' && !(type === 'text' && !clip(n.text));
    })
    .map(({ i }) => i);
  if (useful.length <= 4) return useful;
  return [0, ...useful.slice(-3)];
}

// ===== Élément d'une modification enregistrée (sélecteur et texte d'avant) =====

/** Balise du dernier maillon d'un sélecteur CSS (« main > a.export:nth-of-type(2) » → « a »). */
export function tagOfSelector(sel: string): string {
  const lastPart =
    sel
      .trim()
      .split(/\s*[>+~\s]\s*/)
      .pop() ?? '';
  const m = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(lastPart);
  return m?.[1] ? m[1].toLowerCase() : 'div';
}

/** Nom d'un élément connu par son sélecteur et son texte d'avant (élément disparu, liste des modifications). */
export function nomDepuisSelecteur(sel: string, before: string | undefined, t: T): string {
  return nomElement({ tag: tagOfSelector(sel), text: before }, t);
}

/** Première lettre en minuscule, pour un nom repris au milieu d'une phrase (« … : lien « Exporter » »). */
export function enPhrase(nom: string): string {
  return nom.charAt(0).toLocaleLowerCase('fr') + nom.slice(1);
}

// ===== Élément sélectionné (fil décrit par la page, sinon sa balise et son texte) =====

/** Nom de l'élément sélectionné : son nœud décrit par la page, sinon sa balise et son texte. */
export function nomSelection(sel: { tag: string; text: string; nodes?: ElNode[] }, t: T): string {
  const last = sel.nodes?.[sel.nodes.length - 1];
  return nomElement(last ?? { tag: sel.tag, text: sel.text }, t);
}
