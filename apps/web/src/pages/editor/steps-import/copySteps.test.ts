import { describe, expect, it } from 'vitest';
import type { HotspotRow, StepRow } from '../types';
import { copySteps, type CopyDeps } from './copySteps';

const steps = [
  { id: 'a', demo_id: 'src', image_path: 'ws/src/a.png', options: { choices: [] }, chapter_id: 'c1' },
  {
    id: 'b',
    demo_id: 'src',
    image_path: 'ws/src/b.png',
    voice_path: 'ws/src/b.mp3',
    html_live_path: 'ws/src/b-vivant.html',
    options: { rulesElse: { type: 'goto', stepId: 'z' } },
  },
] as unknown as StepRow[];
const hotspots = [
  { id: 'h1', step_id: 'a', action: { type: 'goto', stepId: 'b' } },
  { id: 'h2', step_id: 'x', action: null },
] as unknown as HotspotRow[];

function deps(fail?: 'copy' | 'steps' | 'spots') {
  const log = {
    copied: [] as string[],
    removed: [] as string[],
    deleted: [] as string[],
    spots: [] as unknown[],
  };
  let n = 0;
  const d: CopyDeps = {
    uuid: () => `u${++n}`,
    copy: async (b, _from, to) => {
      if (fail === 'copy' && log.copied.length === 2) return { error: new Error('copie') };
      log.copied.push(`${b}:${to}`);
      return { error: null };
    },
    remove: async (b, paths) => void log.removed.push(...paths.map((p) => `${b}:${p}`)),
    insertSteps: async (rows) =>
      fail === 'steps' ? { data: null, error: new Error('x') } : { data: rows, error: null },
    insertSpots: async (rows) => {
      log.spots.push(...rows);
      return fail === 'spots' ? { data: null, error: new Error('x') } : { data: rows, error: null };
    },
    deleteSteps: async (ids) => void log.deleted.push(...ids),
  };
  return { d, log };
}
const to = { demoId: 'dst', workspaceId: 'ws', position: 3 };

describe('P1-2 : copie des étapes, tout ou rien', () => {
  it('fichiers copiés dans la démo cible, liens suivis ou remis à « Étape suivante »', async () => {
    const { d, log } = deps();
    const r = await copySteps({ steps, hotspots }, to, d);
    expect(log.copied).toEqual(['captures:ws/dst/u3.png', 'captures:ws/dst/u4.png', 'voices:ws/dst/u5.mp3']);
    expect(r.steps.map((s) => [s.id, s.demo_id, s.position, s.image_path, s.chapter_id])).toEqual([
      ['u1', 'dst', 3, 'ws/dst/u3.png', null],
      ['u2', 'dst', 4, 'ws/dst/u4.png', null],
    ]);
    // Hotspot d'une étape non copiée : jamais repris ; lien vers « b » : suit sa copie « u2 »
    expect(r.hotspots).toHaveLength(1);
    expect(r.hotspots[0]).toMatchObject({
      step_id: 'u1',
      demo_id: 'dst',
      action: { type: 'goto', stepId: 'u2' },
    });
    expect(r.relinked).toBe(1);
    // Page vivante : l'enregistrement ne suit pas (copie inerte), et c'est compté pour le toast
    expect(r.inert).toBe(1);
    expect(r.steps[1]).toMatchObject({ html_live_path: null });
  });
  it.each(['copy', 'steps', 'spots'] as const)(
    'échec (%s) : rien ne reste, ni étape ni fichier',
    async (fail) => {
      const { d, log } = deps(fail);
      await expect(copySteps({ steps, hotspots }, to, d)).rejects.toThrow();
      expect(log.removed.sort()).toEqual([...log.copied].sort());
      expect(log.deleted).toEqual(fail === 'spots' ? ['u1', 'u2'] : []);
    },
  );
});
