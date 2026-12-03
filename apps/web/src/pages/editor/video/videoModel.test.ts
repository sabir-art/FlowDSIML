import { describe, expect, it } from 'vitest';
import { asVideo, mmss, scaleTicks } from './videoModel';

describe('étape vidéo (F7) : réglages', () => {
  it('lecture prudente, valeurs invalides écartées, pauses triées', () => {
    const v = asVideo({
      cuts: [
        { from: 5000, to: 1000 },
        { from: 1000, to: 2000 },
      ],
      pauses: [
        { id: 'b', t: 9000, title: 'Deux' },
        { id: 'a', t: 1000, title: 'Un', body: 'Texte' },
        { id: '', t: 3 },
      ],
      captions: [{ from: 0, to: 1000, text: '' }],
      autoplayMuted: false,
      frames: { a: 'ws/x.webp', b: 3 },
    });
    expect(v.cuts).toEqual([{ from: 1000, to: 2000 }]);
    expect(v.pauses.map((p) => p.id)).toEqual(['a', 'b']);
    expect(v.captions).toEqual([]);
    expect(v.autoplayMuted).toBe(false);
    expect(v.frames).toEqual({ a: 'ws/x.webp' });
    expect(asVideo(null).autoplayMuted).toBe(true);
    expect(mmss(62000)).toBe('01:02');
  });

  it('piste son (VIDEO-ZOOM-01 §2) : hasSound, ou une voix pour les vidéos d’avant', () => {
    expect(asVideo({ hasSound: true }).hasSound).toBe(true);
    expect(asVideo({ hasVoice: true }).hasSound).toBe(true);
    expect(asVideo({}).hasSound).toBe(false);
    expect(asVideo({ hasSound: 'oui' }).hasSound).toBe(false);
  });

  it('règle des temps : une graduation par seconde sous 10 s, aux quarts au-delà, libellés uniques', () => {
    expect(scaleTicks(3000).map((x) => x.label)).toEqual(['00:00', '00:01', '00:02', '00:03']);
    expect(scaleTicks(12000).map((x) => x.label)).toEqual(['00:00', '00:03', '00:06', '00:09', '00:12']);
    for (const d of [500, 2999, 9999, 10000, 10001, 13000, 61000, 600000]) {
      const labels = scaleTicks(d).map((x) => x.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});

describe('bulle webcam (VIDEO-ZOOM-01 §1)', () => {
  it('ancienne vidéo : pas de réglage', () => {
    expect(asVideo({}).webcam).toBeNull();
  });
  it('réglages gardés, valeurs par défaut de la spec, valeurs inconnues écartées', () => {
    expect(asVideo({ webcam: { show: false, pos: 'tl', size: 'l' } }).webcam).toEqual({
      show: false,
      pos: 'tl',
      size: 'l',
    });
    expect(asVideo({ webcam: {} }).webcam).toEqual({ show: true, pos: 'br', size: 'm' });
    expect(asVideo({ webcam: { pos: 'centre', size: 'xl' } }).webcam).toEqual({
      show: true,
      pos: 'br',
      size: 'm',
    });
  });
});
