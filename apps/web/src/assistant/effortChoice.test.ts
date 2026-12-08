import { describe, expect, it } from 'vitest';
import type { EffortLevel } from '../lib/ai';
import { DEFAULT_CHOICE, fitChoice, levelState, readChoice } from './effortChoice';

const MODELS: Array<{ id: string; levels?: EffortLevel[] }> = [
  { id: 'claude-sonnet-5-5' },
  { id: 'claude-opus-5-5', levels: ['fast', 'balanced', 'deep'] },
  { id: 'claude-haiku-5-5', levels: ['fast'] },
];
const FREE = { cap: 'deep', by: null } as const;

describe('AGENT-01 §4.3 : état d’un niveau', () => {
  it('au-dessus du plafond : motif du plafond (plan ou espace)', () => {
    expect(levelState('deep', { cap: 'balanced', by: 'plan' }, 'auto', MODELS)).toBe('plan');
    expect(levelState('deep', { cap: 'balanced', by: 'workspace' }, 'auto', MODELS)).toBe('workspace');
    expect(levelState('balanced', { cap: 'balanced', by: 'plan' }, 'auto', MODELS)).toBe('ok');
  });
  it('niveau que le modèle choisi ne prend pas : « Non disponible avec ce modèle »', () => {
    expect(levelState('balanced', FREE, 'claude-haiku-5-5', MODELS)).toBe('model');
    expect(levelState('fast', FREE, 'claude-haiku-5-5', MODELS)).toBe('ok');
    // Sans liste de niveaux : tous ; Auto : tous
    expect(levelState('deep', FREE, 'claude-sonnet-5-5', MODELS)).toBe('ok');
    expect(levelState('deep', FREE, 'auto', MODELS)).toBe('ok');
  });
  it('le plafond passe avant le modèle', () => {
    expect(levelState('deep', { cap: 'fast', by: 'workspace' }, 'claude-haiku-5-5', MODELS)).toBe(
      'workspace',
    );
  });
});

describe('AGENT-01 §4.3 : choix ramené à ce qui est permis', () => {
  it('garde un choix permis', () => {
    expect(fitChoice({ model: 'claude-opus-5-5', effort: 'deep' }, FREE, MODELS)).toEqual({
      model: 'claude-opus-5-5',
      effort: 'deep',
    });
  });
  it('Haiku : Rapide ; plafond baissé : le plafond', () => {
    expect(fitChoice({ model: 'claude-haiku-5-5', effort: 'balanced' }, FREE, MODELS).effort).toBe('fast');
    expect(fitChoice({ model: 'auto', effort: 'deep' }, { cap: 'balanced', by: 'plan' }, MODELS).effort).toBe(
      'balanced',
    );
  });
  it('un modèle retiré du menu revient à Auto', () => {
    expect(fitChoice({ model: 'claude-ancien-4', effort: 'balanced' }, FREE, MODELS)).toEqual(DEFAULT_CHOICE);
  });
});

describe('AGENT-01 §4.3 : mémoire', () => {
  it('lit un choix gardé, ou rend le défaut (Auto, Équilibré)', () => {
    expect(readChoice('{"model":"claude-opus-5-5","effort":"deep"}')).toEqual({
      model: 'claude-opus-5-5',
      effort: 'deep',
    });
    expect(readChoice(null)).toEqual(DEFAULT_CHOICE);
    expect(readChoice('pas du json')).toEqual(DEFAULT_CHOICE);
    expect(readChoice('{"model":"","effort":"max"}')).toEqual(DEFAULT_CHOICE);
  });
});
