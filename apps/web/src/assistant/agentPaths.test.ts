/**
 * Garde 6 de l'assistant agent (docs/tech/assistant-agent.md §4.3) : chaque libellé cité par le registre des chemins
 * d'interface existe dans fr.json. Les étapes en texte citent ainsi les vrais libellés, jamais inventés.
 * D22 : l'anglais de l'app est figé hors de l'app (archive/locales) ; seul le français est contrôlé.
 */
import { describe, expect, it } from 'vitest';
import { agent } from '@flowdsiml/core';
import fr from '../locales/fr.json';

const get = (o: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined),
      o,
    );

describe('chemins d’interface de l’assistant agent', () => {
  it('chaque libellé existe en FR, non vide', () => {
    const missing: string[] = [];
    for (const [id, steps] of Object.entries(agent.UI_PATHS))
      for (const s of steps) {
        const v = get(fr, s.label);
        if (typeof v !== 'string' || !v.trim()) missing.push(`${id} → ${s.label} (fr)`);
      }
    expect(missing).toEqual([]);
  });
});
