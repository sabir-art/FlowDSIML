import { describe, expect, it } from 'vitest';
import { maskEmail } from './maskEmail';

describe('maskEmail', () => {
  it('première lettre et extension du domaine seulement', () => {
    expect(maskEmail('camille@acme.example')).toBe('c•••@•••.example');
    expect(maskEmail('  a.b@mail.exemple.example ')).toBe('a•••@•••.example');
  });
  it('adresse incomplète : rien de lisible', () => {
    expect(maskEmail('camille')).toBe('•••');
    expect(maskEmail('@acme.example')).toBe('•••');
    expect(maskEmail('c@local')).toBe('c•••@•••');
  });
});
