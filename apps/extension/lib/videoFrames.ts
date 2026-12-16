/**
 * r081 (retours du propriétaire du 16/12) : une vidéo de la page capturée devient une image fixe dans la copie
 * (l'image affichée au moment de la capture), jamais la vidéo entière. Avant : la vidéo était retirée et
 * laissait un cadre vide. L'image reste une image comme les autres : l'auteur peut la flouter dans l'éditeur.
 * Ordre : l'image en cours (lecture directe), sinon l'affiche de la vidéo (poster), sinon la zone de la vidéo
 * découpée dans une capture de l'onglet (vidéo d'un autre site, illisible directement).
 */

/** Image de la vidéo : data: URL, ou null (rien de lisible). */
export type FrameOf = (v: HTMLVideoElement) => string | null;

/** Image en cours, lue directement ; null si la vidéo vient d'un autre site sans autorisation, ou n'a pas d'image. */
export function currentFrame(v: HTMLVideoElement): string | null {
  if (v.readyState < 2 || !v.videoWidth || !v.videoHeight) return null;
  try {
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    return c.toDataURL('image/webp', 0.85);
  } catch {
    return null;
  }
}

/** Partie visible de la vidéo dans la fenêtre (px CSS), ou null si elle est hors champ. */
export function visibleRect(v: HTMLVideoElement): DOMRect | null {
  const r = v.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;
  if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return null;
  return r;
}

/** Découpe `rect` (px CSS) dans la capture de l'onglet `shot` (PNG de la fenêtre). */
export async function cropShot(shot: string, rect: DOMRect): Promise<string | null> {
  try {
    const img = new Image();
    img.src = shot;
    await img.decode();
    const k = img.naturalWidth / innerWidth;
    const x = Math.max(0, rect.left);
    const y = Math.max(0, rect.top);
    const w = Math.min(innerWidth, rect.right) - x;
    const h = Math.min(innerHeight, rect.bottom) - y;
    if (w < 8 || h < 8) return null;
    const c = document.createElement('canvas');
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    c.getContext('2d')?.drawImage(img, x * k, y * k, w * k, h * k, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.85);
  } catch {
    return null;
  }
}

/**
 * Images des vidéos de la page, avant le clonage : image en cours, ou zone découpée dans une capture de
 * l'onglet (une seule capture pour toutes, l'interface de l'extension masquée le temps de la prendre).
 * L'affiche (poster) est lue ensuite par la copie, comme les autres images.
 */
export async function videoFrames(
  videos: readonly HTMLVideoElement[],
  shot?: () => Promise<string | null>,
): Promise<Map<HTMLVideoElement, string>> {
  const out = new Map<HTMLVideoElement, string>();
  const rest: Array<[HTMLVideoElement, DOMRect]> = [];
  for (const v of videos) {
    const f = currentFrame(v);
    if (f) out.set(v, f);
    else if (!v.getAttribute('poster')) {
      const r = visibleRect(v);
      if (r) rest.push([v, r]);
    }
  }
  if (!rest.length || !shot) return out;
  const ui = [...document.querySelectorAll<HTMLElement>('[data-fd-ui]')];
  const was = ui.map((e) => e.style.visibility);
  ui.forEach((e) => (e.style.visibility = 'hidden'));
  let png: string | null = null;
  try {
    png = await shot();
  } finally {
    ui.forEach((e, i) => (e.style.visibility = was[i] ?? ''));
  }
  if (!png) return out;
  for (const [v, r] of rest) {
    const f = await cropShot(png, r);
    if (f) out.set(v, f);
  }
  return out;
}

/** Image fixe qui prend la place de la vidéo dans la copie : même taille, mêmes classes et style. */
export function frameImage(copy: Element, live: HTMLVideoElement, src: string): HTMLImageElement {
  const img = copy.ownerDocument.createElement('img');
  img.src = src;
  img.alt = live.getAttribute('aria-label') ?? live.getAttribute('title') ?? '';
  const r = live.getBoundingClientRect();
  if (r.width) img.width = Math.round(r.width);
  if (r.height) img.height = Math.round(r.height);
  img.setAttribute(
    'style',
    `${copy.getAttribute('style') ?? ''};object-fit:${getComputedStyle(live).objectFit || 'contain'}`,
  );
  if (copy.getAttribute('class')) img.setAttribute('class', copy.getAttribute('class')!);
  img.setAttribute('data-fd-video', '');
  return img;
}
