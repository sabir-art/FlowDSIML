import { describe, expect, it, vi } from 'vitest';
import { AUDIO_BPS, MAX_BYTES } from './video';
import {
  BASE_BPS,
  BASE_HD_BPS,
  FLOOR_BPS,
  RATE_BUDGET_BYTES,
  RATE_CHECK_MS,
  baseBps,
  knownDurationBps,
  applyImage,
  rateCheck,
  nextImageStep,
  nextTier,
  projectedBytes,
  ratePlan,
  rateTiers,
  type ImageState,
  type RatePlan,
  type RateState,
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

describe('dernier recours : images par seconde, puis résolution (lot 5)', () => {
  const plan = ratePlan(1080);
  const img = { fps: 30, scale: 1, height: 1080 };
  // 3,3 Mb/s produits au plancher (contenu très animé), à 2 min : 50 Mo dépassés à 10 min
  const hot = 3_300_000;
  const used = (hot / 8) * 120;

  it('rien tant que la projection sur le débit produit tient', () => {
    expect(nextImageStep(plan, img, 10_000_000, 120_000, 300_000)).toBeNull();
  });

  it('images par seconde d’abord, une marche à la fois, sans remonter', () => {
    expect(nextImageStep(plan, img, used, 120_000, hot)).toEqual({ fps: 20 });
    expect(nextImageStep(plan, { ...img, fps: 20 }, used, 120_000, hot)).toEqual({ fps: 15 });
    expect(nextImageStep(plan, { ...img, fps: 10 }, used, 120_000, hot)).toEqual({ fps: 5 });
    // Piste à 12 i/s au départ : la marche suivante est la première en dessous
    expect(nextImageStep(plan, { ...img, fps: 12 }, used, 120_000, hot)).toEqual({ fps: 10 });
  });

  it('résolution en dernier recours, jamais sous 540 px de haut', () => {
    expect(nextImageStep(plan, { ...img, fps: 5 }, used, 120_000, hot)).toEqual({ scale: 0.75 });
    expect(nextImageStep(plan, { ...img, fps: 5, scale: 0.75 }, used, 120_000, hot)).toEqual({ scale: 0.5 });
    expect(nextImageStep(plan, { ...img, fps: 5, scale: 0.5 }, used, 120_000, hot)).toBeNull();
    // 720 p : 0,75 donne 540 px, 0,5 en donnerait 360 : on s'arrête à 0,75
    const p720 = { fps: 5, scale: 0.75, height: 720 };
    expect(nextImageStep(plan, { ...p720, scale: 1 }, used, 120_000, hot)).toEqual({ scale: 0.75 });
    expect(nextImageStep(plan, p720, used, 120_000, hot)).toBeNull();
  });

  it('projection : octets produits plus le débit mesuré jusqu’à 10 min', () => {
    expect(projectedBytes(plan, 1000, 600_000 - 8000, 8000)).toBe(1000 + 8000);
  });

  it('applyImage règle la vraie piste : frameRate.max, puis largeur et hauteur au plus', async () => {
    const applyConstraints = vi.fn<(c: MediaTrackConstraints) => Promise<void>>(() => Promise.resolve());
    await applyImage({ applyConstraints }, { fps: 15, scale: 1, height: 1080 }, { w: 1920, h: 1080 });
    await applyImage({ applyConstraints }, { fps: 5, scale: 0.5, height: 1080 }, { w: 1920, h: 1080 });
    expect(applyConstraints.mock.calls).toEqual([
      [{ frameRate: { max: 15 }, width: { max: 1920 }, height: { max: 1080 } }],
      [{ frameRate: { max: 5 }, width: { max: 960 }, height: { max: 540 } }],
    ]);
  });
});

describe('simulation sur 10 min réelles (lot 5, ajustement du 13/12)', () => {
  /**
   * Enregistre 10 min, un contrôle toutes les 10 s avec `rateCheck` (la décision de l'enregistreur). `encoder` :
   * débit image produit selon le débit visé et l'état d'image. Rend les octets, les marches et l'état final.
   */
  function run(encoder: (bps: number, img: ImageState) => number, height = 1080) {
    const plan = ratePlan(height);
    let s: RateState = { bps: plan.tiers[0]!, img: { fps: 30, scale: 1, height }, mark: { bytes: 0, at: 0 } };
    let used = 0;
    const steps: string[] = [];
    for (let t = RATE_CHECK_MS; t <= plan.maxMs; t += RATE_CHECK_MS) {
      used += ((encoder(s.bps, s.img) + AUDIO_BPS) * RATE_CHECK_MS) / 1000 / 8;
      const d = rateCheck(plan, s, used, t);
      s = d.state;
      if (d.step) steps.push('fps' in d.step ? `${d.step.fps} i/s` : `×${d.step.scale}`);
    }
    return { used, steps, s };
  }
  /** Contenu très animé : K à 30 i/s en 1 080 p, proportionnel aux i/s et à la surface, jamais sous le débit visé. */
  const hot = (k: number) => (bps: number, img: ImageState) =>
    Math.max(Math.min(bps, k), k * (img.fps / 30) * img.scale * img.scale);

  for (const k of [3_300_000, 2_500_000, 2_000_000, 1_500_000])
    it(`K = ${k / 1e6} Mb/s : sous 50 Mo, i/s d’abord, résolution en dernier, 540 px au moins`, () => {
      const r = run(hot(k));
      expect(r.used).toBeLessThanOrEqual(MAX_BYTES);
      expect(r.steps[0]).toBe('20 i/s');
      const firstScale = r.steps.findIndex((x) => x.startsWith('×'));
      if (firstScale >= 0)
        expect(r.steps.slice(0, firstScale)).toEqual(['20 i/s', '15 i/s', '10 i/s', '5 i/s']);
      expect(r.s.img.height * r.s.img.scale).toBeGreaterThanOrEqual(540);
      expect(new Set(r.steps).size).toBe(r.steps.length);
    });

  it('capture ordinaire (encodeur sous le débit visé) : aucune marche d’image, débit de base gardé', () => {
    const r = run(() => 130_000);
    expect(r.steps).toEqual([]);
    expect(r.s.bps).toBe(BASE_HD_BPS);
    expect(r.s.img).toEqual({ fps: 30, scale: 1, height: 1080 });
  });
});
