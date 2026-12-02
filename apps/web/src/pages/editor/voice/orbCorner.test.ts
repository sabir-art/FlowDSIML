import { describe, expect, it } from 'vitest';
import { cornerByKey, nearestCorner } from './orbCorner';

describe('L62 : coin de l’orbe', () => {
  it('le dépôt choisit le coin le plus proche (quart du cadre)', () => {
    expect(nearestCorner(10, 10, 800, 500)).toBe('top-left');
    expect(nearestCorner(790, 20, 800, 500)).toBe('top-right');
    expect(nearestCorner(30, 480, 800, 500)).toBe('bottom-left');
    expect(nearestCorner(700, 300, 800, 500)).toBe('bottom-right');
  });
  it('les flèches passent d’un coin à l’autre ; Automatique part du bas à droite', () => {
    expect(cornerByKey('auto', 'ArrowUp')).toBe('top-right');
    expect(cornerByKey('auto', 'ArrowLeft')).toBe('bottom-left');
    expect(cornerByKey('top-left', 'ArrowRight')).toBe('top-right');
    expect(cornerByKey('top-left', 'ArrowDown')).toBe('bottom-left');
    expect(cornerByKey('bottom-left', 'Enter')).toBeNull();
  });
});
