// AGENT-01 §4.1 (c) « Joindre un fichier » (spec agent-01-fichier-joint §1) : image sans métadonnées. PRÊT MAIS NON
// BRANCHÉ : les images jointes sont refusées pour cette mise en ligne (décision du chef du 17/12, voie c), faute de
// détection des données personnelles sur une image (§3). Sans dépendance : les blocs de métadonnées sont retirés
// du fichier (EXIF, position GPS, XMP, ICC, commentaires, textes), les pixels ne changent pas.
//  * PNG : seuls les blocs nécessaires à l'image restent (IHDR, PLTE, IDAT, IEND, tRNS, gAMA, cHRM, sRGB, sBIT, pHYs).
//  * JPEG : segments APP1 à APP15 (EXIF, XMP, ICC…) et COM retirés ; APP0 (JFIF) gardé.
//  * WebP : blocs EXIF, XMP et ICCP retirés, drapeaux de VP8X remis à jour.
// null : fichier malformé (refus « illisible »).
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'sBIT', 'pHYs']);
const ascii4 = (b: Uint8Array, at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function stripPng(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let at = 8;
  while (at + 12 <= b.length) {
    const len = dv.getUint32(at);
    const type = ascii4(b, at + 4);
    const end = at + 12 + len;
    if (end > b.length) return null;
    if (PNG_KEEP.has(type)) parts.push(b.subarray(at, end));
    at = end;
    if (type === 'IEND') return concat(parts);
  }
  return null;
}

export function stripJpeg(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1]!;
    // Début des données de l'image (SOS) : tout le reste est gardé tel quel
    if (marker === 0xda) {
      parts.push(b.subarray(at));
      return concat(parts);
    }
    const len = (b[at + 2]! << 8) | b[at + 3]!;
    const end = at + 2 + len;
    if (len < 2 || end > b.length) return null;
    const meta = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!meta) parts.push(b.subarray(at, end));
    at = end;
  }
  return null;
}

export function stripWebp(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (ascii4(b, 0) !== 'RIFF' || ascii4(b, 8) !== 'WEBP') return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const chunks: Uint8Array[] = [];
  let at = 12;
  while (at + 8 <= b.length) {
    const type = ascii4(b, at);
    const len = dv.getUint32(at + 4, true);
    const end = at + 8 + len + (len % 2);
    if (at + 8 + len > b.length) return null;
    if (type !== 'EXIF' && type !== 'XMP ' && type !== 'ICCP') {
      const c = b.slice(at, Math.min(end, b.length));
      // VP8X : drapeaux ICC (0x20), EXIF (0x08) et XMP (0x04) retirés
      if (type === 'VP8X' && c.length > 8) c[8] = c[8]! & ~(0x20 | 0x08 | 0x04);
      chunks.push(c);
    }
    at = end;
  }
  const body = concat(chunks);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, 4 + body.length, true);
  return concat([head, body]);
}

export function stripMetadata(kind: 'png' | 'jpeg' | 'webp', b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  return kind === 'png' ? stripPng(b) : kind === 'jpeg' ? stripJpeg(b) : stripWebp(b);
}
