/**
 * Masques d'une capture (flou, pixels, aplat) dessinés dans un canvas : le même rendu pour l'image publiée, l'aperçu de
 * l'éditeur et celui du lecteur avant publication.
 * La zone est d'abord réduite à quelques blocs, puis agrandie. Un bloc fait au moins la moitié du petit côté de la zone,
 * quel que soit le réglage : l'intensité choisie ne fait qu'ajouter. Changer ce rendu : monter la version des images
 * masquées (apps/web/src/lib/publishMasks.ts et une migration).
 */
import {
  MASK_RADIUS,
  MASK_TINT_ALPHA,
  maskIntensity,
  maskPixelBlock,
  maskTintColor,
  type Mask,
} from '@flowdsiml/manifest';

type Box = { x: number; y: number; w: number; h: number };
export type MaskZone = Partial<Mask> & Box;

/** Texte lisible (noir ou blanc) sur une couleur de masque. */
export function textOn(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#080808' : '#FFFFFF';
}

/** Zone en pixels du canvas, jusqu'à son dernier pixel. `frame` : cadre de l'étape, dont la zone est une part. */
export function maskBox(b: Box, frame: Box): Box {
  const x = Math.floor(frame.x + b.x * frame.w);
  const y = Math.floor(frame.y + b.y * frame.h);
  return {
    x,
    y,
    w: Math.max(1, Math.ceil(frame.x + (b.x + b.w) * frame.w) - x),
    h: Math.max(1, Math.ceil(frame.y + (b.y + b.h) * frame.h) - y),
  };
}

/** Côté d'un bloc et rayon du flou, en pixels du canvas (pur, testé). `scale` : largeur du cadre sur 1 280 px. */
export function maskStrength(b: Partial<Mask>, box: { w: number; h: number }, scale: number) {
  const side = Math.min(box.w, box.h);
  const tuned = typeof b.intensity === 'number';
  if (b.style === 'pixels')
    return { block: Math.max(tuned ? Math.max(8, maskPixelBlock(b) * scale) : 12, side / 2), blur: 0 };
  return {
    block: Math.max(16, side / 2),
    blur: Math.max(tuned ? Math.max(1, maskIntensity(b) * scale) : 6, side / 4),
  };
}

