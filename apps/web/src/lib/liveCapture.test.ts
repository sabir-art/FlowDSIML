import { describe, expect, it } from 'vitest';
import { liveBannerKind, liveImageOk, parseLive, type Live } from './liveCapture';

const id = (n: number) => `0b5c1f0e-0000-4000-8000-${String(n).padStart(12, '0')}`;
const IMG = 'data:image/webp;base64,UklGRg==';
const raw = (p: Record<string, unknown> = {}) => ({
  ok: true,
  state: 'recording',
  mode: 'clicks',
  demoId: id(1),
  newDemo: true,
  workspaceId: id(2),
  afterStepId: null,
  steps: [
    { id: id(10), title: 'Ouvrir le CRM', thumb: IMG },
    { id: id(11), title: '' },
  ],
  done: 0,
  ...p,
});

describe('parseLive', () => {
  it('réponse conforme : étapes dans l’ordre, vignettes à part', () => {
    const r = parseLive(raw());
    if (typeof r === 'string') throw new Error(r);
    expect(r.live.steps.map((s) => s.id)).toEqual([id(10), id(11)]);
    expect(r.thumbs).toEqual({ [id(10)]: IMG });
    expect(r.live.steps[0]).not.toHaveProperty('thumb');
  });
  it('aucune capture, extension ancienne ou muette', () => {
    expect(parseLive({ ok: true, state: 'none' })).toBe('none');
    expect(parseLive({ ok: false, error: 'signed-out' })).toBe('none');
    expect(parseLive({ ok: false, error: 'account' })).toBe('none');
    expect(parseLive({ ok: false, error: 'schema' })).toBe('old');
    expect(parseLive(null)).toBe('absent');
  });
  it('réponse mal formée : rien n’est montré', () => {
    for (const p of [
      { state: 'autre' },
      { mode: 'x' },
      { demoId: '../x' },
      { workspaceId: 3 },
      { steps: 'x' },
    ])
      expect(parseLive(raw(p))).toBe('none');
  });
  it('étape en double ou sans identifiant ignorée ; « done » borné', () => {
    const r = parseLive(
      raw({ state: 'sending', done: 99, steps: [{ id: id(10) }, { id: id(10) }, { id: 'x' }, null] }),
    );
    if (typeof r === 'string') throw new Error(r);
    expect(r.live.steps).toEqual([{ id: id(10), title: '' }]);
    expect(r.live.done).toBe(1);
  });
  it('image : seulement une adresse data: d’image, 1 Mo au plus', () => {
    expect(liveImageOk(IMG)).toBe(true);
    for (const v of [
      'https://exemple.example/a.png',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:text/html;base64,PGI+',
      'data:image/png;base64,"onerror=',
      `data:image/png;base64,${'A'.repeat(1_500_000)}`,
      12,
    ])
      expect(liveImageOk(v)).toBe(false);
  });
});

describe('liveBannerKind', () => {
  const live = (state: Live['state'], n: number) =>
    ({ state, steps: Array.from({ length: n }, (_, i) => ({ id: id(i), title: '' })) }) as Live;
  it('la limite compte les étapes de la démo et les provisoires', () => {
    expect(liveBannerKind(live('recording', 5), 21, 30)).toBe('recording');
    expect(liveBannerKind(live('recording', 6), 21, 30)).toBe('limitNear');
    expect(liveBannerKind(live('paused', 9), 21, 30)).toBe('limitFull');
    expect(liveBannerKind(live('recording', 500), 0, null)).toBe('recording');
  });
  it('vérification, envoi, arrêt : l’état passe avant la limite ; envoyée : pas de bandeau', () => {
    expect(liveBannerKind(live('review', 30), 0, 30)).toBe('review');
    expect(liveBannerKind(live('sending', 30), 0, 30)).toBe('sending');
    expect(liveBannerKind(live('stopped', 30), 0, 30)).toBe('stopped');
    expect(liveBannerKind(live('sent', 3), 0, 30)).toBe(null);
  });
});
