import { describe, expect, it } from 'vitest';
import { CHUNK_LIMITS, collectChunks, isJsonp } from './liveChunks';

const get = (map: Record<string, string | null>) => async (u: string) => map[u] ?? null;

describe('liveChunks (L23) : scripts chargés à la demande', () => {
  it('JSONP : une adresse avec callback, jsonp ou jsoncallback n’est pas du code', () => {
    expect(isJsonp('https://site.example/api?callback=cb1')).toBe(true);
    expect(isJsonp('https://site.example/api?x=1&JSONP=f')).toBe(true);
    expect(isJsonp('https://site.example/api?jsoncallback=f')).toBe(true);
    expect(isJsonp('https://site.example/client/lib/vue.js?r=1700000000')).toBe(false);
    expect(isJsonp('https://site.example/callback.js')).toBe(false);
    expect(isJsonp('pas une adresse')).toBe(true);
  });
  it('garde l’adresse telle que demandée (paramètres compris) et le code brut, dans l’ordre', async () => {
    const r = await collectChunks({
      candidates: ['https://s.example/a.js?r=12', 'https://s.example/b.js'],
      known: new Set(),
      get: get({ 'https://s.example/a.js?r=12': 'A()', 'https://s.example/b.js': 'B()' }),
      total: 0,
      totalMax: 1000,
    });
    expect(r).toEqual({
      chunks: [
        { url: 'https://s.example/a.js?r=12', code: 'A()' },
        { url: 'https://s.example/b.js', code: 'B()' },
      ],
      missing: 0,
    });
  });
  it('écarte les scripts du document, les modules, le JSONP, les doublons et ce qui n’est pas http(s)', async () => {
    const r = await collectChunks({
      candidates: [
        'https://s.example/app.js',
        'https://s.example/mod.js',
        'https://s.example/data?callback=x',
        'https://s.example/c.js',
        'https://s.example/c.js',
        'blob:https://s.example/1',
        'data:text/javascript,1',
      ],
      known: new Set(['https://s.example/app.js', 'https://s.example/mod.js']),
      get: get({ 'https://s.example/c.js': 'C()', 'https://s.example/data?callback=x': 'x({})' }),
      total: 0,
      totalMax: 1000,
    });
    expect(r.chunks.map((c) => c.url)).toEqual(['https://s.example/c.js']);
    expect(r.missing).toBe(0);
  });
  it('illisible, trop lourd (3 Mo) ou au-delà du total commun : compté dans missing, le reste est gardé', async () => {
    const big = 'x'.repeat(CHUNK_LIMITS.each + 1);
    const r = await collectChunks({
      candidates: [
        'https://s.example/1.js',
        'https://s.example/gros.js',
        'https://s.example/2.js',
        'https://s.example/3.js',
      ],
      known: new Set(),
      get: get({
        'https://s.example/1.js': null,
        'https://s.example/gros.js': big,
        'https://s.example/2.js': '12345678',
        'https://s.example/3.js': '123',
      }),
      total: 90,
      totalMax: 100,
    });
    // 2.js (8 octets) passe : 90 + 8 ≤ 100 ; 3.js dépasserait (98 + 3)
    expect(r.chunks.map((c) => c.url)).toEqual(['https://s.example/2.js']);
    expect(r.missing).toBe(3);
  });
  it('2 000 scripts au plus : le reste est compté dans missing, sans être lu', async () => {
    let lus = 0;
    const r = await collectChunks({
      candidates: Array.from({ length: CHUNK_LIMITS.count + 7 }, (_, i) => `https://s.example/m/${i}.js`),
      known: new Set(),
      get: async () => {
        lus++;
        return 'x';
      },
      total: 0,
      totalMax: 1e9,
    });
    expect(r.chunks).toHaveLength(CHUNK_LIMITS.count);
    expect(r.missing).toBe(7);
    expect(lus).toBe(CHUNK_LIMITS.count);
  });
});
