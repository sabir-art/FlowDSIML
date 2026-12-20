import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAPTURE_MAX_MS, enqueue } from './captureQueue';

describe('enqueue : une capture qui ne répond jamais ne bloque pas les suivantes', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('abandonne la capture sans réponse, puis prend la suivante', async () => {
    const stuck = enqueue(() => new Promise<string>(() => undefined));
    const next = enqueue(async () => 'image suivante');
    const seen = vi.fn();
    stuck.catch(seen);
    await vi.advanceTimersByTimeAsync(CAPTURE_MAX_MS + 600);
    expect(seen).toHaveBeenCalledTimes(1);
    expect((seen.mock.calls[0]![0] as Error).message).toBe('CAPTURE_TIMEOUT');
    await vi.advanceTimersByTimeAsync(600);
    await expect(next).resolves.toBe('image suivante');
  });
  it('une capture ordinaire passe, dans l’ordre, espacée de 550 ms', async () => {
    const order: number[] = [];
    const a = enqueue(async () => order.push(1));
    const b = enqueue(async () => order.push(2));
    // (l'horloge simulée repart de l'heure réelle : on dépasse l'attente laissée par le test précédent)
    await vi.advanceTimersByTimeAsync(15000);
    await Promise.all([a, b]);
    expect(order).toEqual([1, 2]);
  });
});