/** Forme de la zone, ajoutée au tracé en cours. */
export function maskPath(ctx: CanvasRenderingContext2D, b: Partial<Mask>, box: Box, scale: number) {
  const { x, y, w, h } = box;
  if (b.shape === 'ellipse') {
    ctx.moveTo(x + w, y + h / 2);
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (b.shape === 'rounded') ctx.roundRect(x, y, w, h, Math.min(MASK_RADIUS * scale, w / 2, h / 2));
  else ctx.rect(x, y, w, h);
}

/** Dessine un masque sur ce que le canvas contient déjà. */
export function drawMask(ctx: CanvasRenderingContext2D, b: MaskZone, frame: Box) {
  // EXT-02 §6.2 : les réglages sont donnés à l'échelle d'un cadre de 1 280 px de large
  const scale = frame.w / 1280;
  const box = maskBox(b, frame);
  const { x, y, w, h } = box;
  ctx.save();
  ctx.beginPath();
  maskPath(ctx, b, box, scale);
  ctx.clip();
  if (b.style === 'solid') {
    ctx.fillStyle = /^#[0-9a-fA-F]{6}$/.test(b.color ?? '') ? b.color! : '#2A2F3A';
    ctx.fillRect(x, y, w, h);
    if (b.text) {
      const size = Math.max(10, Math.min(h * 0.45, 28 * scale));
      ctx.font = `600 ${size}px system-ui, sans-serif`;
      ctx.fillStyle = textOn(ctx.fillStyle as string);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, x + w / 2, y + h / 2, w - 8);
    }
    ctx.restore();
    return;
  }
  const { block, blur } = maskStrength(b, box, scale);
  const small = document.createElement('canvas');
  // Nombre de blocs arrondi vers le bas : un bloc n'est jamais plus fin que prévu
  small.width = Math.max(1, Math.floor(w / block + 1e-6));
  small.height = Math.max(1, Math.floor(h / block + 1e-6));
  const sctx = small.getContext('2d')!;
  // Vraie moyenne de chaque bloc
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, small.width, small.height);
  // Pavés : agrandis sans lissage. Flou : zone remplacée d'abord, puis adoucie.
  ctx.imageSmoothingEnabled = b.style !== 'pixels';
  ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
  if (blur) {
    ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
    ctx.filter = 'none';
  }
  const tint = maskTintColor(b);
  if (tint) {
    ctx.globalAlpha = MASK_TINT_ALPHA;
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

/** Image ajoutée à une capture, prête à être dessinée : place dans le cadre, opacité, coins et ombre. */
export type DrawnLayer = Box & {
  image: CanvasImageSource;
  opacity?: number;
  rounded?: boolean;
  shadow?: boolean;
};
/** Coins arrondis et ombre d'une image ajoutée, à l'échelle d'un cadre de 1 280 px. */
const LAYER = { radius: 12, shadow: { y: 4, blur: 12, color: 'rgba(16, 24, 40, 0.18)' } };

/** Dessine une image ajoutée, coupée au cadre de l'étape. */
export function drawLayer(ctx: CanvasRenderingContext2D, l: DrawnLayer, frame: Box) {
  const scale = frame.w / 1280;
  const w = Math.max(1, Math.round(l.w * frame.w));
  const h = Math.max(1, Math.round(l.h * frame.h));
  const tile = document.createElement('canvas');
  tile.width = w;
  tile.height = h;
  const tctx = tile.getContext('2d')!;
  if (l.rounded) {
    tctx.beginPath();
    tctx.roundRect(0, 0, w, h, Math.min(LAYER.radius * scale, w / 2, h / 2));
    tctx.clip();
  }
  tctx.drawImage(l.image, 0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(frame.x, frame.y, frame.w, frame.h);
  ctx.clip();
  ctx.globalAlpha = Math.min(100, Math.max(10, l.opacity ?? 100)) / 100;
  if (l.shadow) {
    ctx.shadowColor = LAYER.shadow.color;
    ctx.shadowBlur = LAYER.shadow.blur * scale;
    ctx.shadowOffsetY = LAYER.shadow.y * scale;
  }
  ctx.drawImage(tile, Math.round(frame.x + l.x * frame.w), Math.round(frame.y + l.y * frame.h));
  ctx.restore();
}

/**
 * Aperçu des masques avant publication : dans `out`, transparent ailleurs, les zones telles que l'image publiée les
 * montrera. `out` a la taille du cadre de l'étape en pixels de la capture.
 */
export function previewMasks(
  out: HTMLCanvasElement,
  image: HTMLImageElement,
  { masks, layers = [], crop = null }: { masks: MaskZone[]; layers?: DrawnLayer[]; crop?: Box | null },
) {
  const work = document.createElement('canvas');
  work.width = image.naturalWidth;
  work.height = image.naturalHeight;
  const wctx = work.getContext('2d')!;
  wctx.drawImage(image, 0, 0);
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const frame = { x: c.x * work.width, y: c.y * work.height, w: c.w * work.width, h: c.h * work.height };
  for (const l of layers) drawLayer(wctx, l, frame);
  for (const m of masks) drawMask(wctx, m, frame);
  out.width = Math.max(1, Math.round(frame.w));
  out.height = Math.max(1, Math.round(frame.h));
  const ctx = out.getContext('2d')!;
  ctx.beginPath();
  for (const m of masks) {
    const box = maskBox(m, frame);
    const at = { ...box, x: box.x - Math.round(frame.x), y: box.y - Math.round(frame.y) };
    maskPath(ctx, m, at, frame.w / 1280);
  }
  ctx.clip();
  ctx.drawImage(work, -Math.round(frame.x), -Math.round(frame.y));
}

/** Groupes de zones qui se touchent (rangs), chacun avec la boîte qui les contient, en pixels de l'image. Pur, testé. */
export function maskGroups(
  masks: Box[],
  image: { w: number; h: number },
): Array<{ box: Box; masks: number[] }> {
  const groups: Array<{ box: Box; masks: number[] }> = [];
  masks.forEach((m, i) => {
    let one = { box: maskBox(m, { x: 0, y: 0, ...image }), masks: [i] };
    // Une zone peut en relier plusieurs : on recommence tant que la boîte grandit
    for (;;) {
      const k = groups.findIndex(
        ({ box: b }) =>
          b.x < one.box.x + one.box.w &&
          one.box.x < b.x + b.w &&
          b.y < one.box.y + one.box.h &&
          one.box.y < b.y + b.h,
      );
      if (k < 0) break;
      const [g] = groups.splice(k, 1);
      const x = Math.min(g!.box.x, one.box.x);
      const y = Math.min(g!.box.y, one.box.y);
      one = {
        box: {
          x,
          y,
          w: Math.max(g!.box.x + g!.box.w, one.box.x + one.box.w) - x,
          h: Math.max(g!.box.y + g!.box.h, one.box.y + one.box.h) - y,
        },
        masks: [...g!.masks, ...one.masks].sort((a, b) => a - b),
      };
    }
    groups.push(one);
  });
  return groups;
}

/**
 * Aperçu d'un seul groupe de zones (maskGroups), même rendu que l'image publiée : sur une page de plusieurs milliers de pixels,
 * déplacer une zone ne redessine qu'elle. `out` prend la taille de la boîte.
 */
export function previewGroup(out: HTMLCanvasElement, image: HTMLImageElement, masks: MaskZone[], box: Box) {
  const frame = { x: -box.x, y: -box.y, w: image.naturalWidth, h: image.naturalHeight };
  const work = document.createElement('canvas');
  work.width = box.w;
  work.height = box.h;
  const wctx = work.getContext('2d')!;
  wctx.drawImage(image, -box.x, -box.y);
  for (const m of masks) drawMask(wctx, m, frame);
  out.width = box.w;
  out.height = box.h;
  const ctx = out.getContext('2d')!;
  ctx.beginPath();
  for (const m of masks) maskPath(ctx, m, maskBox(m, frame), frame.w / 1280);
  ctx.clip();
  ctx.drawImage(work, 0, 0);
}
