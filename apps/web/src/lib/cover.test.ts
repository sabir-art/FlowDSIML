// r108 §2 : la vignette choisie est faite comme l'image publiée de l'étape (masques incrustés, images ajoutées
// visibles seulement, recadrage découpé) : une zone masquée ne sort jamais en vignette.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const downloads: string[] = [];
const uploads: Array<{ path: string; type?: string }> = [];
const updates: Array<{ cover_path: string | null; id: string }> = [];
/** Étape rendue par la base (vignette à refaire). */
let step: Record<string, unknown> | null = null;
const burn = vi.fn(async () => new Blob(['cuite'], { type: 'image/webp' }));

vi.mock('./publish', () => ({ burnStep: (...a: unknown[]) => burn(...(a as [])) }));
vi.mock('./supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        download: async (p: string) => {
          downloads.push(p);
          return { data: new Blob(['img']), error: null };
        },
        upload: async (path: string, _b: Blob, o: { contentType?: string }) => {
          uploads.push({ path, type: o.contentType });
          return { data: { path }, error: null };
        },
      }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: step, error: null }) }) }),
      update: (row: { cover_path: string | null }) => ({
        eq: async (_c: string, id: string) => {
          updates.push({ ...row, id });
          return { error: null };
        },
      }),
    }),
  },
}));
vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10 }));

const { redrawCover, stepToCover } = await import('./cover');
const { coverStepId } = await import('./coverPath');

const demo = { id: 'd1', workspace_id: 'w1' };

describe('vignette choisie', () => {
  beforeEach(() => {
    downloads.length = 0;
    uploads.length = 0;
    updates.length = 0;
    burn.mockClear();
  });

  it('masques, images ajoutées visibles et recadrage incrustés ; fichier dans l’espace ; posé sur la démo', async () => {
    const path = await stepToCover(demo, {
      id: 's1',
      image_path: 'w1/d1/s1.png',
      blurs: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }],
      options: {
        crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
        images: [
          { path: 'w1/d1/logo.png', x: 0, y: 0, w: 0.1, h: 0.1 },
          { path: 'w1/d1/cache.png', x: 0, y: 0, w: 0.1, h: 0.1, hidden: true },
        ],
      },
    });
    expect(path).toMatch(/^w1\/d1\/cover-s1-[a-z0-9]+\.webp$/);
    expect(downloads).toEqual(['w1/d1/s1.png', 'w1/d1/logo.png']);
    const opts = (burn.mock.calls[0] as unknown as [Blob, Record<string, unknown>])[1];
    expect(opts.blurs).toEqual([{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }]);
    expect((opts.layers as unknown[]).length).toBe(1);
    expect(opts.cut).toBe(true);
    expect(opts.crop).toBeTruthy();
    expect(uploads).toEqual([{ path, type: 'image/webp' }]);
    expect(updates).toEqual([{ id: 'd1', cover_path: path }]);
  });

  it('étape sans image : refusée, rien n’est écrit', async () => {
    await expect(stepToCover(demo, { id: 's2', image_path: null })).rejects.toThrow('NO_IMAGE');
    expect(uploads).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('étape d’origine lue dans le nom du fichier', () => {
    expect(coverStepId('w1/d1/cover-0b5c1f0e-0000-4000-8000-000000000001-ab12cd.webp')).toBe(
      '0b5c1f0e-0000-4000-8000-000000000001',
    );
    expect(coverStepId('w1/d1/s1.png')).toBeNull();
    expect(coverStepId(null)).toBeNull();
  });

  it('à la publication : une ancienne vignette masquée est refaite, une vignette actuelle est gardée', async () => {
    const zone = [{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }];
    step = { id: 's1', image_path: 'w1/d1/s1.png', blurs: zone, options: {} };
    expect(await redrawCover('w1/d1/cover-s1-abc123.webp')).toBeInstanceOf(Blob);
    expect(await redrawCover(await stepToCover(demo, step as never))).toBeNull();
    step = { ...step, blurs: [] };
    expect(await redrawCover('w1/d1/cover-s1-abc123.webp')).toBeNull();
    step = null;
    expect(await redrawCover('w1/d1/cover-s1-abc123.webp')).toBeNull();
  });
});
