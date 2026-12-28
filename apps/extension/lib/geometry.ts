import { readableLabel } from '@flowdsiml/core';
/** Géométrie pure (testée) : conversion des coordonnées de la page en coordonnées relatives (0–1). */
export interface Viewport {
  width: number;
  height: number;
}
export interface PxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface RelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const round = (v: number) => Math.round(v * 10000) / 10000;

export function toRelRect(r: PxRect, vp: Viewport): RelRect | null {
  if (vp.width <= 0 || vp.height <= 0) return null;
  const x1 = clamp01(r.left / vp.width);
  const y1 = clamp01(r.top / vp.height);
  const x2 = clamp01((r.left + r.width) / vp.width);
  const y2 = clamp01((r.top + r.height) / vp.height);
  if (x2 - x1 <= 0 || y2 - y1 <= 0) return null;
  return { x: round(x1), y: round(y1), w: round(x2 - x1), h: round(y2 - y1) };
}

/**
 * Zone de hotspot pour un clic : la boîte de l'élément si elle est raisonnable,
 * sinon une petite zone centrée sur le point cliqué.
 */
/** Vrai si la bulle désignera l'élément cliqué lui-même ; sinon elle désigne le point du clic (élément trop petit ou trop grand). */
export function usableTarget(el: PxRect | null, vp: Viewport): boolean {
  return (
    !!el && el.width >= 8 && el.height >= 8 && el.width <= vp.width * 0.6 && el.height <= vp.height * 0.5
  );
}

export function hotspotRect(click: { x: number; y: number }, el: PxRect | null, vp: Viewport): RelRect {
  const fallback = 32;
  const usable = usableTarget(el, vp);
  const r: PxRect = usable
    ? el!
    : { left: click.x - fallback / 2, top: click.y - fallback / 2, width: fallback, height: fallback };
  return (
    toRelRect(r, vp) ?? {
      x: round(clamp01(click.x / vp.width)),
      y: round(clamp01(click.y / vp.height)),
      w: 0.02,
      h: 0.02,
    }
  );
}

/** Libellé lisible de l'élément cliqué (bouton, lien, champ…). */
export function elementLabel(info: {
  text?: string | null;
  ariaLabel?: string | null;
  placeholder?: string | null;
  title?: string | null;
  alt?: string | null;
}): string {
  // L63 : libellé accessible, puis texte visible court ; jamais un sélecteur ni des textes collés
  // (chaîne vide alors : « Cliquez ici »)
  return readableLabel([info.ariaLabel, info.text, info.placeholder, info.title, info.alt]);
}

/** r080 : genre de la saisie (valeur cachée : mot de passe, donnée personnelle, autre ; search : recherche sans nom). */
export type TypedKind =
  'password' | 'email' | 'phone' | 'name' | 'address' | 'birthdate' | 'other' | 'search';

/** r080 (recette UX du 16/12) : début de phrase quand la valeur tapée n'est pas montrée. */
const HIDDEN: Record<Exclude<TypedKind, 'search'>, string> = {
  password: 'Saisissez votre mot de passe',
  email: 'Saisissez votre adresse e-mail',
  phone: 'Saisissez votre numéro de téléphone',
  name: 'Saisissez votre nom',
  address: 'Saisissez votre adresse',
  birthdate: 'Saisissez votre date de naissance',
  other: 'Saisissez du texte',
};

/** Lot 15 (P4) : genre de l'élément cliqué, pour la phrase d'une bulle quand il n'a pas de nom. */
export type ClickKind = 'button' | 'link' | 'field' | 'icon';

/** Phrase d'un clic sur un élément sans nom : elle dit au moins ce qu'il est (spec lot 15, P4). */
const NAMELESS: Record<'fr' | 'en', Record<ClickKind | 'other', string>> = {
  fr: {
    button: 'Cliquez sur ce bouton',
    link: 'Cliquez sur ce lien',
    field: 'Cliquez dans ce champ',
    icon: 'Cliquez sur cette icône',
    other: 'Cliquez ici',
  },
  en: {
    button: 'Click this button',
    link: 'Click this link',
    field: 'Click in this field',
    icon: 'Click this icon',
    other: 'Click here',
  },
};

export function defaultHotspotTitle(
  label: string,
  locale: 'fr' | 'en' = 'fr',
  typed?: string,
  kind?: TypedKind,
  element?: ClickKind,
): string {
  // r080 : texte tapé dans un champ, une étape de saisie et non un clic ; titres sans point final
  if (typed !== undefined) {
    const where = label ? ` dans «\u00a0${label}\u00a0»` : '';
    if (typed)
      return `Saisissez «\u00a0${typed}\u00a0»${where || (kind === 'search' ? ' dans la recherche' : ' dans ce champ')}`;
    return `${HIDDEN[kind && kind !== 'search' ? kind : 'other']}${where}`;
  }
  if (!label) return NAMELESS[locale][element ?? 'other'];
  return locale === 'en' ? `Click “${label}”` : `Cliquez sur «\u00a0${label}\u00a0»`;
}

/** r080 : valeur tapée montrée dans la bulle, sur une ligne et courte ; vide si elle ne doit pas l'être. */
export function typedShown(value: string, opts: { sensitive: boolean; personal: boolean }): string {
  const v = value.replace(/\s+/g, ' ').trim();
  if (!v || opts.sensitive || opts.personal) return '';
  return v.length > 40 ? `${v.slice(0, 39)}…` : v;
}

/**
 * Recette du petit lot UX (ROUGE) : fenêtre réellement capturée, en pixels CSS, lue sur l'image. Une barre
 * du navigateur peut s'ouvrir entre le clic et la capture (bandeau de débogage, barre de téléchargement) :
 * la zone de contenu rétrécit par le bas, la page garde son haut. Les zones, mesurées au clic en pixels,
 * doivent alors être ramenées à la hauteur de l'image, pas à celle du clic. L'échelle est lue sur l'image, d'après
 * sa largeur. Mêmes proportions que la fenêtre du clic : elle est gardée. Taille inexpliquée : null, l'image n'est
 * pas gardée.
 */
export function capturedViewport(
  atClick: Viewport,
  dpr: number,
  image: { width: number; height: number },
): Viewport | null {
  const scale = image.width / atClick.width;
  const h = image.height / scale;
  if (Math.abs(h - atClick.height) <= 2) return atClick;
  // Hauteur différente : admise seulement si la largeur est bien celle de la page, à la densité de l'écran ou à 1.
  // 4 points d'écart admis : Chrome arrondit la largeur de la fenêtre quand la densité n'est pas entière
  const sameWidth = [dpr, 1].some((d) => Math.abs(image.width - atClick.width * d) <= 4 * Math.max(1, d));
  if (!sameWidth) return null;
  return { width: atClick.width, height: Math.round(h) };
}
