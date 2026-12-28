import {
  BLOCK_GROUP,
  CLUSTER,
  type El,
  INFO,
  LEVELS,
  SCALE,
  SIMPLE_BLOCK,
  TIMECODE,
  TRACKS,
  blocksOf,
  isWebm,
  scan,
  uint,
} from './webm';

/**
 * Fichier WebM allégé, sans réencodage : réécrit sans ses blocs vides (cutWebm, plainMedia), avec sa durée et un index de ses
 * images complètes. Un déplacement dans la vidéo ne télécharge plus que ce qu'il montre. Le résultat est relu et comparé à
 * l'original, bloc par bloc : au moindre écart, il n'est pas rendu.
 */

// ===== Écriture d'un élément =====
const [SEEK_HEAD, SEEK, SEEK_ID, SEEK_POSITION] = [0x114d9b74, 0x4dbb, 0x53ab, 0x53ac];
const [CUES, CUE_POINT, CUE_TIME, CUE_TRACK_POSITIONS, CUE_TRACK, CUE_CLUSTER] = [
  0x1c53bb6b, 0xbb, 0xb3, 0xb7, 0xf7, 0xf1,
];
const [SEGMENT_ID, DURATION, VOID] = [0x18538067, 0x4489, 0xec];

const join = (parts: readonly Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of parts) {
    out.set(x, p);
    p += x.length;
  }
  return out;
};
const idBytes = (id: number) => {
  const out: number[] = [];
  for (let v = id; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return Uint8Array.from(out);
};
/** Entier sur un nombre d'octets fixe : la place de l'index se calcule avant son contenu. */
const fixed = (n: number, length: number) =>
  Uint8Array.from({ length }, (_, i) => Math.floor(n / 256 ** (length - 1 - i)) % 256);
const head = (id: number, size: number) => join([idBytes(id), Uint8Array.of(1), fixed(size, 7)]);
const make = (id: number, ...content: Uint8Array[]) =>
  join([
    head(
      id,
      content.reduce((n, x) => n + x.length, 0),
    ),
    ...content,
  ]);

// ===== Lecture des groupes d'images (« clusters ») et de leur contenu =====
interface Cluster {
  start: number;
  time: El;
  blocks: ReturnType<typeof blocksOf>;
}
function clustersOf(b: Uint8Array): Cluster[] {
  const out: Cluster[] = [];
  const blocks = blocksOf(b);
  let at = 0;
  let start = 0;
  for (const e of scan(b, 0, b.length, LEVELS)) {
    if (e.id === CLUSTER) start = e.start;
    else if (e.id === TIMECODE) out.push({ start, time: e, blocks: [] });
    else if ((e.id === SIMPLE_BLOCK || e.id === BLOCK_GROUP) && blocks[at]?.start === e.start)
      out.at(-1)?.blocks.push(blocks[at++]!);
  }
  return out.filter((c) => c.blocks.length > 0);
}
/** Première image complète d'un groupe : là où l'index envoie. */
const keyOf = (c: Cluster) => c.blocks.find((x) => x.video && x.key);

// ===== Réécriture =====
function rewrite(b: Uint8Array): Uint8Array | null {
  const all = [...scan(b, 0, b.length, LEVELS)];
  const [ebml, info, tracks] = [all[0], all.find((e) => e.id === INFO), all.find((e) => e.id === TRACKS)];
  const clusters = clustersOf(b);
  if (!ebml || !info || !tracks || !clusters.some(keyOf)) return null;
  const copy = (e: { start: number; end: number }) => b.subarray(e.start, e.end);
  const infos = [...scan(b, info.data, info.end, new Set())];
  const scale = infos.find((e) => e.id === SCALE);
  const units = (ms: number) => (ms * 1e6) / (scale ? uint(b, scale) : 1e6);

  // Durée : la fin de la dernière image, ou du dernier son
  const ends = [true, false].map((video) => {
    const ms = clusters.flatMap((c) => c.blocks.filter((x) => x.video === video).map((x) => x.ms));
    return ms.length ? ms.at(-1)! + Math.max(0, ms.at(-1)! - (ms.at(-2) ?? ms.at(-1)!)) : 0;
  });
  const duration = new Uint8Array(8);
  new DataView(duration.buffer).setFloat64(0, units(Math.max(...ends)));
  const newInfo = make(
    INFO,
    ...infos.filter((e) => e.id !== DURATION && e.id !== VOID).map(copy),
    make(DURATION, duration),
  );

  const cues: Array<{ time: number; track: number; at: number }> = [];
  const parts: Uint8Array[] = [];
  let length = 0;
  for (const c of clusters) {
    const key = keyOf(c);
    if (key) cues.push({ time: Math.round(units(key.ms)), track: key.track, at: length });
    const content = [copy(c.time), ...c.blocks.map(copy)];
    const all = [
      head(
        CLUSTER,
        content.reduce((n, x) => n + x.length, 0),
      ),
      ...content,
    ];
    parts.push(...all);
    length += all.reduce((n, x) => n + x.length, 0);
  }
  // Positions comptées depuis le début du segment : sommaire, en-tête, pistes, index, puis les groupes d'images
  const seekHead = (places: number[]) =>
    make(
      SEEK_HEAD,
      ...[INFO, TRACKS, CUES].map((id, i) =>
        make(SEEK, make(SEEK_ID, idBytes(id)), make(SEEK_POSITION, fixed(places[i]!, 6))),
      ),
    );
  const index = (base: number) =>
    make(
      CUES,
      ...cues.map((c) =>
        make(
          CUE_POINT,
          make(CUE_TIME, fixed(c.time, 6)),
          make(
            CUE_TRACK_POSITIONS,
            make(CUE_TRACK, fixed(c.track, 2)),
            make(CUE_CLUSTER, fixed(base + c.at, 6)),
          ),
        ),
      ),
    );
  const newTracks = copy(tracks);
  const infoAt = seekHead([0, 0, 0]).length;
  const tracksAt = infoAt + newInfo.length;
  const cuesAt = tracksAt + newTracks.length;
  const base = cuesAt + index(0).length;
  return join([
    copy(ebml),
    head(SEGMENT_ID, base + length),
    seekHead([infoAt, tracksAt, cuesAt]),
    newInfo,
    newTracks,
    index(base),
    ...parts,
  ]);
}

// ===== Relecture =====
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Mêmes pistes, mêmes images et mêmes sons aux mêmes temps, octet par octet ; index juste. */
export function sameWebm(a: Uint8Array, b: Uint8Array): boolean {
  const [x, y] = [blocksOf(a), blocksOf(b)];
  if (!x.length || x.length !== y.length) return false;
  const tracks = (f: Uint8Array) => {
    const e = [...scan(f, 0, f.length, LEVELS)].find((t) => t.id === TRACKS);
    return e ? f.subarray(e.start, e.end) : new Uint8Array();
  };
  if (!sameBytes(tracks(a), tracks(b))) return false;
  for (const [i, p] of x.entries()) {
    const q = y[i]!;
    if (p.ms !== q.ms || p.track !== q.track || p.key !== q.key) return false;
    if (!sameBytes(a.subarray(p.start, p.end), b.subarray(q.start, q.end))) return false;
  }
  // Index : chaque entrée mène au groupe qui commence par cette image complète, et aucun n'est oublié
  const all = [...scan(b, 0, b.length, LEVELS)];
  const [segment, cues, scale] = [SEGMENT_ID, CUES, SCALE].map((id) => all.find((e) => e.id === id));
  if (!segment || !cues) return false;
  const unit = scale ? uint(b, scale) : 1e6;
  const found = new Map<number, number>();
  let time = 0;
  for (const e of scan(b, cues.data, cues.end, new Set([CUE_POINT, CUE_TRACK_POSITIONS]))) {
    if (e.id === CUE_TIME) time = uint(b, e);
    else if (e.id === CUE_CLUSTER) found.set(segment.data + uint(b, e), time);
  }
  const wanted = clustersOf(b).filter(keyOf);
  return (
    found.size === wanted.length &&
    wanted.every((c) => found.get(c.start) === Math.round((keyOf(c)!.ms * 1e6) / unit))
  );
}

/** Fichier allégé, ou null : ce n'est pas du WebM, il n'a pas d'image complète, ou la relecture trouve un écart. */
export function compactWebm(bytes: Uint8Array): Uint8Array | null {
  if (!isWebm(bytes)) return null;
  const out = rewrite(bytes);
  return out && sameWebm(bytes, out) ? out : null;
}
