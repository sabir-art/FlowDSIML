import { describe, expect, it, vi } from 'vitest';
vi.mock('./api', () => ({ workspaceLeads: vi.fn(), workspaceSessions: vi.fn() }));
import { readAll } from './analyticsExports';

const base = Array.from({ length: 250 }, (_, i) => i);
const page = (size: number) => (o: number) =>
  Promise.resolve({ data: { total: base.length, rows: base.slice(o, o + size) }, error: null });

describe('export de toutes les pages', () => {
  it('lit chaque page une fois, dans l’ordre', async () => {
    const read = vi.fn(page(100));
    expect(await readAll(100, read)).toEqual(base);
    expect(read.mock.calls.map((c) => c[0])).toEqual([0, 100, 200]);
  });
  it('s’arrête sur une liste vide', async () => {
    expect(await readAll(100, () => Promise.resolve({ data: { total: 0, rows: [] }, error: null }))).toEqual(
      [],
    );
  });
  it('une page en échec n’exporte pas un fichier incomplet', async () => {
    await expect(readAll(100, () => Promise.resolve({ data: null, error: new Error('x') }))).rejects.toThrow(
      'x',
    );
  });
});
