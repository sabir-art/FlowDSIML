import { describe, expect, it } from 'vitest';
import { accessPagePath, accessPlan, asPermState, deviceError, missing } from './mediaAccess';

describe('accessPlan', () => {
  it('rien de demandé ou tout accordé : la capture démarre', () => {
    expect(accessPlan({ mic: false, webcam: false }, { mic: 'prompt', camera: 'denied' })).toEqual({
      action: 'start',
    });
    expect(accessPlan({ mic: true, webcam: true }, { mic: 'granted', camera: 'granted' })).toEqual({
      action: 'start',
    });
  });
  it('autorisation non encore donnée : la page la demande (seulement ce qui manque)', () => {
    expect(accessPlan({ mic: true, webcam: false }, { mic: 'prompt', camera: 'prompt' })).toEqual({
      action: 'ask',
      mic: true,
      camera: false,
    });
    expect(accessPlan({ mic: true, webcam: true }, { mic: 'granted', camera: 'prompt' })).toEqual({
      action: 'ask',
      mic: false,
      camera: true,
    });
  });
  it('refusé : bloqué, même si l’autre reste à demander', () => {
    expect(accessPlan({ mic: true, webcam: true }, { mic: 'denied', camera: 'prompt' })).toEqual({
      action: 'blocked',
      mic: true,
      camera: false,
    });
  });
  it('état inconnu : à demander ; adresse de la page', () => {
    expect(asPermState(undefined)).toBe('prompt');
    expect(asPermState('denied')).toBe('denied');
    expect(accessPagePath({ mic: true, camera: false })).toBe('/permissions.html?mic=1&camera=0');
  });
});

describe('page d’autorisation', () => {
  it('demande ce qui n’est pas accordé, refusé compris ; ouverte depuis la barre', () => {
    expect(missing({ mic: true, webcam: true }, { mic: 'granted', camera: 'denied' })).toEqual({
      mic: false,
      camera: true,
    });
    expect(accessPagePath({ mic: true, camera: true }, true)).toBe(
      '/permissions.html?mic=1&camera=1&later=1',
    );
  });
  it('raison d’un échec : refusé, aucun périphérique, occupé', () => {
    expect(deviceError('NotAllowedError')).toBe('denied');
    expect(deviceError('NotFoundError')).toBe('notfound');
    expect(deviceError('NotReadableError')).toBe('busy');
  });
});
