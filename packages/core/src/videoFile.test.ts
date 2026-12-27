import { describe, expect, it } from 'vitest';
import { cutWebm, endCuts, keyFrames, plainMedia } from './videoFile';

// Fichiers fabriqués ici, au plus court : la structure des deux formats, avec des repères fictifs à la place du contenu.
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const has = (b: Uint8Array, s: string) => new TextDecoder('latin1').decode(b).includes(s);

// ===== WebM =====
const id = (n: number) => {
  const out: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return out;
};
const el = (n: number, data: number[], unknown = false) => [
  ...id(n),
  ...(unknown ? [0x01, 255, 255, 255, 255, 255, 255, 255] : [0x40 | (data.length >> 8), data.length & 255]),
  ...data,
];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const block = (track: number, rel: number, key: boolean, s: string) =>
  el(0xa3, [0x80 | track, ...u16(rel), key ? 0x80 : 0, ...text(s)]);
const group = (track: number, rel: number, key: boolean, s: string) =>
  el(0xa0, [...el(0xa1, [0x80 | track, ...u16(rel), 0, ...text(s)]), ...(key ? [] : el(0xfb, [1]))]);
const track = (n: number, type: number) =>
  el(0xae, [...el(0xd7, [n]), ...el(0x83, [type]), ...el(0x536e, text('NOM-PISTE'))]);

/** Images toutes les 500 ms, complètes à 0, 2 000 et 4 000 ms ; son toutes les 500 ms ; un cluster de taille inconnue. */
/** `clusters` : temps de chaque cluster ; il commence par une image complète, sauf si `suite`. */
function webm(
  asGroup = false,
  clusters: Array<{ at: number; suite?: boolean; from?: number; n?: number }> = [
    { at: 0 },
    { at: 2000 },
    { at: 4000 },
  ],
) {
  const v = asGroup ? group : block;
  const cluster = ({ at, suite, from = 0, n = 4 }: (typeof clusters)[number], unknown: boolean) =>
    el(
      0x1f43b675,
      [
        ...el(0xe7, u16(at)),
        ...Array.from({ length: n }, (_, i) => from + i * 500).flatMap((r) => [
          ...v(1, r, r === 0 && !suite, `image-${at + r};`),
          ...block(2, r, true, `son-${at + r};`),
        ]),
      ],
      unknown,
    );
  return new Uint8Array([
    ...el(0x1a45dfa3, el(0x4282, text('webm'))),
    ...el(
      0x18538067,
      [
        ...el(0x1549a966, [
          ...el(0x2ad7b1, [0x0f, 0x42, 0x40]),
          ...el(0x7ba9, text('TITRE')),
          ...el(0x4461, text('DATEDATE')),
        ]),
        ...el(0x1654ae6b, [...track(1, 1), ...track(2, 2)]),
        ...clusters.flatMap((c, i) => cluster(c, i > 0)),
        ...el(0x1254c367, text('ETIQUETTES')),
      ],
      true,
    ),
  ]);
}

