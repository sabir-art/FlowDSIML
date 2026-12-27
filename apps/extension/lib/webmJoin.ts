/**
 * VIDEO-ZOOM-01 §4 (option B) : assemblage des morceaux WebM d'un enregistrement dont le débit a baissé en cours
 * de route (un MediaRecorder ne change pas de débit : chaque palier est un nouvel enregistreur, donc un nouveau
 * fichier). Les morceaux viennent du même flux : mêmes pistes, même codec, même taille d'image.
 *
 * Sortie : l'en-tête EBML et l'en-tête du segment (Info, Tracks) du premier morceau, puis les clusters de tous les
 * morceaux, leur Timecode décalé du départ de leur morceau (`offsetsMs`, temps enregistré, pauses exclues). Les
 * images d'un morceau postérieures au départ du suivant (les deux enregistreurs se chevauchent de quelques
 * millisecondes) sont retirées. Segment de taille inconnue, comme un fichier de MediaRecorder ; clusters de taille
 * connue. Pur : octets en entrée, octets en sortie.
 */

const ID = {
  EBML: 0x1a45dfa3,
  Segment: 0x18538067,
  Info: 0x1549a966,
  TimecodeScale: 0x2ad7b1,
  Tracks: 0x1654ae6b,
  TrackEntry: 0xae,
  TrackNumber: 0xd7,
  CodecID: 0x86,
  Cluster: 0x1f43b675,
  Timecode: 0xe7,
  SimpleBlock: 0xa3,
  BlockGroup: 0xa0,
  Block: 0xa1,
  ReferenceBlock: 0xfb,
  Cues: 0x1c53bb6b,
  SeekHead: 0x114d9b74,
  Tags: 0x1254c367,
  Chapters: 0x1043a770,
  Attachments: 0x1941a469,
  Void: 0xec,
} as const;
/** Éléments de premier niveau d'un segment : ils terminent un cluster de taille inconnue. */
const TOP = new Set<number>([
  ID.Cluster,
  ID.Cues,
  ID.SeekHead,
  ID.Tags,
  ID.Info,
  ID.Tracks,
  ID.Chapters,
  ID.Attachments,
]);

interface El {
  id: number;
  /** Début de l'élément (identifiant compris). */
  start: number;
  /** Début et fin du contenu. */
  data: number;
  end: number;
  unknown: boolean;
}

function readId(b: Uint8Array, p: number): { id: number; len: number } {
  const first = b[p];
  if (first === undefined) throw new Error('WEBM_TRUNCATED');
  let len = 1;
  while (len <= 4 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 4 || p + len > b.length) throw new Error('WEBM_BAD_ID');
  let id = 0;
  for (let i = 0; i < len; i++) id = id * 256 + b[p + i]!;
  return { id, len };
}

function readSize(b: Uint8Array, p: number): { size: number; len: number; unknown: boolean } {
  const first = b[p];
  if (first === undefined) throw new Error('WEBM_TRUNCATED');
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || p + len > b.length) throw new Error('WEBM_BAD_SIZE');
  let v = first & (0xff >> len);
  let ones = v === 0xff >> len;
  for (let i = 1; i < len; i++) {
    const x = b[p + i]!;
    if (x !== 0xff) ones = false;
    v = v * 256 + x;
  }
  return { size: v, len, unknown: ones };
}

/** Élément à la position `p` ; une taille inconnue va jusqu'à `limit` (le contenu se lit enfant par enfant). */
function readEl(b: Uint8Array, p: number, limit: number): El {
  const { id, len } = readId(b, p);
  const s = readSize(b, p + len);
  const data = p + len + s.len;
  const end = s.unknown ? limit : data + s.size;
  if (end > limit || end < data) throw new Error('WEBM_TRUNCATED');
  return { id, start: p, data, end, unknown: s.unknown };
}

function readUint(b: Uint8Array, from: number, to: number): number {
  let v = 0;
  for (let i = from; i < to; i++) v = v * 256 + b[i]!;
  return v;
}

/** Enfants d'un élément ; un enfant de taille inconnue s'arrête au prochain élément de premier niveau. */
function children(b: Uint8Array, from: number, to: number): El[] {
  const out: El[] = [];
  let p = from;
  while (p < to) {
    const e = readEl(b, p, to);
    // Segment de taille inconnue : jusqu'à la fin du fichier. Cluster de taille inconnue : fin réelle au prochain
    // élément de premier niveau, en lisant le contenu enfant par enfant
    if (e.unknown && e.id === ID.Cluster) {
      let q = e.data;
      while (q < to) {
        const { id } = readId(b, q);
        if (TOP.has(id)) break;
        q = readEl(b, q, to).end;
      }
      e.end = q;
    }
    out.push(e);
    p = e.end;
  }
  return out;
}

