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
  it('deux captures de suite partent sans attendre ; la troisième attend que la première ait plus de 1,1 s', async () => {
    // (l'horloge simulée repart de l'heure réelle : on dépasse l'attente laissée par le test précédent)
    await vi.advanceTimersByTimeAsync(15000);
    const t0 = Date.now();
    const at: number[] = [];
    const take = () => enqueue(async () => at.push(Date.now() - t0));
    const all = [take(), take(), take()];
    await vi.advanceTimersByTimeAsync(50);
    // Un clic suivi aussitôt d'un clic sur un lien : la seconde image est prise avant le changement de page
    expect(at).toEqual([0, 0]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(at.length).toBe(2);
    await vi.advanceTimersByTimeAsync(100);
    await Promise.all(all);
    expect(at.length).toBe(3);
    // Jamais plus de 2 prises d'image dans la même seconde (limite de Chrome)
    expect(at[2]! - at[0]!).toBeGreaterThanOrEqual(1100);
  });
});
