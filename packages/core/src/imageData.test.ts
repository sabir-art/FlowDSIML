import { describe, expect, it } from 'vitest';
import { isImageOnly } from './imageData';

const bytes = (...p: Array<string | number[]>) =>
  Uint8Array.from(p.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : x)));
const u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const u32le = (n: number) => u32(n).reverse();
const block = (name: string, data: string) => bytes(u32(data.length), name, data, [0, 0, 0, 0]);
const join = (...a: Uint8Array[]) => Uint8Array.from(a.flatMap((x) => [...x]));

const png = (...extra: Uint8Array[]) =>
  join(
    bytes([0x89], 'PNG\r\n', [0x1a, 0x0a]),
    block('IHDR', '0123456789abc'),
    ...extra,
    block('IDAT', 'xx'),
    block('IEND', ''),
  );
const chunk = (name: string, data: string) =>
  bytes(name, u32le(data.length), data, data.length % 2 ? [0] : []);
const webp = (...extra: Uint8Array[]) =>
  join(bytes('RIFF', u32le(0), 'WEBP'), chunk('VP8 ', 'abcdefghi'), ...extra);
const seg = (m: number, data: string) =>
  bytes([0xff, m, (data.length + 2) >> 8, (data.length + 2) & 255], data);
const JFIF = seg(0xe0, 'JFIF\0' + '\x01\x01\0\0\x01\0\x01\0\0');
const jpeg = (...extra: Uint8Array[]) =>
  join(
    bytes([0xff, 0xd8]),
    JFIF,
    ...extra,
    seg(0xdb, 'q'),
    seg(0xda, 's'),
    bytes([1, 2, 0xff, 0, 0xff, 0xd3, 4]),
    bytes([0xff, 0xd9]),
  );

describe('fichier image réduit à son image', () => {
  it('PNG, WebP et JPEG simples : gardés tels quels', () => {
    expect(isImageOnly(png())).toBe(true);
    expect(isImageOnly(webp())).toBe(true);
    expect(isImageOnly(jpeg())).toBe(true);
    expect(isImageOnly(jpeg(seg(0xe2, 'ICC_PROFILE\0\x01\x01')))).toBe(true);
  });
  it('un bloc étranger à l’image, connu ou non : à refaire', () => {
    for (const n of ['tEXt', 'iTXt', 'eXIf', 'tIME', 'abCd'])
      expect(isImageOnly(png(block(n, 'x')))).toBe(false);
    for (const n of ['EXIF', 'XMP ', 'ABCD']) expect(isImageOnly(webp(chunk(n, 'xy')))).toBe(false);
    for (const m of [0xe1, 0xe2, 0xeb, 0xed, 0xfe])
      expect(isImageOnly(jpeg(seg(m, 'Exif\0\0données')))).toBe(false);
  });
  it('données après la fin de l’image : à refaire', () => {
    for (const f of [png(), webp(), jpeg()]) expect(isImageOnly(join(f, bytes('suite')))).toBe(false);
  });
  it('autre format ou fichier coupé : à refaire', () => {
    expect(isImageOnly(bytes('GIF89a et la suite du fichier'))).toBe(false);
    expect(isImageOnly(png().subarray(0, 40))).toBe(false);
    expect(isImageOnly(new Uint8Array())).toBe(false);
  });
});
