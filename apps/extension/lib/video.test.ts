import { describe, expect, it } from 'vitest';
import {
  checkRecording,
  elapsed,
  KEYFRAME_MS,
  keyframeOption,
  MAX_BYTES,
  pickCamMime,
  pickMime,
  pauseTitle,
  proposePauses,
  timer,
  viewportFor,
} from './video';

describe('enregistrement vidéo (F7)', () => {
  it('format WebM préféré, chronomètre, temps hors pauses', () => {
    expect(pickMime((t) => t === 'video/webm;codecs=vp8,opus' || t === 'video/webm')).toBe(
      'video/webm;codecs=vp8,opus',
    );
    expect(timer(65_400)).toBe('01:05');
    expect(elapsed({ startedAt: 0, pausedAt: null, pausedMs: 2000 }, 10_000)).toBe(8000);
    expect(elapsed({ startedAt: 0, pausedAt: 5000, pausedMs: 1000 }, 10_000)).toBe(4000);
  });
  it('pauses proposées : ordre, fusion à moins de 1,5 s, marque manuelle prioritaire', () => {
    const p = proposePauses(
      [
        { t: 5000, label: 'Valider', manual: false },
        { t: 1000, label: 'Nouveau', manual: false },
        { t: 5800, label: '', manual: true },
        { t: 99_000, label: 'hors durée', manual: false },
      ],
      60_000,
    );
    expect(p.map((x) => [x.t, x.manual])).toEqual([
      [1000, false],
      [5800, true],
    ]);
  });
  it('taille et durée : message clair au-delà de 50 Mo', () => {
    expect(checkRecording(MAX_BYTES + 1, 60_000)).toBe('tooBig');
    expect(checkRecording(1000, 0)).toBe('empty');
    expect(checkRecording(45_000_000, 600_000)).toBe('ok');
  });
  it('formats mobiles et orientation', () => {
    expect(viewportFor('phone', false)).toEqual({ w: 390, h: 844 });
    expect(viewportFor('tablet', true)).toEqual({ w: 1180, h: 820 });
    expect(viewportFor('custom', false, { w: 50, h: 5000 })).toEqual({ w: 200, h: 2000 });
  });
});

describe('webcam à part (VIDEO-ZOOM-01 §1)', () => {
  it('image seule : VP9, sinon VP8, sinon WebM', () => {
    expect(pickCamMime(() => true)).toBe('video/webm;codecs=vp9');
    expect(pickCamMime((t) => t === 'video/webm;codecs=vp8')).toBe('video/webm;codecs=vp8');
    expect(pickCamMime(() => false)).toBe('video/webm');
  });
});

describe('pauseTitle : titre d’un repère envoyé (lot 15, P5)', () => {
  it('garde le nom du clic', () => {
    expect(pauseTitle('Sign in', 2)).toBe('Sign in');
  });
  it('sans nom : « Clic n », jamais vide', () => {
    expect(pauseTitle('', 3)).toBe('Clic 3');
    expect(pauseTitle('   ', 1)).toBe('Clic 1');
  });
});

describe('images clés de l’enregistrement', () => {
  it('une image clé toutes les 2 s par défaut', () => {
    expect(KEYFRAME_MS).toBe(2000);
    expect(keyframeOption()).toEqual({ videoKeyFrameIntervalDuration: 2000 });
  });
  it('écart au choix ; 0 laisse l’encodeur choisir', () => {
    expect(keyframeOption(1000)).toEqual({ videoKeyFrameIntervalDuration: 1000 });
    expect(keyframeOption(0)).toEqual({});
  });
});