describe('vidéo WebM', () => {
  it('images complètes : là où la vidéo peut reprendre', () => {
    expect(keyFrames(webm())).toEqual([0, 2000, 4000]);
    expect(keyFrames(webm(true))).toEqual([0, 2000, 4000]);
    expect(keyFrames(new Uint8Array(text('pas une vidéo')))).toEqual([]);
  });

  it('une coupe finit sur l’image complète suivante, ou à la fin', () => {
    const keys = [0, 2000, 4000];
    expect(endCuts([{ from: 900, to: 1200 }], keys, 6000)).toEqual([{ from: 900, to: 2000 }]);
    expect(endCuts([{ from: 900, to: 2000 }], keys, 6000)).toEqual([{ from: 900, to: 2000 }]);
    expect(endCuts([{ from: 4200, to: 4600 }], keys, 6000)).toEqual([{ from: 4200, to: 6000 }]);
  });

  it.each([false, true])(
    'coupe : son contenu n’est plus dans le fichier, le reste est intact (%s)',
    (asGroup) => {
      const src = webm(asGroup);
      const out = cutWebm(src, [{ from: 900, to: 1200 }]);
      expect(out.length).toBe(src.length);
      // 500 : dernière image d'avant la coupe, retirée aussi ; son son reste
      for (const t of [500, 1000, 1500]) expect(has(out, `image-${t};`)).toBe(false);
      for (const t of [1000, 1500]) expect(has(out, `son-${t};`)).toBe(false);
      for (const t of [0, 2000, 2500, 4000, 5500]) expect(has(out, `image-${t};`)).toBe(true);
      for (const t of [0, 500, 2000, 5500]) expect(has(out, `son-${t};`)).toBe(true);
      expect(keyFrames(out)).toEqual([0, 2000, 4000]);
      expect(has(src, 'image-1000;')).toBe(true);
    },
  );

  it('coupe jusqu’à la fin, et plusieurs coupes', () => {
    const out = cutWebm(webm(), [
      { from: 0, to: 100 },
      { from: 4600, to: 4700 },
    ]);
    for (const t of [0, 1500, 4500, 5000, 5500]) expect(has(out, `image-${t};`)).toBe(false);
    for (const t of [2000, 3500, 4000]) expect(has(out, `image-${t};`)).toBe(true);
  });

  it('images complètes espacées de 6 s (ordinateur saturé) : la coupe va jusqu’à la vraie image suivante', () => {
    const src = webm(
      false,
      [0, 2000, 4000, 6000, 8000].map((at) => ({ at, suite: at % 6000 !== 0 })),
    );
    expect(keyFrames(src)).toEqual([0, 6000]);
    expect(endCuts([{ from: 1000, to: 2000 }], keyFrames(src), 10000)).toEqual([{ from: 1000, to: 6000 }]);
    const out = cutWebm(src, [{ from: 1000, to: 2000 }]);
    for (let t = 1000; t < 6000; t += 500)
      expect(has(out, `image-${t};`) || has(out, `son-${t};`)).toBe(false);
    for (const t of [0, 6000, 8000, 9500])
      expect(has(out, `image-${t};`) && has(out, `son-${t};`)).toBe(true);
    // Après la dernière image complète : la vidéo s'arrête à la coupe
    expect(endCuts([{ from: 7000, to: 7500 }], keyFrames(src), 10000)).toEqual([{ from: 7000, to: 10000 }]);
  });

  it('deux clusters de suite au même temps (morceaux assemblés) : même coupe', () => {
    const src = webm(false, [
      { at: 0 },
      { at: 2000, n: 2 },
      { at: 2000, suite: true, from: 1000, n: 2 },
      { at: 4000 },
    ]);
    expect(keyFrames(src)).toEqual([0, 2000, 4000]);
    const out = cutWebm(src, [{ from: 2400, to: 2600 }]);
    for (const t of [2500, 3000, 3500]) expect(has(out, `image-${t};`) || has(out, `son-${t};`)).toBe(false);
    for (const t of [1500, 4000, 5500]) expect(has(out, `image-${t};`)).toBe(true);
  });

  it('deux images au même temps, la seconde complète : la première part avec la coupe', () => {
    // Le premier cluster finit par une image à 2000, le suivant s'ouvre à 2000 sur une image complète
    const src = webm(false, [{ at: 0, n: 5 }, { at: 2000 }, { at: 4000 }]);
    expect(keyFrames(src)).toEqual([0, 2000, 4000]);
    const images = (b: Uint8Array) => new TextDecoder('latin1').decode(b).split('image-2000;').length - 1;
    expect(images(src)).toBe(2);
    const out = cutWebm(src, [{ from: 1000, to: 1500 }]);
    expect(images(out)).toBe(1);
    expect(keyFrames(out)).toEqual([0, 2000, 4000]);
    // Coupe qui commence à cet instant : les deux partent
    expect(images(cutWebm(src, [{ from: 2000, to: 2500 }]))).toBe(0);
  });

  it('descriptions retirées, image et son gardés', () => {
    const src = webm();
    const out = plainMedia(src);
    for (const s of ['TITRE', 'DATEDATE', 'ETIQUETTES', 'NOM-PISTE']) {
      expect(has(src, s)).toBe(true);
      expect(has(out, s)).toBe(false);
    }
    expect(out.length).toBe(src.length);
    expect(keyFrames(out)).toEqual([0, 2000, 4000]);
    for (const t of [0, 3500, 5500]) expect(has(out, `image-${t};`) && has(out, `son-${t};`)).toBe(true);
  });
});

