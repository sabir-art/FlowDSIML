import { describe, expect, it } from 'vitest';
import { inParallel } from './parallel';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('inParallel', () => {
  it('traite tout, sans dépasser la limite', async () => {
    let now = 0;
    let most = 0;
    const done: number[] = [];
    await inParallel([5, 1, 4, 2, 3, 6], 3, async (n) => {
      most = Math.max(most, ++now);
      await pause(n);
      now--;
      done.push(n);
    });
    expect(most).toBe(3);
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('au premier échec : plus rien ne démarre, ce qui est parti finit, l’erreur est rendue', async () => {
    const started: number[] = [];
    const ended: number[] = [];
    await expect(
      inParallel([1, 2, 3, 4], 2, async (n) => {
        started.push(n);
        await pause(n === 1 ? 1 : 10);
        if (n === 1) throw new Error('refusé');
        ended.push(n);
      }),
    ).rejects.toThrow('refusé');
    expect(started).toEqual([1, 2]);
    expect(ended).toEqual([2]);
  });
  it('liste vide : rien à faire', async () => {
    await expect(inParallel([], 4, async () => undefined)).resolves.toBeUndefined();
  });
});
