// Médiathèque (L18) : contrôle du type réel d'un fichier. Un SVG est nettoyé (svgSanitize.ts, même code que l'app). Le
// lecteur n'affiche un SVG qu'en <img> ou en fond CSS, jamais en ligne.
import { sanitizeSvg as cleanSvg } from './svgSanitize.ts';

export type Kind = 'logo' | 'image' | 'font';
export type Mime = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml' | 'font/woff2';

export const MAX_BYTES = 5 * 1024 * 1024;

export class MediaError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Type réel d'après les premiers octets (le type annoncé par le navigateur est ignoré). */
export function sniff(bytes: Uint8Array): Mime | null {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 4 && b[0] === 0x77 && b[1] === 0x4f && b[2] === 0x46 && b[3] === 0x32) return 'font/woff2';
  // WebP : conteneur RIFF (« RIFF », taille, « WEBP ») suivi d'un bloc VP8, VP8L ou VP8X
  if (
    b.length >= 16 &&
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50 &&
    b[12] === 0x56 &&
    b[13] === 0x50 &&
    b[14] === 0x38 &&
    (b[15] === 0x20 || b[15] === 0x4c || b[15] === 0x58)
  )
    return 'image/webp';
  const head = new TextDecoder().decode(b.subarray(0, 512)).replace(/^﻿/, '').trimStart();
  if (/^(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>[]*>\s*)*<svg[\s>]/i.test(head))
    return 'image/svg+xml';
  return null;
}

/** Dimensions d'un PNG (en-tête IHDR). */
export function pngSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 24) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const width = v.getUint32(16);
  const height = v.getUint32(20);
  return width > 0 && height > 0 && width <= 20000 && height <= 20000 ? { width, height } : null;
}

/** Dimensions d'un WebP (blocs VP8X, VP8L ou VP8), ou null si l'en-tête est tronqué ou incohérent. */
export function webpSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let width = 0;
  let height = 0;
  if (b[15] === 0x58) {
    // VP8X : largeur et hauteur moins 1, sur 24 bits
    width = 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16));
    height = 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16));
  } else if (b[15] === 0x4c) {
    // VP8L : signature 0x2f, puis 14 bits de largeur moins 1 et 14 bits de hauteur moins 1
    if (b[20] !== 0x2f) return null;
    const bits = v.getUint32(21, true);
    width = 1 + (bits & 0x3fff);
    height = 1 + ((bits >> 14) & 0x3fff);
  } else {
    // VP8 : code de début 9d 01 2a, puis largeur et hauteur sur 14 bits
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    width = v.getUint16(26, true) & 0x3fff;
    height = v.getUint16(28, true) & 0x3fff;
  }
  return width > 0 && height > 0 && width <= 20000 && height <= 20000 ? { width, height } : null;
}

/** SVG nettoyé (svgSanitize.ts), ou MediaError('SVG_REJECTED'). */
export function sanitizeSvg(src: string): string {
  const out = cleanSvg(src);
  if (out === null) throw new MediaError('SVG_REJECTED');
  return out;
}

/** Types acceptés par usage. */
export function allowed(kind: Kind, mime: Mime): boolean {
  return kind === 'font' ? mime === 'font/woff2' : mime !== 'font/woff2';
}

export const EXT: Record<Mime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'font/woff2': 'woff2',
};

// ===== Logo pris dans la médiathèque (retours client du 24/11 §3.1) =====
// Choisir un fichier de la médiathèque comme logo de l'espace ou du centre de formation en fait une COPIE
// à l'emplacement habituel du logo (bucket « branding »), avec les mêmes règles qu'un téléversement.
export type LogoTarget = 'workspace' | 'center';

/** Types et poids acceptés par emplacement : ceux du téléversement direct (Marque, Parcours de formation). */
export const LOGO_RULES: Record<LogoTarget, { mimes: Mime[]; maxBytes: number }> = {
  workspace: { mimes: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'], maxBytes: 2 * 1024 * 1024 },
  center: { mimes: ['image/png', 'image/webp', 'image/svg+xml'], maxBytes: 512 * 1024 },
};

/**
 * Vérifie les octets du fichier avant la copie : la signature est relue (le type enregistré ne fait pas
 * foi), le type et le poids doivent convenir à l'emplacement, un SVG est assaini de nouveau.
 * Lève MediaError('BAD_TYPE' | 'TOO_BIG' | 'SVG_REJECTED').
 */
export function logoCopy(
  bytes: Uint8Array,
  target: LogoTarget,
): { mime: Mime; ext: string; bytes: Uint8Array } {
  const rules = LOGO_RULES[target];
  const mime = sniff(bytes);
  if (!mime || !rules.mimes.includes(mime)) throw new MediaError('BAD_TYPE');
  let out = bytes;
  if (mime === 'image/svg+xml') {
    try {
      out = new TextEncoder().encode(sanitizeSvg(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    } catch (e) {
      throw new MediaError(e instanceof MediaError ? e.code : 'SVG_REJECTED');
    }
  }
  if (out.length > rules.maxBytes) throw new MediaError('TOO_BIG');
  return { mime, ext: EXT[mime], bytes: out };
}

/** Chemin du logo copié, au format attendu par chaque emplacement (voir center_draft_valid). */
export function logoPath(ws: string, target: LogoTarget, ext: string, rand: () => string): string {
  return target === 'workspace'
    ? `${ws}/logo-${rand()}.${ext}`
    : `${ws}/center-logo-${rand()
        .replace(/[^0-9a-z]/g, '')
        .slice(0, 12)}.${ext}`;
}