interface Parsed {
  bytes: Uint8Array;
  ebml: El;
  /** Enfants du segment avant le premier cluster (Info, Tracks…). */
  head: El[];
  clusters: El[];
  scale: number;
  tracks: string;
}

function parse(bytes: Uint8Array): Parsed {
  const top = children(bytes, 0, bytes.length);
  const ebml = top.find((e) => e.id === ID.EBML);
  const seg = top.find((e) => e.id === ID.Segment);
  if (!ebml || !seg) throw new Error('WEBM_NOT_WEBM');
  const kids = children(bytes, seg.data, seg.end);
  const firstCluster = kids.findIndex((e) => e.id === ID.Cluster);
  const head = (firstCluster < 0 ? kids : kids.slice(0, firstCluster)).filter(
    (e) => e.id !== ID.Cues && e.id !== ID.SeekHead,
  );
  const info = kids.find((e) => e.id === ID.Info);
  const ts = info && children(bytes, info.data, info.end).find((e) => e.id === ID.TimecodeScale);
  const scale = ts ? readUint(bytes, ts.data, ts.end) : 1_000_000;
  const tr = kids.find((e) => e.id === ID.Tracks);
  const tracks = tr
    ? children(bytes, tr.data, tr.end)
        .filter((e) => e.id === ID.TrackEntry)
        .map((t) => {
          const f = children(bytes, t.data, t.end);
          const n = f.find((x) => x.id === ID.TrackNumber);
          const c = f.find((x) => x.id === ID.CodecID);
          return `${n ? readUint(bytes, n.data, n.end) : '?'}:${c ? new TextDecoder().decode(bytes.subarray(c.data, c.end)) : '?'}`;
        })
        .join(',')
    : '';
  return { bytes, ebml, head, clusters: kids.filter((e) => e.id === ID.Cluster), scale, tracks };
}

