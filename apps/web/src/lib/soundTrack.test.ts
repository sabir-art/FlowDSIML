import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectSound, hasAudibleSamples } from './soundTrack';

/** Faux contexte audio : `decode` décide de ce que donne le décodage. */
function fakeAudio(decode: () => Promise<{ length: number; getChannelData: () => Float32Array }>) {
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData = decode;
    },
  );
}
/** Faux fichier : le Blob de jsdom n'a pas arrayBuffer. */
const file = () => ({ arrayBuffer: async () => new ArrayBuffer(16) });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('piste son d’une vidéo importée', () => {
  it('distingue le son du silence et du bruit numérique', () => {
    expect(hasAudibleSamples(new Float32Array([0, 0.2, -0.5]))).toBe(true);
    expect(hasAudibleSamples(new Float32Array([0, -0.3]))).toBe(true);
    expect(hasAudibleSamples(new Float32Array(100))).toBe(false);
    expect(hasAudibleSamples(new Float32Array([0.00005, -0.00005]))).toBe(false);
    expect(hasAudibleSamples([])).toBe(false);
  });
  it('vrai pour une piste audible', async () => {
    fakeAudio(async () => ({ length: 3, getChannelData: () => new Float32Array([0, 0.4, 0]) }));
    expect(await detectSound(file())).toBe(true);
  });
  it('faux pour une piste muette', async () => {
    fakeAudio(async () => ({ length: 3, getChannelData: () => new Float32Array(3) }));
    expect(await detectSound(file())).toBe(false);
  });
  it('faux sans piste son ou fichier illisible, sans erreur', async () => {
    fakeAudio(() => Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError')));
    expect(await detectSound(file())).toBe(false);
  });
  it('faux si le décodage traîne', async () => {
    vi.useFakeTimers();
    fakeAudio(() => new Promise(() => {}));
    const r = detectSound(file(), 1000);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await r).toBe(false);
  });
  it('faux si le fichier ne se lit pas', async () => {
    fakeAudio(async () => ({ length: 3, getChannelData: () => new Float32Array([0.4]) }));
    expect(
      await detectSound({
        arrayBuffer: () => {
          throw new Error('lecture impossible');
        },
      }),
    ).toBe(false);
  });
  it('faux sans contexte audio dans le navigateur', async () => {
    vi.stubGlobal('OfflineAudioContext', undefined);
    expect(await detectSound(file())).toBe(false);
  });
});
