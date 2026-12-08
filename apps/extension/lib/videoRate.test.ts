import { describe, expect, it } from 'vitest';
import { AUDIO_BPS, MAX_BYTES } from './video';
import {
  BASE_BPS,
  BASE_HD_BPS,
  FLOOR_BPS,
  RATE_BUDGET_BYTES,
  RATE_CHECK_MS,
  baseBps,
  knownDurationBps,
  nextTier,
  ratePlan,
  rateTiers,
  type RatePlan,
} from './videoRate';

/** Enregistrement simulé, l'encodeur produisant `fill` fois le débit visé ; rend la taille et les paliers. */
function simulate(plan: RatePlan, durationMs: number, fill = 1) {
  let used = 0;
  let cur = plan.tiers[0]!;
  const seen: number[] = [cur];
  for (let t = 0; t < durationMs; t += RATE_CHECK_MS) {
    const next = nextTier(plan, cur, used, t);
    if (next !== cur) seen.push(next);
    cur = next;
    const s = Math.min(RATE_CHECK_MS, durationMs - t) / 1000;
    used += ((cur * fill + plan.audioBps) * s) / 8;
  }
  return { used, seen };
}

describe('débit vidéo adaptatif (VIDEO-ZOOM-01 §4, option B)', () => {
  it('budget : 95 % de 50 Mio', () => {
    expect(RATE_BUDGET_BYTES).toBe(Math.floor(MAX_BYTES * 0.95));
  });
  it('base : 1,5 Mb/s à partir de 1 000 px de haut, sinon 1 Mb/s', () => {
    expect(baseBps(1080)).toBe(BASE_HD_BPS);
    expect(baseBps(1000)).toBe(BASE_HD_BPS);
    expect(baseBps(999)).toBe(BASE_BPS);
    expect(baseBps(null)).toBe(BASE_BPS);
  });
  it('paliers de −20 %, de la base au plancher', () => {
    expect(rateTiers(BASE_HD_BPS)).toEqual([
      1_500_000, 1_200_000, 960_000, 768_000, 614_000, 491_000, 392_000, 313_000, 300_000,
    ]);
    expect(rateTiers(BASE_BPS).at(-1)).toBe(FLOOR_BPS);
  });
  it('durée connue : la base tant qu’elle tient, puis budget / durée − son', () => {
    expect(knownDurationBps(60_000, 1080)).toBe(BASE_HD_BPS);
    expect(knownDurationBps(240_000, 1080)).toBe(BASE_HD_BPS);
    const tenMin = knownDurationBps(600_000, 1080);
    expect(tenMin).toBeGreaterThan(590_000);
    expect(tenMin).toBeLessThan(610_000);
    expect(((tenMin + AUDIO_BPS) * 600) / 8).toBeLessThanOrEqual(RATE_BUDGET_BYTES);
    expect(knownDurationBps(360_000, 720)).toBe(BASE_BPS);
    expect(knownDurationBps(0, 720)).toBe(BASE_BPS);
  });
  it('enregistrement en direct, pire cas : 10 min tiennent dans le budget, en 1080 p comme en 720 p', () => {
    for (const h of [1080, 720]) {
      const r = simulate(ratePlan(h), 600_000);
      expect(r.used).toBeLessThanOrEqual(RATE_BUDGET_BYTES);
      expect(r.seen[0]).toBe(baseBps(h));
      // Jamais de remontée
      expect([...r.seen].sort((a, b) => b - a)).toEqual(r.seen);
    }
  });
  it('une vidéo courte garde la base ; une capture peu chargée aussi, sur 10 min', () => {
    expect(simulate(ratePlan(1080), 90_000).seen).toEqual([BASE_HD_BPS]);
    // L'encodeur produit le tiers du débit visé (page immobile) : aucune baisse
    expect(simulate(ratePlan(1080), 600_000, 1 / 3).seen).toEqual([BASE_HD_BPS]);
  });
  it('encodeur au-dessus du débit visé (+10 %) : les octets réels comptent, la vidéo tient encore', () => {
    expect(simulate(ratePlan(1080), 600_000, 1.1).used).toBeLessThanOrEqual(RATE_BUDGET_BYTES * 1.05);
  });
  it('échelle des e2e : temps et budget divisés d’autant', () => {
    const p = ratePlan(1080, 20);
    expect(p.maxMs).toBe(30_000);
    expect(p.budgetBytes).toBe(Math.floor(RATE_BUDGET_BYTES / 20));
    expect(ratePlan(1080, 0.5).maxMs).toBe(600_000);
  });
});
