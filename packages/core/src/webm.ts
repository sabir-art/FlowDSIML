/** Lecture d'un fichier WebM : ses éléments, puis ses images et ses sons. Interne à `core` (videoFile.ts, webmCompact.ts). */

// ===== WebM : éléments =====
export const [SEGMENT, CLUSTER, TRACKS, INFO] = [0x18538067, 0x1f43b675, 0x1654ae6b, 0x1549a966];
export const [TRACK, TRACK_NUMBER, TRACK_TYPE, TRACK_NAME] = [0xae, 0xd7, 0x83, 0x536e];
export const [SCALE, TIMECODE, SIMPLE_BLOCK, BLOCK_GROUP, BLOCK, REFERENCE] = [
  0x2ad7b1, 0xe7, 0xa3, 0xa0, 0xa1, 0xfb,
];
export const isWebm = (b: Uint8Array) =>
  b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;

export interface El {
  id: number;
  start: number;
  data: number;
  end: number;
}
/** Élément à la position p ; null si l'en-tête est illisible. Taille inconnue (enregistrement en direct) : `limit`. */
function element(b: Uint8Array, p: number, limit: number): El | null {
  const read = (at: number, keep: boolean) => {
    const first = b[at];
    if (!first || at >= limit) return null;
    const len = Math.clz32(first) - 23;
    if (at + len > limit) return null;
    let v = keep ? first : first & (0xff >> len);
    let unknown = !keep && v === 0xff >> len;
    for (let i = 1; i < len; i++) {
      v = v * 256 + b[at + i]!;
      if (b[at + i] !== 0xff) unknown = false;
    }
    return { v, len, unknown };
  };
  const id = read(p, true);
  const size = id && read(p + id.len, false);
  if (!id || !size) return null;
  const data = p + id.len + size.len;
  return { id: id.v, start: p, data, end: size.unknown ? limit : Math.min(limit, data + size.v) };
}
/** Éléments dans l'ordre du fichier. On entre dans ceux de `into` (leurs enfants suivent), on passe les autres. */
export function* scan(b: Uint8Array, from: number, to: number, into: ReadonlySet<number>): Generator<El> {
  for (let p = from; p < to;) {
    const e = element(b, p, to);
    if (!e) return;
    yield e;
    p = into.has(e.id) ? e.data : e.end;
  }
}
export const uint = (b: Uint8Array, e: El) => {
  let v = 0;
  for (let i = e.data; i < e.end; i++) v = v * 256 + b[i]!;
  return v;
};
// ===== WebM : images et sons, un bloc par image ou par morceau de son =====
export interface Block {
  track: number;
  start: number;
  end: number;
  ms: number;
  video: boolean;
  key: boolean;
}
export const LEVELS = new Set([SEGMENT, CLUSTER, TRACKS, INFO]);
export function blocksOf(b: Uint8Array): Block[] {
  const out: Block[] = [];
  let scale = 1e6;
  let time = 0;
  let video = -1;
  const head = (at: number) => {
    const len = Math.clz32(b[at]!) - 23;
    let track = b[at]! & (0xff >> len);
    for (let i = 1; i < len; i++) track = track * 256 + b[at + i]!;
    const rel = ((b[at + len]! << 24) >> 16) | b[at + len + 1]!;
    return { track, ms: ((time + rel) * scale) / 1e6, flags: b[at + len + 2]! };
  };
  for (const e of scan(b, 0, b.length, LEVELS)) {
    if (e.id === SCALE) scale = uint(b, e);
    else if (e.id === TIMECODE) time = uint(b, e);
    else if (e.id === TRACK) {
      const sub = [...scan(b, e.data, e.end, new Set())];
      const type = sub.find((x) => x.id === TRACK_TYPE);
      const n = sub.find((x) => x.id === TRACK_NUMBER);
      if (type && n && uint(b, type) === 1 && video < 0) video = uint(b, n);
    } else if (e.id === SIMPLE_BLOCK) {
      const h = head(e.data);
      out.push({
        track: h.track,
        start: e.start,
        end: e.end,
        ms: h.ms,
        video: h.track === video,
        key: !!(h.flags & 0x80),
      });
    } else if (e.id === BLOCK_GROUP) {
      const sub = [...scan(b, e.data, e.end, new Set())];
      const block = sub.find((x) => x.id === BLOCK);
      if (!block) continue;
      const h = head(block.data);
      out.push({
        track: h.track,
        start: e.start,
        end: e.end,
        ms: h.ms,
        video: h.track === video,
        key: !sub.some((x) => x.id === REFERENCE),
      });
    }
  }
  return out;
}
