import { describe, expect, it } from 'vitest';
import { ANNOUNCED, parseEvent, sseFrame, sseReader, type AgentEvent } from './events';

describe('AGENT-01 §5.1 bis : événements de l’agent', () => {
  it('valide chaque type et ignore un type inconnu ou des données invalides', () => {
    expect(parseEvent('start', { runId: 'r1', mode: 'ask', level: 'balanced' })).toEqual({
      type: 'start',
      runId: 'r1',
      mode: 'ask',
      level: 'balanced',
    });
    expect(parseEvent('start', { runId: 'r1', mode: 'all', level: 'balanced' })).toBeNull();
    expect(parseEvent('delta', { text: 'Bonjour' })).toEqual({ type: 'delta', text: 'Bonjour' });
    expect(parseEvent('card_state', { cardId: 'c1', state: 'saved' })).not.toBeNull();
    expect(parseEvent('card_state', { cardId: 'c1', state: 'perdu' })).toBeNull();
    expect(parseEvent('question', { text: 'Laquelle ?', choices: ['A', 'B'] })).not.toBeNull();
    expect(parseEvent('error', { code: 'RUN_LIMIT', retryable: false })).not.toBeNull();
    expect(parseEvent('error', { code: 'RUN_LIMIT' })).toBeNull();
    expect(parseEvent('inconnu', {})).toBeNull();
    expect(parseEvent('delta', 'texte')).toBeNull();
    expect(
      parseEvent('done', {
        stopReason: 'end_turn',
        usage: { input: 10, output: 3 },
        content: [{ type: 'text', text: 'ok' }],
      }),
    ).not.toBeNull();
    expect(
      parseEvent('done', { stopReason: 'pause_turn', usage: { input: 0, output: 0 }, content: [] }),
    ).toBeNull();
  });

  it('annonce seulement début, fin, arrêt, erreur, confirmation et question (§5.4)', () => {
    expect([...ANNOUNCED].sort()).toEqual(['confirm', 'done', 'error', 'question', 'start', 'stopped']);
  });

  it('trames SSE : aller et retour, morceaux coupés n’importe où', () => {
    const events: AgentEvent[] = [
      { type: 'start', runId: 'r1', mode: 'read', level: 'fast' },
      { type: 'delta', text: 'Ouvrez **Partager**.\n\n' },
      { type: 'card', cardId: 'c1', tool: 'get_step', where: 'Étape 2' },
      { type: 'done', stopReason: 'end_turn', usage: { input: 5, output: 2 }, content: [] },
    ];
    const raw = events.map((e, i) => sseFrame(i + 1, e)).join('');
    const read = sseReader();
    const got: AgentEvent[] = [];
    for (let i = 0; i < raw.length; i += 7) got.push(...read(raw.slice(i, i + 7)));
    expect(got).toEqual(events);
    // Trame illisible : ignorée, la suite est lue
    const r2 = sseReader();
    expect(r2('event: delta\ndata: {pas du json\n\n' + sseFrame(9, { type: 'delta', text: 'x' }))).toEqual([
      { type: 'delta', text: 'x' },
    ]);
  });
});
