// Retrait des métadonnées d'une image (prêt, non branché) : EXIF, GPS, XMP, textes retirés ; pixels intacts.
// Fichiers fabriqués ici, octet par octet (aucune image réelle).
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { stripJpeg, stripPng, stripWebp } from './attachmentsImage.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const has = (b: Uint8Array, s: string) => new TextDecoder('latin1').decode(b).includes(s);
const u32be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u32le = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const pngChunk = (type: string, data: Uint8Array) =>
  new Uint8Array([...u32be(data.length), ...enc(type), ...data, 0, 0, 0, 0]);

Deno.test('PNG : blocs de texte et EXIF retirés, blocs de l’image gardés', () => {
  const png = new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...pngChunk('IHDR', new Uint8Array(13)),
    ...pngChunk('tEXt', enc('Author\0Lea Martin')),
    ...pngChunk('eXIf', enc('GPS 45.76,4.83')),
    ...pngChunk('IDAT', enc('pixels')),
    ...pngChunk('IEND', new Uint8Array()),
  ]);
  const out = stripPng(png)!;
  assert(!has(out, 'Lea Martin') && !has(out, 'GPS'));
  assert(has(out, 'IHDR') && has(out, 'pixels') && has(out, 'IEND'));
});

Deno.test('JPEG : APP1 (EXIF) et commentaire retirés, APP0 et données gardés', () => {
  const seg = (m: number, s: string) => [
    0xff,
    m,
    ((s.length + 2) >> 8) & 255,
    (s.length + 2) & 255,
    ...enc(s),
  ];
  const jpg = new Uint8Array([
    0xff,
    0xd8,
    ...seg(0xe0, 'JFIF\0'),
    ...seg(0xe1, 'Exif\0\0GPS 45.76'),
    ...seg(0xfe, 'Appareil de Lea'),
    ...seg(0xdb, 'quant'),
    0xff,
    0xda,
    ...enc('scan'),
    0xff,
    0xd9,
  ]);
  const out = stripJpeg(jpg)!;
  assert(!has(out, 'GPS') && !has(out, 'Appareil'));
  assert(has(out, 'JFIF') && has(out, 'quant') && has(out, 'scan'));
});

Deno.test('WebP : EXIF et XMP retirés, drapeaux VP8X remis à jour, taille RIFF juste', () => {
  const chunk = (type: string, data: number[]) => [
    ...enc(type),
    ...u32le(data.length),
    ...data,
    ...(data.length % 2 ? [0] : []),
  ];
  const body = [
    ...enc('WEBP'),
    ...chunk('VP8X', [0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    ...chunk('VP8 ', [...enc('image')]),
    ...chunk('EXIF', [...enc('GPS 45.76')]),
    ...chunk('XMP ', [...enc('<x:creator>Lea</x:creator>')]),
  ];
  const webp = new Uint8Array([...enc('RIFF'), ...u32le(body.length), ...body]);
  const out = stripWebp(webp)!;
  assert(!has(out, 'GPS') && !has(out, 'creator'));
  assert(has(out, 'image'));
  assertEquals(out[20]! & 0x2c, 0);
  assertEquals(new DataView(out.buffer).getUint32(4, true), out.length - 8);
});

Deno.test('fichier malformé : null (refus « illisible »)', () => {
  assertEquals(stripPng(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 99])), null);
  assertEquals(stripJpeg(enc('pas un jpeg')), null);
});
