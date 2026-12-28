// Fichiers fabriqués ici, au plus court : la structure des deux formats, avec des repères fictifs à la place du contenu.
export const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
export const has = (b: Uint8Array, s: string) => new TextDecoder('latin1').decode(b).includes(s);

// ===== WebM =====
const id = (n: number) => {
  const out: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return out;
};
export const el = (n: number, data: number[], unknown = false) => [
  ...id(n),
  ...(unknown ? [0x01, 255, 255, 255, 255, 255, 255, 255] : [0x40 | (data.length >> 8), data.length & 255]),
  ...data,
];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
export const block = (track: number, rel: number, key: boolean, s: string) =>
  el(0xa3, [0x80 | track, ...u16(rel), key ? 0x80 : 0, ...text(s)]);
export const group = (track: number, rel: number, key: boolean, s: string) =>
  el(0xa0, [...el(0xa1, [0x80 | track, ...u16(rel), 0, ...text(s)]), ...(key ? [] : el(0xfb, [1]))]);
const track = (n: number, type: number) =>
  el(0xae, [...el(0xd7, [n]), ...el(0x83, [type]), ...el(0x536e, text('NOM-PISTE'))]);

/** Images toutes les 500 ms, complètes à 0, 2 000 et 4 000 ms ; son toutes les 500 ms ; un cluster de taille inconnue. */
/** `clusters` : temps de chaque cluster ; il commence par une image complète, sauf si `suite`. */
export function webm(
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
