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

  it('valide les données de chaque type, champ par champ', () => {
    // Recherche dans l'aide, cartes, saisie d'un outil, progression
    expect(parseEvent('search_start', {})).not.toBeNull();
    expect(parseEvent('search_end', { articles: ['a', 'b'] })).not.toBeNull();
    expect(parseEvent('search_end', { articles: ['1', '2', '3', '4', '5', '6'] })).toBeNull();
    expect(parseEvent('card', { cardId: 'c1', tool: 'get_step' })).not.toBeNull();
    expect(parseEvent('card', { cardId: 'c1', tool: 'get_step', where: 'x'.repeat(201) })).toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c1', input: {}, refused: 'OUT_OF_PLAN' })).not.toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c1', input: {}, refused: 'AUTRE' })).toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c1', input: [] })).toBeNull();
    // AGENT-01 §1 bis : adresses d'origine inconnue, 10 au plus, 2 000 caractères chacune
    const u = 'https://exemple.example/offre';
    expect(
      parseEvent('tool_input', { cardId: 'c1', input: {}, confirm: 'jeton', unknownLinks: [u] }),
    ).not.toBeNull();
    expect(
      parseEvent('tool_input', { cardId: 'c1', input: {}, unknownLinks: [u + 'x'.repeat(2000)] }),
    ).toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c1', input: {}, unknownLinks: Array(11).fill(u) })).toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c1', input: {}, unknownLinks: [3] })).toBeNull();
    expect(parseEvent('progress', { done: 2, total: 5, label: 'Étapes' })).not.toBeNull();
    expect(parseEvent('progress', { done: -1, total: 5, label: 'Étapes' })).toBeNull();
    expect(parseEvent('progress', { done: 1.5, total: 5, label: 'Étapes' })).toBeNull();
    // Confirmation : nombres entiers positifs, facultatifs
    expect(parseEvent('confirm', { cardId: 'c1', summary: 'Supprimer 3 étapes', count: 3 })).not.toBeNull();
    expect(parseEvent('confirm', { cardId: 'c1', summary: 'Supprimer', credits: '2' })).toBeNull();
    // Question : 6 choix au plus
    expect(parseEvent('question', { text: 'Laquelle ?' })).not.toBeNull();
    expect(
      parseEvent('question', { text: 'Laquelle ?', choices: ['1', '2', '3', '4', '5', '6', '7'] }),
    ).toBeNull();
    // AGENT-01 (b) : question sur des éléments d'une capture (l'app construit le texte et les choix)
    expect(parseEvent('question', { text: '', step: 2, targets: ['t1', 't4'] })).not.toBeNull();
    expect(parseEvent('question', { text: '', step: 0, targets: ['t1'] })).toBeNull();
    expect(
      parseEvent('question', { text: '', targets: Array.from({ length: 11 }, (_, i) => `t${i}`) }),
    ).toBeNull();
    expect(parseEvent('question', { text: '', targets: ['x'.repeat(65)] })).toBeNull();
    // Arrêt et erreur
    expect(parseEvent('stopped', { after: 2, total: 5 })).not.toBeNull();
    expect(parseEvent('stopped', { after: 2 })).toBeNull();
    expect(parseEvent('error', { code: 7, retryable: true })).toBeNull();
  });

  it('fin de tour : tours précédents, résumé et usage vérifiés', () => {
    const base = { stopReason: 'tool_use', usage: { input: 1, output: 1 }, content: [] };
    const prior = [
      { role: 'user', content: [{ type: 'text', text: 'Q' }] },
      { role: 'assistant', content: [{ type: 'tool_use' }] },
    ];
    expect(parseEvent('done', { ...base, prior, run: 'r1', summary: 'Fait' })).not.toBeNull();
    expect(parseEvent('done', { ...base, prior: [{ role: 'system', content: [] }] })).toBeNull();
    expect(
      parseEvent('done', { ...base, prior: [{ role: 'user', content: [{ text: 'sans type' }] }] }),
    ).toBeNull();
    expect(parseEvent('done', { ...base, usage: { input: 1 } })).toBeNull();
    expect(parseEvent('done', { ...base, content: [{ type: 3 }] })).toBeNull();
    expect(parseEvent('done', { ...base, summary: 'x'.repeat(501) })).toBeNull();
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

describe('AGENT-01 §1 ter : compteur d’adresses retirées', () => {
  it('delta, question et entrée d’outil : absent ou entier de 1 à 1 000', () => {
    expect(parseEvent('delta', { text: 'a', removed: 2 })).toEqual({ type: 'delta', text: 'a', removed: 2 });
    expect(parseEvent('delta', { text: 'a', removed: 0 })).toBeNull();
    expect(parseEvent('delta', { text: 'a', removed: 1.5 })).toBeNull();
    expect(parseEvent('question', { text: 'q', removed: 'x' })).toBeNull();
    expect(parseEvent('question', { text: 'q', removed: 1 })).not.toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c', input: {}, removed: 1001 })).toBeNull();
    expect(parseEvent('tool_input', { cardId: 'c', input: {}, removed: 3 })).not.toBeNull();
  });
});
