/**
 * Garde 6 de l'assistant agent (docs/tech/assistant-agent.md §4.3) : chaque libellé cité par le registre des chemins
 * d'interface existe dans fr.json et en.json. Les étapes en texte citent ainsi les vrais libellés, jamais inventés.
 */
import { describe, expect, it } from 'vitest';
import { agent } from '@flowdsiml/core';
import fr from '../../locales/fr.json';
import en from '../../locales/en.json';

const get = (o: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined),
      o,
    );

describe('chemins d’interface de l’assistant agent', () => {
  it('chaque libellé existe en FR et en EN, non vide', () => {
    const missing: string[] = [];
    for (const [id, steps] of Object.entries(agent.UI_PATHS))
      for (const s of steps)
        for (const [lang, dict] of [
          ['fr', fr],
          ['en', en],
        ] as const) {
          const v = get(dict, s.label);
          if (typeof v !== 'string' || !v.trim()) missing.push(`${id} → ${s.label} (${lang})`);
        }
    expect(missing).toEqual([]);
  });
});
