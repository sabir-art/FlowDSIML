import type { Span } from './videoTimeline';
import { CLUSTER, INFO, SEGMENT, TRACK, TRACK_NAME, TRACKS, blocksOf, isWebm, scan } from './webm';

/**
 * Fichier vidéo, sans réencodage. Ce qui est retiré l'est sur place : remplacé par un bloc vide de même taille, prévu par le
 * format (« Void » en WebM, « free » en MP4). Les positions ne bougent pas : index, déplacements et durée restent justes.
 *  - plainMedia : garde l'image et le son, retire les descriptions et les pistes de données (vidéo, ou son importé) ;
 *  - keyFrames et endCuts : où une vidéo WebM peut reprendre après une coupe ;
 *  - cutWebm : retire le contenu des coupes.
 */

// ===== WebM : ce qui est retiré =====
/** Tags, pièces jointes, chapitres ; titre, noms de fichiers et date de l'en-tête ; nom d'une piste. */
const WEBM_NOTES = new Set([
  0x1254c367, 0x1941a469, 0x1043a770, 0x7ba9, 0x7384, 0x3c83ab, 0x3e83bb, 0x4461, 0x73a4, 0x3cb923, 0x3eb923,
]);
const VOID = 0xec;

function voidOut(b: Uint8Array, start: number, end: number) {
  const n = end - start;
  b.fill(0, start, end);
  b[start] = VOID;
  if (n <= 128) b[start + 1] = 0x80 | (n - 2);
  else {
    b[start + 1] = 0x01;
    let v = n - 9;
    for (let i = 8; i > 1; i--) {
      b[start + i] = v % 256;
      v = Math.floor(v / 256);
    }
  }
}

// ===== WebM : coupes =====
/** Images complètes d'une vidéo WebM (ms) : la vidéo ne peut reprendre que sur l'une d'elles. */
export function keyFrames(bytes: Uint8Array): number[] {
  return isWebm(bytes)
    ? blocksOf(bytes)
        .filter((x) => x.video && x.key)
        .map((x) => x.ms)
    : [];
}

/** Coupes prolongées jusqu'à l'image complète suivante, ou jusqu'à la fin de la vidéo s'il n'y en a plus. */
export const endCuts = (cuts: readonly Span[], keys: readonly number[], durationMs: number): Span[] =>
  cuts.map((c) => ({
    from: c.from,
    to: Math.ceil(keys.find((k) => k >= c.to) ?? Math.max(c.to, durationMs)),
  }));

/**
 * Vidéo WebM sans le contenu de ses coupes. Chaque coupe finit sur l'image complète qui suit sa fin (propre à chaque fichier :
 * une webcam reprend un peu plus tard que l'écran). La dernière image d'avant la coupe part aussi : elle peut déjà en montrer
 * le début. Une image au même temps que la reprise, mais placée avant elle dans le fichier, appartient à la coupe.
 */
export function cutWebm(bytes: Uint8Array, cuts: readonly Span[]): Uint8Array {
  const out = bytes.slice();
  const blocks = blocksOf(out);
  const images = blocks.filter((x) => x.video);
  for (const c of cuts) {
    const resume = images.find((x) => x.key && x.ms >= c.to);
    const to = resume?.ms ?? Infinity;
    const before = images.reduce((t, x) => (x.ms < c.from && x.ms > t ? x.ms : t), -Infinity);
    const from = before === -Infinity ? c.from : before;
    for (const x of blocks)
      if (
        x.video
          ? x.ms >= from && (x.ms < to || (x.ms === to && x.start < resume!.start))
          : x.ms >= c.from && x.ms < to
      )
        voidOut(out, x.start, x.end);
  }
  return out;
}

// ===== MP4 : boîtes =====
const MP4_INSIDE = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'moof', 'traf', 'mvex']);
const MP4_NOTES = new Set(['udta', 'meta', 'uuid', 'XMP_', 'cprt']);
const MP4_DATED = new Set(['mvhd', 'tkhd', 'mdhd']);
interface Box {
  type: string;
  start: number;
  data: number;
  end: number;
}
const isMp4 = (b: Uint8Array) => b.length > 8 && String.fromCharCode(b[4]!, b[5]!, b[6]!, b[7]!) === 'ftyp';

