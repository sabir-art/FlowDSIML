import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));
const compact = vi.hoisted(() => ({ fails: false }));
vi.mock('@flowdsiml/core', async (load) => {
  const core = await load<typeof import('@flowdsiml/core')>();
  return { ...core, compactWebm: (b: Uint8Array) => (compact.fails ? null : core.compactWebm(b)) };
});
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { publishedVideo, videoName } from './publishVideos';

// Vidéo fictive de 10 s des e2e : verte, rouge de 4 à 6 s, puis bleue
const video = new Uint8Array(readFileSync(resolve(__dirname, '../../e2e/fixture-video-coupe.webm')));
const job = { imported: false, cuts: [{ from: 4000, to: 6000 }] };

describe('vidéo publiée', () => {
  afterEach(() => {
    compact.fails = false;
    vi.restoreAllMocks();
  });
  it('enregistrée et coupée : fichier allégé ; un ancien nom garde la taille de l’original', () => {
    const { file, replaced } = publishedVideo(video, job);
    expect(file.length).toBeLessThan(replaced.length);
    expect(replaced.length).toBe(video.length);
  });
  it('relecture en échec : le fichier coupé, non allégé, et une ligne dans le journal', () => {
    compact.fails = true;
    const journal = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { file, replaced } = publishedVideo(video, job);
    expect(file).toBe(replaced);
    expect(file).not.toEqual(video);
    expect(journal).toHaveBeenCalledOnce();
  });
  it('importée, ou copiée telle quelle : jamais allégée', () => {
    expect(publishedVideo(video, { ...job, imported: true }).file.length).toBe(video.length);
    expect(publishedVideo(video, undefined).file).toBe(video);
  });
  it('nom : même empreinte que dans la base (videos_publiees_regle.test.sql)', async () => {
    const cuts = [
      { from: 900, to: 2000 },
      { from: 4200, to: 6000 },
    ];
    expect(await videoName('v.webm', cuts)).toBe('v-c1-b2d80dc38c21.webm');
    expect(await videoName('v.webm', [])).toBe('v-c1.webm');
  });
});
