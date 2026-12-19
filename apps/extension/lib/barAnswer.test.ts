import { describe, expect, it } from 'vitest';
import { BAR_ANSWER_MS, waitForAnswer } from './barAnswer';

/** Horloge factice : `sleep` avance le temps sans attendre. */
function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms), at: () => t };
}

describe('waitForAnswer : la barre répond, ou le démarrage est annulé', () => {
  it('vrai tout de suite quand la barre répond', async () => {
    const c = clock();
    expect(await waitForAnswer(async () => true, c)).toBe(true);
    expect(c.at()).toBe(0);
  });

  it('vrai quand la barre répond après quelques essais, même si les premiers échouent', async () => {
    const c = clock();
    let n = 0;
    const ask = async () => {
      n++;
      if (n < 3) throw new Error('Receiving end does not exist');
      return n >= 5;
    };
    expect(await waitForAnswer(ask, { ...c, every: 250 })).toBe(true);
    expect(n).toBe(5);
    expect(c.at()).toBe(1000);
  });

  it('faux quand la barre ne répond jamais, et pas avant le délai', async () => {
    const c = clock();
    let n = 0;
    const silent = async () => void n++;
    expect(await waitForAnswer(silent, { ...c, ms: 5000, every: 250 })).toBe(false);
    expect(c.at()).toBe(5000);
    expect(n).toBe(21);
  });

  it('une réponse qui n’est pas « vrai » ne compte pas', async () => {
    const c = clock();
    expect(await waitForAnswer(async () => 'oui', { ...c, ms: 500, every: 250 })).toBe(false);
    expect(await waitForAnswer(async () => null, { ...c, ms: 500, every: 250 })).toBe(false);
  });

  it('le délai par défaut est borné à 5 s', () => {
    expect(BAR_ANSWER_MS).toBe(5000);
  });
});