function* boxes(v: DataView, from: number, to: number): Generator<Box> {
  for (let p = from; p + 8 <= to;) {
    let size = v.getUint32(p);
    const type = String.fromCharCode(...[4, 5, 6, 7].map((i) => v.getUint8(p + i)));
    let head = 8;
    if (size === 1 && p + 16 <= to) {
      size = v.getUint32(p + 8) * 2 ** 32 + v.getUint32(p + 12);
      head = 16;
    } else if (size === 0) size = to - p;
    if (size < head) return;
    const end = Math.min(to, p + size);
    yield { type, start: p, data: p + head, end };
    p = end;
  }
}
/** Première boîte au bout du chemin (« mdia », « minf »…), ou null. */
function find(v: DataView, box: Box, path: string[]): Box | null {
  let at: Box | null = box;
  for (const t of path) {
    if (!at) return null;
    at = [...boxes(v, at.data, at.end)].find((x) => x.type === t) ?? null;
  }
  return at;
}
function free(b: Uint8Array, x: Box) {
  b.set([0x66, 0x72, 0x65, 0x65], x.start + 4);
  b.fill(0, x.data, x.end);
}
/** Efface le contenu d'une piste (ses morceaux dans le fichier), d'après ses tables. */
function wipeTrack(b: Uint8Array, v: DataView, trak: Box) {
  const stbl = find(v, trak, ['mdia', 'minf', 'stbl']);
  if (!stbl) return;
  const parts = [...boxes(v, stbl.data, stbl.end)];
  const box = (t: string) => parts.find((x) => x.type === t);
  const [stsz, stsc, stco, co64] = [box('stsz'), box('stsc'), box('stco'), box('co64')];
  const at = stco ?? co64;
  if (!stsz || !stsc || !at || [stsz, stsc, at].some((x) => x.end - x.data < 12)) return;
  const fixed = v.getUint32(stsz.data + 4);
  // Nombres bornés par la taille de leur table : un fichier abîmé ne fait pas lire à côté
  const fits = (x: Box, from: number, each: number) =>
    Math.max(0, Math.floor((x.end - x.data - from) / each));
  const samples = Math.min(v.getUint32(stsz.data + 8), fixed ? Infinity : fits(stsz, 12, 4));
  const runs = Math.min(v.getUint32(stsc.data + 4), fits(stsc, 8, 12));
  const chunks = Math.min(v.getUint32(at.data + 4), fits(at, 8, stco ? 4 : 8));
  if (!runs) return;
  let sample = 0;
  for (let c = 0, r = 0; c < chunks && sample < samples; c++) {
    while (r + 1 < runs && v.getUint32(stsc.data + 8 + (r + 1) * 12) <= c + 1) r++;
    const per = v.getUint32(stsc.data + 8 + r * 12 + 4);
    const p = stco
      ? v.getUint32(at.data + 8 + c * 4)
      : v.getUint32(at.data + 8 + c * 8) * 2 ** 32 + v.getUint32(at.data + 12 + c * 8);
    let len = 0;
    for (let k = 0; k < per && sample < samples; k++, sample++)
      len += fixed || v.getUint32(stsz.data + 12 + sample * 4);
    b.fill(0, p, Math.min(b.length, p + len));
  }
}

function plainMp4(bytes: Uint8Array): Uint8Array {
  const out = bytes.slice();
  const v = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const visit = (from: number, to: number) => {
    for (const x of boxes(v, from, to)) {
      if (MP4_NOTES.has(x.type)) free(out, x);
      else if (MP4_DATED.has(x.type)) out.fill(0, x.data + 4, x.data + 4 + (out[x.data] === 1 ? 16 : 8));
      else if (x.type === 'trak') {
        const hdlr = find(v, x, ['mdia', 'hdlr']);
        const kind = hdlr && String.fromCharCode(...out.subarray(hdlr.data + 8, hdlr.data + 12));
        // Image et son seulement : une piste de données (position, capteurs, minutage) part avec son contenu
        if (kind !== 'vide' && kind !== 'soun') {
          wipeTrack(out, v, x);
          free(out, x);
        } else {
          // Nom de la piste, écrit par l'appareil ou le logiciel
          if (hdlr && hdlr.end > hdlr.data + 24) out.fill(0, hdlr.data + 24, hdlr.end);
          visit(x.data, x.end);
        }
      } else if (MP4_INSIDE.has(x.type)) visit(x.data, x.end);
    }
  };
  visit(0, out.length);
  return out;
}

function plainWebm(bytes: Uint8Array): Uint8Array {
  const out = bytes.slice();
  const tracks = new Set([SEGMENT, CLUSTER, TRACKS, INFO, TRACK]);
  for (const e of scan(bytes, 0, bytes.length, tracks))
    if (WEBM_NOTES.has(e.id) || e.id === TRACK_NAME) voidOut(out, e.start, e.end);
  return out;
}

// ===== Son importé : MP3 et WAV =====
function plainMp3(b: Uint8Array): Uint8Array {
  let from = 0;
  let to = b.length;
  // Étiquettes en tête (ID3v2, taille sur 4 fois 7 bits), puis à la fin (« TAG », 128 octets)
  while (b[from] === 0x49 && b[from + 1] === 0x44 && b[from + 2] === 0x33 && from + 10 < to) {
    const size = [6, 7, 8, 9].reduce((n, i) => n * 128 + (b[from + i]! & 0x7f), 0);
    from = Math.min(to, from + 10 + size + (b[from + 5]! & 0x10 ? 10 : 0));
  }
  const t = to - 128;
  if (t >= from && b[t] === 0x54 && b[t + 1] === 0x41 && b[t + 2] === 0x47) to = t;
  return from > 0 || to < b.length ? b.slice(from, to) : b;
}
function plainWav(bytes: Uint8Array): Uint8Array {
  const out = bytes.slice();
  const v = new DataView(out.buffer, out.byteOffset, out.byteLength);
  for (let p = 12; p + 8 <= out.length;) {
    const type = String.fromCharCode(...out.subarray(p, p + 4));
    const end = Math.min(out.length, p + 8 + v.getUint32(p + 4, true));
    // Le format et le son restent ; tout autre bloc devient un bloc vide de même taille
    if (!['fmt ', 'data', 'fact'].includes(type)) {
      out.set([0x4a, 0x55, 0x4e, 0x4b], p);
      out.fill(0, p + 8, end);
    }
    p = end + (end % 2);
  }
  return out;
}

const starts = (b: Uint8Array, s: string) => [...s].every((c, i) => b[i] === c.charCodeAt(0));

/** Vidéo ou son réduit à son image et à son son (WebM, MP4, MP3, WAV) ; tout autre fichier est rendu tel quel. */
export function plainMedia(bytes: Uint8Array): Uint8Array {
  if (isWebm(bytes)) return plainWebm(bytes);
  if (isMp4(bytes)) return plainMp4(bytes);
  if (starts(bytes, 'RIFF')) return plainWav(bytes);
  return plainMp3(bytes);
}