// ===== MP4 =====
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type: string, ...data: number[][]) => {
  const d = data.flat();
  return [...u32(d.length + 8), ...text(type), ...d];
};
const full = (type: string, ...data: number[][]) => box(type, u32(0), ...data);
/** Piste : son type, et ses morceaux (position dans le fichier, tailles des échantillons). */
const trak = (kind: string, chunks: Array<[at: number, sizes: number[]]>) =>
  box(
    'trak',
    full('tkhd', u32(0xaabbccdd), u32(0xaabbccdd), u32(1)),
    box(
      'mdia',
      full('mdhd', u32(0xaabbccdd), u32(0xaabbccdd), u32(1000)),
      full('hdlr', u32(0), text(kind), u32(0), u32(0), u32(0), text(`APPAREIL-${kind}`), [0]),
      box(
        'minf',
        box(
          'stbl',
          full(
            'stsc',
            u32(chunks.length),
            ...chunks.map(([, s], i) => [...u32(i + 1), ...u32(s.length), ...u32(1)]),
          ),
          full(
            'stsz',
            u32(0),
            u32(chunks.flatMap(([, s]) => s).length),
            ...chunks.flatMap(([, s]) => s.map(u32)),
          ),
          full('stco', u32(chunks.length), ...chunks.map(([at]) => u32(at))),
        ),
      ),
    ),
  );
function mp4() {
  const ftyp = box('ftyp', text('isom'), u32(0));
  const parts = ['IMAGE-1', 'POSITION-48.85', 'SON-1', 'IMAGE-2', 'POSITION-2.35', 'SON-2'];
  const at = parts.map((_, i) => ftyp.length + 8 + parts.slice(0, i).join('').length);
  return new Uint8Array([
    ...ftyp,
    ...box('mdat', text(parts.join(''))),
    ...box(
      'moov',
      full('mvhd', u32(0xaabbccdd), u32(0xaabbccdd), u32(1000)),
      trak('vide', [
        [at[0]!, [7]],
        [at[3]!, [7]],
      ]),
      // Échantillons de tailles différentes, deux dans le premier morceau
      trak('meta', [
        [at[1]!, [9, 5]],
        [at[4]!, [13]],
      ]),
      trak('soun', [
        [at[2]!, [5]],
        [at[5]!, [5]],
      ]),
      box('udta', box('\xa9xyz', text('+48.85+002.35/'))),
      box('meta', text('TITRE')),
    ),
    ...box('uuid', text('FABRICANT')),
  ]);
}

describe('vidéo MP4', () => {
  it('descriptions, dates et piste de position retirées ; image, son et taille intacts', () => {
    const src = mp4();
    const out = plainMedia(src);
    expect(out.length).toBe(src.length);
    for (const s of ['POSITION', '48.85', '2.35', 'TITRE', 'FABRICANT', 'APPAREIL', '\xaa\xbb\xcc\xdd']) {
      expect(has(src, s)).toBe(true);
      expect(has(out, s)).toBe(false);
    }
    for (const s of ['IMAGE-1', 'IMAGE-2', 'SON-1', 'SON-2', 'vide', 'soun']) expect(has(out, s)).toBe(true);
    // Une seule fois : refaire le nettoyage ne change plus rien
    expect(plainMedia(out)).toEqual(out);
  });

  it('autre fichier, ou fichier coupé net : rendu sans erreur', () => {
    const other = new Uint8Array(text('autre chose'));
    expect(plainMedia(other)).toBe(other);
    const src = mp4();
    for (const n of [9, 40, 200, src.length - 3]) expect(plainMedia(src.slice(0, n)).length).toBe(n);
    const w = webm();
    for (const n of [5, 40, 200, w.length - 3])
      expect(cutWebm(plainMedia(w.slice(0, n)), [{ from: 0, to: 9 }]).length).toBe(n);
  });
});

describe('son importé', () => {
  it('MP3 : étiquettes de début et de fin retirées', () => {
    const son = [0xff, 0xfb, ...text('SON')];
    const tag = [...text('ID3'), 4, 0, 0, 0, 0, 0, 7, ...text('ARTISTE')];
    const fin = [...text('TAG'), ...text('AUTEUR'), ...new Array<number>(119).fill(0)];
    expect([...plainMedia(new Uint8Array([...tag, ...son, ...fin]))]).toEqual(son);
    expect(plainMedia(new Uint8Array([...tag, ...son])).length).toBe(5);
    expect(plainMedia(new Uint8Array(text('ID3'))).length).toBe(3);
  });

  it('WAV : le format et le son restent', () => {
    const le = (n: number) => [n & 255, (n >> 8) & 255, 0, 0];
    const part = (t: string, d: string) => [...text(t), ...le(d.length), ...text(d)];
    const src = new Uint8Array([
      ...text('RIFF'),
      ...le(60),
      ...text('WAVE'),
      ...part('fmt ', 'FORM'),
      ...part('LIST', 'AUTEUR'),
      ...part('data', 'SONSON'),
    ]);
    const out = plainMedia(src);
    expect(has(out, 'AUTEUR')).toBe(false);
    expect(has(out, 'FORM') && has(out, 'SONSON') && out.length === src.length).toBe(true);
  });
});
