import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeSound } from './exportMedia';

// Export MP4 (a) : nouvel essai du décodage du son, puis « son illisible » signalé si l'étape doit en avoir.
// fetch et OfflineAudioContext sont simulés : chaque appel de décodage prend le résultat suivant de la liste.
function fakeAudio(results: Array<'ok' | 'fail'>) {
  const calls = { decode: 0 };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(new ArrayBuffer(8))),
  );
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData() {
        const r = results[calls.decode++];
        if (r !== 'ok')
          return Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError'));
        const data = new Float32Array([0.1, 0.2]);
        return Promise.resolve({ numberOfChannels: 1, getChannelData: () => data });
      }
    },
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('decodeSound', () => {
  it('son lu du premier coup : un seul essai', async () => {
    const calls = fakeAudio(['ok']);
    const r = await decodeSound('v.webm', new AbortController().signal, true);
    expect(r.channels).toHaveLength(1);
    expect(r.unreadable).toBe(false);
    expect(calls.decode).toBe(1);
  });

  it('échec puis réussite : le nouvel essai donne le son', async () => {
    const calls = fakeAudio(['fail', 'ok']);
    const r = await decodeSound('v.webm', new AbortController().signal, true);
    expect(r.channels).toHaveLength(1);
    expect(r.unreadable).toBe(false);
    expect(calls.decode).toBe(2);
  });

  it('deux échecs, son attendu : illisible', async () => {
    const calls = fakeAudio(['fail', 'fail']);
    const r = await decodeSound('v.webm', new AbortController().signal, true);
    expect(r).toEqual({ channels: [], unreadable: true });
    expect(calls.decode).toBe(2);
  });

  it('deux échecs, pas de son attendu : vidéo muette, rien à signaler', async () => {
    fakeAudio(['fail', 'fail']);
    const r = await decodeSound('v.webm', new AbortController().signal);
    expect(r).toEqual({ channels: [], unreadable: false });
  });

  it('export annulé : l’annulation remonte, sans nouvel essai', async () => {
    const calls = fakeAudio(['ok']);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new DOMException('Export annulé', 'AbortError'))),
    );
    await expect(decodeSound('v.webm', new AbortController().signal, true)).rejects.toThrow('Export annulé');
    expect(calls.decode).toBe(0);
  });
});
