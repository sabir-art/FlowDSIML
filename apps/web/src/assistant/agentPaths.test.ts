/**
 * Garde 6 de l'assistant agent (docs/tech/assistant-agent.md §4.3) : chaque libellé cité par le registre des chemins
 * d'interface existe dans fr.json. Les étapes en texte citent ainsi les vrais libellés, jamais inventés.
 * D5 (12/12) : l'outil est en français ; le français est la référence, l'anglais est facultatif (vérifié s'il existe).
 */
import { describe, expect, it } from 'vitest';
import { agent } from '@flowdsiml/core';
import fr from '../locales/fr.json';
import en from '../locales/en.json';

const get = (o: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined),
      o,
    );

describe('chemins d’interface de l’assistant agent', () => {
  it('chaque libellé existe en FR, non vide ; en EN, s’il existe, non vide', () => {
    const missing: string[] = [];
    for (const [id, steps] of Object.entries(agent.UI_PATHS))
      for (const s of steps) {
        const v = get(fr, s.label);
        if (typeof v !== 'string' || !v.trim()) missing.push(`${id} → ${s.label} (fr)`);
        const e = get(en, s.label);
        if (e !== undefined && (typeof e !== 'string' || !e.trim()))
          missing.push(`${id} → ${s.label} (en vide)`);
      }
    expect(missing).toEqual([]);
  });
});
