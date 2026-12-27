/**
 * Contenu d'un fichier image, lu dans ses octets (pur, testé). Une image publiée ou importée ne garde que son image : tout
 * bloc qui n'y sert pas (description, appareil, vignette intégrée, données ajoutées après la fin…) la fait refaire.
 * Liste de ce qui est admis, et non de ce qui est refusé : un bloc inconnu compte comme étranger à l'image.
 */
const PNG_BLOCKS = new Set(
  'IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP sBIT bKGD pHYs acTL fcTL fdAT cICP'.split(' '),
);
const WEBP_BLOCKS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP', 'ANIM', 'ANMF']);

const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

function pngOnly(b: Uint8Array): boolean {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 8;
  while (i + 12 <= b.length) {
    const name = text(b, i + 4, 4);
    if (!PNG_BLOCKS.has(name)) return false;
    i += 12 + v.getUint32(i);
    if (name === 'IEND') return i === b.length;
  }
  return false;
}

function webpOnly(b: Uint8Array): boolean {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 12;
  while (i + 8 <= b.length) {
    if (!WEBP_BLOCKS.has(text(b, i, 4))) return false;
    const size = v.getUint32(i + 4, true);
    i += 8 + size + (size % 2);
  }
  return i === b.length;
}

function jpegOnly(b: Uint8Array): boolean {
  let i = 2;
  while (i + 2 <= b.length) {
    if (b[i] !== 0xff) return false;
    const m = b[i + 1]!;
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xd9) return i + 2 === b.length;
    const size = (b[i + 2]! << 8) | b[i + 3]!;
    const own =
      m === 0xe0
        ? text(b, i + 4, 5) === 'JFIF\0' && b[i + 16] === 0 && b[i + 17] === 0
        : m === 0xe2
          ? text(b, i + 4, 12) === 'ICC_PROFILE\0'
          : m === 0xee
            ? text(b, i + 4, 5) === 'Adobe'
            : !((m >= 0xe0 && m <= 0xef) || m === 0xfe);
    if (!own) return false;
    i += 2 + size;
    if (m !== 0xda) continue;
    // Données de l'image : jusqu'au prochain marqueur (ni octet échappé, ni reprise)
    while (
      i + 1 < b.length &&
      !(b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1]! >= 0xd0 && b[i + 1]! <= 0xd7))
    )
      i++;
  }
  return false;
}

/** Vrai si le fichier (PNG, WebP ou JPEG) ne contient que son image. Autre format, ou illisible : faux. */
export function isImageOnly(b: Uint8Array): boolean {
  try {
    if (b.length > 20 && b[0] === 0x89 && text(b, 1, 3) === 'PNG') return pngOnly(b);
    if (b.length > 20 && text(b, 0, 4) === 'RIFF' && text(b, 8, 4) === 'WEBP') return webpOnly(b);
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) return jpegOnly(b);
  } catch {
    // Taille annoncée hors du fichier : illisible
  }
  return false;
}