/** Taille EBML sur 8 octets. */
function size8(n: number): Uint8Array {
  const out = new Uint8Array(8);
  out[0] = 0x01;
  let v = n;
  for (let i = 7; i >= 1; i--) {
    out[i] = v % 256;
    v = Math.floor(v / 256);
  }
  return out;
}
function idBytes(id: number): Uint8Array {
  const out: number[] = [];
  for (let v = id; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return Uint8Array.from(out);
}
function uintEl(id: number, value: number): Uint8Array {
  const v: number[] = [];
  for (let x = Math.max(0, Math.round(value)); x > 0 || !v.length; x = Math.floor(x / 256))
    v.unshift(x % 256);
  return concat([idBytes(id), Uint8Array.of(0x80 | v.length), Uint8Array.from(v)]);
}
function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Instant d'un bloc (relatif au cluster, entier signé de 16 bits après le numéro de piste). */
function blockTime(b: Uint8Array, e: El): number | null {
  let data = e.data;
  let end = e.end;
  if (e.id === ID.BlockGroup) {
    const blk = children(b, e.data, e.end).find((x) => x.id === ID.Block);
    if (!blk) return null;
    data = blk.data;
    end = blk.end;
  }
  const track = readSize(b, data);
  const at = data + track.len;
  if (at + 2 > end) return null;
  const raw = b[at]! * 256 + b[at + 1]!;
  return raw >= 0x8000 ? raw - 0x10000 : raw;
}

/**
 * Un seul WebM à partir des morceaux, dans l'ordre. `offsetsMs[k]` : départ du morceau k (le premier à 0).
 * Lève une erreur si les morceaux n'ont pas les mêmes pistes ou la même échelle de temps.
 * Un morceau sans aucun octet est ignoré : un enregistreur remplacé (palier de débit) ou arrêté avant d'avoir rien
 * produit, sur une machine très chargée, ne doit pas faire perdre toute la vidéo.
 */
export function joinWebm(all: Uint8Array<ArrayBuffer>[], allOffsetsMs: number[]): Uint8Array<ArrayBuffer> {
  const kept = all.map((bytes, k) => ({ bytes, at: allOffsetsMs[k] ?? 0 })).filter((x) => x.bytes.length > 0);
  const segments = kept.map((x) => x.bytes);
  const offsetsMs = kept.map((x) => x.at);
  if (!segments.length) throw new Error('WEBM_EMPTY');
  if (segments.length === 1) return segments[0]!;
  const parsed = segments.map(parse);
  const first = parsed[0]!;
  for (const p of parsed)
    if (p.tracks !== first.tracks || p.scale !== first.scale) throw new Error('WEBM_MISMATCH');
  const msToTicks = 1_000_000 / first.scale;
  const out: Uint8Array[] = [
    first.bytes.subarray(first.ebml.start, first.ebml.end),
    idBytes(ID.Segment),
    // Taille inconnue (comme MediaRecorder)
    Uint8Array.of(0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff),
    ...first.head.map((e) => first.bytes.subarray(e.start, e.end)),
  ];
  parsed.forEach((p, k) => {
    const offset = (offsetsMs[k] ?? 0) * msToTicks;
    const until = k + 1 < parsed.length ? (offsetsMs[k + 1] ?? Infinity) * msToTicks : Infinity;
    for (const c of p.clusters) {
      const kids = children(p.bytes, c.data, c.end);
      const tcEl = kids.find((e) => e.id === ID.Timecode);
      const tc = tcEl ? readUint(p.bytes, tcEl.data, tcEl.end) : 0;
      const keep: Uint8Array[] = [];
      for (const e of kids) {
        if (e.id === ID.Timecode) continue;
        if (e.id === ID.SimpleBlock || e.id === ID.BlockGroup) {
          const rel = blockTime(p.bytes, e);
          // Chevauchement avec le morceau suivant : images retirées
          if (rel !== null && offset + tc + rel >= until) continue;
        }
        keep.push(p.bytes.subarray(e.start, e.end));
      }
      if (!keep.length) continue;
      const body = concat([uintEl(ID.Timecode, offset + tc), ...keep]);
      out.push(idBytes(ID.Cluster), size8(body.length), body);
    }
  });
  return concat(out);
}

/** Pour les tests : Timecode des clusters et instants absolus des blocs d'un WebM. */
export function webmTimeline(bytes: Uint8Array): { clusters: number[]; blocks: number[]; tracks: string } {
  const p = parse(bytes);
  const clusters: number[] = [];
  const blocks: number[] = [];
  for (const c of p.clusters) {
    const kids = children(bytes, c.data, c.end);
    const t = kids.find((e) => e.id === ID.Timecode);
    const tc = t ? readUint(bytes, t.data, t.end) : 0;
    clusters.push(tc);
    for (const e of kids)
      if (e.id === ID.SimpleBlock || e.id === ID.BlockGroup) {
        const r = blockTime(bytes, e);
        if (r !== null) blocks.push(tc + r);
      }
  }
  return { clusters, blocks, tracks: p.tracks };
}

/**
 * Pour les tests et le banc : instants (ms) des images de la piste vidéo d'un WebM, et lesquelles sont des images
 * clés (une image clé se décode seule : c'est là qu'une vidéo peut être coupée sans être réencodée).
 */
export function webmKeyframes(bytes: Uint8Array): { frames: number[]; keys: number[] } {
  const p = parse(bytes);
  const video = Number(
    p.tracks
      .split(',')
      .find((t) => t.split(':')[1]?.startsWith('V_'))
      ?.split(':')[0],
  );
  const frames: number[] = [];
  const keys: number[] = [];
  for (const c of p.clusters) {
    const kids = children(bytes, c.data, c.end);
    const t = kids.find((e) => e.id === ID.Timecode);
    const tc = t ? readUint(bytes, t.data, t.end) : 0;
    for (const e of kids) {
      if (e.id !== ID.SimpleBlock && e.id !== ID.BlockGroup) continue;
      // Bloc simple : ses drapeaux disent s'il est une image clé. Groupe de blocs (forme qu'écrit aussi
      // l'enregistreur de Chrome) : l'image est une image clé quand elle ne renvoie à aucune autre.
      const inGroup = e.id === ID.BlockGroup ? children(bytes, e.data, e.end) : null;
      const blk = inGroup ? inGroup.find((x) => x.id === ID.Block) : e;
      const rel = blockTime(bytes, e);
      if (!blk || rel === null) continue;
      const track = readSize(bytes, blk.data);
      if (track.size !== video) continue;
      frames.push(tc + rel);
      const key = inGroup
        ? !inGroup.some((x) => x.id === ID.ReferenceBlock)
        : !!(bytes[blk.data + track.len + 2]! & 0x80);
      if (key) keys.push(tc + rel);
    }
  }
  return { frames, keys };
}
