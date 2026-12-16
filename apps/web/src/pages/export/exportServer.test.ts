/**
 * L27 (b) : paquet SCORM reçu en flux depuis la fonction exports. Avancement « Captures n sur N » d'après les octets
 * des captures (écrites en premier), erreurs du serveur traduites. Faux fetch, données fictives.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: null } }) } },
}));

const { serverScorm, ExportImageMissing, ExportTooBig, ExportTruncated } = await import('./exportServer');
const { ExportRefused } = await import('./exportTicket');

const OPTS = { version: '1.2' as const, pass: { kind: 'steps' as const }, stats: false };

/** Réponse en flux : un morceau par tour de boucle. */
function streamed(chunks: number[], headers: Record<string, string>): Response {
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (i < chunks.length) c.enqueue(new Uint8Array(chunks[i++]!));
      else c.close();
    },
  });
  return new Response(body, { status: 200, headers });
}

afterEach(() => vi.unstubAllGlobals());

describe('serverScorm', () => {
  it('reçoit le paquet en flux ; avancement par captures d’après leurs octets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          streamed([100, 100, 100, 5000], {
            'content-disposition': `attachment; filename="x.zip"; filename*=UTF-8''cr%C3%A9er-scorm12.zip`,
            'x-export-size': '5300',
            'x-export-images': '3',
            'x-export-images-size': '300',
            'x-export-version': '3',
            'x-export-version-id': 'ver-3',
          }),
        ),
      ),
    );
    const seen: string[] = [];
    const r = await serverScorm('d-1', OPTS, new AbortController().signal, 'secours.zip', (d, t) =>
      seen.push(`${d}/${t}`),
    );
    // Ne recule jamais, chaque valeur une fois ; 3 sur 3 seulement une fois tout le paquet reçu (P3)
    expect(seen).toEqual(['0/3', '1/3', '2/3', '3/3']);
    expect(r.bytes.length).toBe(5300);
    expect([r.name, r.versionId, r.versionNumber]).toEqual(['créer-scorm12.zip', 'ver-3', 3]);
  });

  it('erreurs avant le flux : capture absente, trop lourd, refus', async () => {
    const fail = (status: number, body: unknown) =>
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
      );
    const call = () => serverScorm('d-1', OPTS, new AbortController().signal, 'x.zip');

    fail(422, { error: 'IMAGE', step: 2, stepId: 's2' });
    const img = await call().catch((e: unknown) => e);
    expect(img).toBeInstanceOf(ExportImageMissing);
    expect((img as InstanceType<typeof ExportImageMissing>).step).toEqual({ n: 2, id: 's2' });

    fail(413, { error: 'TOO_BIG' });
    await expect(call()).rejects.toBeInstanceOf(ExportTooBig);

    fail(429, { error: 'RATE_LIMIT', minutes: 4 });
    const rate = await call().catch((e: unknown) => e);
    expect(rate).toBeInstanceOf(ExportRefused);
    expect((rate as InstanceType<typeof ExportRefused>).minutes).toBe(4);
  });

  it('paquet incomplet (taille reçue ≠ taille annoncée, ou flux coupé) : erreur, aucun fichier', async () => {
    const call = () => serverScorm('d-1', OPTS, new AbortController().signal, 'x.zip');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(streamed([100, 100], { 'x-export-size': '5300' }))),
    );
    await expect(call()).rejects.toBeInstanceOf(ExportTruncated);
    const cut = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array(100));
        c.error(new TypeError('network error'));
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(cut, { status: 200, headers: { 'x-export-size': '5300' } }))),
    );
    await expect(call()).rejects.toBeInstanceOf(ExportTruncated);
  });

  it('avancement : jamais N sur N avant la fin, même quand les captures arrivent d’un coup', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          streamed([900, 50, 50], {
            'x-export-size': '1000',
            'x-export-images': '11',
            'x-export-images-size': '900',
          }),
        ),
      ),
    );
    const seen: number[] = [];
    await serverScorm('d-1', OPTS, new AbortController().signal, 'x.zip', (d) => seen.push(d));
    expect(seen).toEqual([0, 10, 11]);
    expect(seen.every((v, i) => i === 0 || v > seen[i - 1]!)).toBe(true);
  });
});
