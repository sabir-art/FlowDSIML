import { describe, expect, it } from 'vitest';
import { cutWebm, keyFrames, plainMedia } from './videoFile';
import { blocksOf } from './webm';
import { compactWebm, sameWebm } from './webmCompact';
import { has, text, webm } from './webm.fixture';

const coupe = (b: Uint8Array) => cutWebm(plainMedia(b), [{ from: 900, to: 2000 }]);
const contenu = (b: Uint8Array) =>
  blocksOf(b).map((x) => [
    x.track,
    x.ms,
    x.key,
    new TextDecoder('latin1').decode(b.subarray(x.start, x.end)),
  ]);
/** Position d'un repère dans le fichier. */
const place = (b: Uint8Array, s: string) => b.findIndex((_, i) => text(s).every((c, j) => b[i + j] === c));

describe('WebM allégé', () => {
  it.each([false, true])('sans la place de la coupe, mêmes images et mêmes sons (%s)', (asGroup) => {
    const cut = coupe(webm(asGroup));
    const out = compactWebm(cut)!;
    expect(contenu(out)).toEqual(contenu(cut));
    expect(contenu(out).length).toBeGreaterThan(10);
    expect(keyFrames(out)).toEqual([0, 2000, 4000]);
    for (const s of ['image-1000;', 'son-1500;', 'TITRE', 'ETIQUETTES']) expect(has(out, s)).toBe(false);
  });

  it('plus une coupe est longue, plus le fichier maigrit', () => {
    const long = webm(false, Array.from({ length: 40 }, (_, i) => ({ at: i * 2000 })).slice(0, 30));
    const poids = [10_000, 30_000, 50_000].map(
      (to) => compactWebm(cutWebm(long, [{ from: 2000, to }]))!.length,
    );
    expect(poids[0]).toBeGreaterThan(poids[1]!);
    expect(poids[1]).toBeGreaterThan(poids[2]!);
    expect(poids[2]).toBeLessThan(long.length / 2);
  });

  it('durée écrite dans l’en-tête : la fin de la dernière image', () => {
    const out = compactWebm(coupe(webm()))!;
    // Élément Duration (0x4489) écrit avec une taille sur 8 octets, puis un nombre à virgule sur 8 octets
    const at = place(out, '\x44\x89\x01');
    expect(new DataView(out.buffer, out.byteOffset + at + 10, 8).getFloat64(0)).toBe(6000);
  });

  it('un groupe d’images entièrement coupé disparaît, et l’index avec lui', () => {
    const cut = cutWebm(webm(), [{ from: 1900, to: 4000 }]);
    const out = compactWebm(cut)!;
    expect(keyFrames(out)).toEqual([0, 4000]);
    expect(contenu(out)).toEqual(contenu(cut));
  });

  it('pas du WebM, ou sans image complète : null', () => {
    expect(compactWebm(new Uint8Array(text('pas une vidéo')))).toBeNull();
    expect(compactWebm(new Uint8Array())).toBeNull();
    expect(compactWebm(webm(false, [{ at: 0, suite: true }]))).toBeNull();
  });
});

describe('relecture du fichier réécrit', () => {
  const cut = coupe(webm());
  const out = compactWebm(cut)!;
  const abime = (change: (b: Uint8Array) => void) => {
    const b = out.slice();
    change(b);
    return b;
  };
  it('le bon fichier passe', () => expect(sameWebm(cut, out)).toBe(true));
  it.each<[string, Uint8Array]>([
    ['un octet d’une image', abime((b) => (b[place(b, 'image-2500;') + 6]! ^= 1))],
    ['un octet d’un son', abime((b) => (b[place(b, 'son-4000;') + 4]! ^= 1))],
    ['un temps', abime((b) => (b[place(b, 'image-2500;') - 2]! ^= 1))],
    ['le type d’une image', abime((b) => (b[place(b, 'image-2000;') - 1]! ^= 0x80))],
    ['une piste', abime((b) => (b[place(b, '\x83\x40\x01') + 3]! ^= 3))],
    ['une position de l’index', abime((b) => (b[place(b, '\xf1\x01') + 14]! ^= 1))],
    ['un temps de l’index', abime((b) => (b[place(b, '\xb3\x01') + 14]! ^= 1))],
    ['la fin du fichier', out.slice(0, -40)],
    ['tout le contenu', new Uint8Array()],
  ])('écart vu : %s', (_, b) => expect(sameWebm(cut, b)).toBe(false));
});
