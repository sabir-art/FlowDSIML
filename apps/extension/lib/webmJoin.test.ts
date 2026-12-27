import { describe, expect, it } from 'vitest';
import { joinWebm, webmKeyframes, webmTimeline } from './webmJoin';

// Petit écrivain EBML pour fabriquer des fichiers WebM de test (même forme que ceux de MediaRecorder)
const id = (n: number) => {
  const o: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) o.unshift(v % 256);
  return o;
};
const UNKNOWN = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
const size = (n: number) => [0x40 | (n >> 8), n & 0xff];
const el = (i: number, body: number[], unknown = false) => [
  ...id(i),
  ...(unknown ? UNKNOWN : size(body.length)),
  ...body,
];
const uint = (i: number, v: number) => el(i, v > 255 ? [v >> 8, v & 0xff] : [v]);
const str = (i: number, s: string) => el(i, [...new TextEncoder().encode(s)]);
/** SimpleBlock : piste, instant relatif (16 bits signés), drapeaux, données. */
const block = (track: number, rel: number, key = false) =>
  el(0xa3, [0x80 | track, (rel >> 8) & 0xff, rel & 0xff, key ? 0x80 : 0, 0xaa, 0xbb]);
const header = () => [...el(0x1a45dfa3, [...str(0x4282, 'webm')])];
const head = (codec2: string) => [
  ...el(0x1549a966, [...el(0x2ad7b1, [0x0f, 0x42, 0x40])]),
  ...el(0x1654ae6b, [
    ...el(0xae, [...uint(0xd7, 1), ...str(0x86, 'V_VP9')]),
    ...el(0xae, [...uint(0xd7, 2), ...str(0x86, codec2)]),
  ]),
];
/** Fichier : clusters { timecode, blocs [piste, relatif] }, de taille inconnue ou non. */
function webm(
  clusters: Array<{ tc: number; blocks: Array<[number, number]> }>,
  opts: { unknownClusters?: boolean; codec2?: string } = {},
) {
  const body = [
    ...head(opts.codec2 ?? 'A_OPUS'),
    ...clusters.flatMap((c) =>
      el(
        0x1f43b675,
        [...uint(0xe7, c.tc), ...c.blocks.flatMap(([t, r], i) => block(t, r, i === 0))],
        !!opts.unknownClusters,
      ),
    ),
  ];
  return Uint8Array.from([...header(), ...el(0x18538067, body, true)]);
}

