import { describe, expect, it } from 'vitest';
import { publicationDay, tooNewToCompare } from './firstPub';

const now = Date.parse('2026-12-26T12:00:00Z');
const ago = (d: number) => new Date(now - d * 86400_000).toISOString();

describe('CR-03 : comparer seulement si la démo était en ligne toute la période précédente', () => {
  it('publiée pendant l’une des deux périodes : pas de comparaison', () => {
    expect(tooNewToCompare(ago(3), 30, now)).toBe(true);
    expect(tooNewToCompare(ago(59), 30, now)).toBe(true);
  });
  it('publiée avant : comparaison', () => {
    expect(tooNewToCompare(ago(60), 30, now)).toBe(false);
    expect(tooNewToCompare(ago(59), 7, now)).toBe(false);
  });
  it('jamais publiée ou inconnue : comparaison comme avant, pas de ligne', () => {
    expect(tooNewToCompare(null, 30, now)).toBe(false);
    expect(publicationDay(null)).toBeUndefined();
  });
  it('jour en UTC, comme les séries', () => {
    expect(publicationDay('2026-12-23T23:30:00Z')).toBe('2026-12-23');
  });
});