describe('assemblage des morceaux WebM (VIDEO-ZOOM-01 §4)', () => {
  const a = webm([
    {
      tc: 0,
      blocks: [
        [1, 0],
        [2, 0],
        [1, 33],
        [2, 20],
      ],
    },
    {
      tc: 1000,
      blocks: [
        [1, 0],
        [1, 33],
        [1, 66],
      ],
    },
  ]);
  const b = webm(
    [
      {
        tc: 0,
        blocks: [
          [1, 0],
          [2, 0],
          [1, 33],
        ],
      },
    ],
    { unknownClusters: true },
  );

  it('un seul morceau : rendu tel quel', () => {
    expect(joinWebm([a], [0])).toBe(a);
  });
  it('lit un fichier de MediaRecorder (segment et clusters de taille inconnue)', () => {
    expect(webmTimeline(b)).toEqual({ clusters: [0], blocks: [0, 0, 33], tracks: '1:V_VP9,2:A_OPUS' });
  });
  it('décale les clusters du morceau suivant de son départ, garde tous les blocs', () => {
    const out = joinWebm([a, b], [0, 2000]);
    const t = webmTimeline(out);
    expect(t.clusters).toEqual([0, 1000, 2000]);
    expect(t.blocks).toEqual([0, 0, 33, 20, 1000, 1033, 1066, 2000, 2000, 2033]);
    expect(t.tracks).toBe('1:V_VP9,2:A_OPUS');
  });
  it('un seul en-tête EBML et un seul en-tête de pistes', () => {
    const out = joinWebm([a, b], [0, 2000]);
    const count = (sig: number[]) => {
      let n = 0;
      for (let i = 0; i + sig.length <= out.length; i++) if (sig.every((x, j) => out[i + j] === x)) n++;
      return n;
    };
    expect(count([0x1a, 0x45, 0xdf, 0xa3])).toBe(1);
    expect(count([0x16, 0x54, 0xae, 0x6b])).toBe(1);
  });
  it('chevauchement : les images du morceau précédent après le départ du suivant sont retirées', () => {
    const t = webmTimeline(joinWebm([a, b], [0, 1050]));
    expect(t.blocks).toEqual([0, 0, 33, 20, 1000, 1033, 1050, 1050, 1083]);
  });
  it('trois morceaux, grands décalages (Timecode sur plusieurs octets)', () => {
    const t = webmTimeline(joinWebm([a, b, b], [0, 2000, 70_000]));
    expect(t.clusters).toEqual([0, 1000, 2000, 70_000]);
    expect(t.blocks.slice(-3)).toEqual([70_000, 70_000, 70_033]);
  });
  it('refuse des morceaux aux pistes différentes', () => {
    expect(() =>
      joinWebm([a, webm([{ tc: 0, blocks: [[1, 0]] }], { codec2: 'A_VORBIS' })], [0, 1000]),
    ).toThrow('WEBM_MISMATCH');
  });
  it('ignore un morceau vide (enregistreur remplacé avant d’avoir rien produit)', () => {
    const vide = new Uint8Array(0);
    const t = webmTimeline(joinWebm([a, vide, b, vide], [0, 1500, 2000, 2500]));
    expect(t.clusters).toEqual(webmTimeline(joinWebm([a, b], [0, 2000])).clusters);
    expect(webmTimeline(joinWebm([vide, a], [0, 500])).clusters).toEqual(webmTimeline(a).clusters);
    expect(() => joinWebm([vide, vide], [0, 500])).toThrow('WEBM_EMPTY');
  });
  it('refuse ce qui n’est pas un WebM', () => {
    expect(() => joinWebm([Uint8Array.of(1, 2, 3), b], [0, 1000])).toThrow();
  });
});

describe('images clés d’un WebM', () => {
  it('rend les instants des images de la piste vidéo, et ceux des images clés', () => {
    // Le premier bloc de chaque cluster est une image clé (voir `webm`) ; la piste 2 est le son
    const f = webm([
      {
        tc: 0,
        blocks: [
          [1, 0],
          [2, 0],
          [1, 33],
          [1, 66],
        ],
      },
      {
        tc: 1000,
        blocks: [
          [1, 0],
          [1, 33],
        ],
      },
    ]);
    expect(webmKeyframes(f)).toEqual({ frames: [0, 33, 66, 1000, 1033], keys: [0, 1000] });
  });
  it('clusters de taille inconnue : même lecture', () => {
    const f = webm(
      [
        {
          tc: 0,
          blocks: [
            [1, 0],
            [1, 33],
          ],
        },
      ],
      { unknownClusters: true },
    );
    expect(webmKeyframes(f).keys).toEqual([0]);
  });
  it('groupes de blocs : image clé quand elle ne renvoie à aucune autre', () => {
    const groupe = (rel: number, ref: boolean) =>
      el(0xa0, [
        ...el(0xa1, [0x81, (rel >> 8) & 0xff, rel & 0xff, 0, 0xaa]),
        ...(ref ? el(0xfb, [0xdf]) : []),
      ]);
    const f = Uint8Array.from([
      ...header(),
      ...el(
        0x18538067,
        [
          ...head('A_OPUS'),
          ...el(0x1f43b675, [
            ...uint(0xe7, 0),
            ...groupe(0, false),
            ...groupe(33, true),
            ...groupe(66, true),
          ]),
          ...el(0x1f43b675, [...uint(0xe7, 1000), ...groupe(0, false), ...groupe(33, true)]),
        ],
        true,
      ),
    ]);
    expect(webmKeyframes(f)).toEqual({ frames: [0, 33, 66, 1000, 1033], keys: [0, 1000] });
  });
});
