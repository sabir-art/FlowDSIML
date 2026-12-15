import { describe, expect, it } from 'vitest';
import type { agent } from '@flowdsiml/core';
import { EMPTY_VIEW, answerBlocks, cardDone, reduce, sending, toolResults, type AgentView } from './agentRun';
import type { DemoSnapshot } from './agentTools';

const run = (events: agent.AgentEvent[], v: AgentView = EMPTY_VIEW) => events.reduce(reduce, v);
const demo: DemoSnapshot = {
  title: 'D',
  steps: [
    { id: 's1', position: 0, kind: 'image', title: 'Un', body: null, chapter_id: null, page_title: null },
  ],
  chapters: [],
  hotspots: [],
  settings: {},
};

describe('AGENT-01 A2b : conversation avec l’agent', () => {
  it('texte en flux cumulé, sources de l’aide, annonces au début et à la fin seulement (§5.4)', () => {
    const deltas = Array.from({ length: 20 }, (_, i) => ({ type: 'delta' as const, text: `m${i} ` }));
    const announces: string[] = [];
    let v = sending(EMPTY_VIEW, 'Comment partager ?');
    announces.push(v.announce!.key);
    v = { ...v, items: [] };
    const events: agent.AgentEvent[] = [
      { type: 'start', runId: 'r', mode: 'ask', level: 'balanced' },
      { type: 'search_start' },
      { type: 'search_end', articles: ['Partager une démo'] },
      ...deltas,
      { type: 'done', stopReason: 'end_turn', usage: { input: 1, output: 1 }, content: [] },
    ];
    for (const e of events) {
      const before = v.announce?.n;
      v = reduce(v, e);
      if (v.announce && v.announce.n !== before) announces.push(v.announce.key);
    }
    expect(announces).toEqual(['agent.announce.start', 'agent.announce.done']);
    expect(v.busy).toBe(false);
    expect(v.items).toEqual([
      {
        kind: 'reply',
        text: deltas.map((d) => d.text).join(''),
        articles: ['Partager une démo'],
        searching: false,
        done: true,
      },
    ]);
  });

  it('fin de tour avec outils : la demande continue ; carte, puis son état', () => {
    let v = run([
      { type: 'start', runId: 'r', mode: 'read', level: 'fast' },
      { type: 'card', cardId: 't1', tool: 'get_step' },
      { type: 'done', stopReason: 'tool_use', usage: { input: 1, output: 1 }, content: [] },
    ]);
    expect(v.busy).toBe(true);
    v = cardDone(v, 't1', true);
    expect(v.items.find((i) => i.kind === 'card')).toMatchObject({ state: 'done' });
  });

  it('Arrêter et erreur : annoncés, la réponse en cours est close', () => {
    const v = run([
      { type: 'start', runId: 'r', mode: 'ask', level: 'fast' },
      { type: 'delta', text: 'a' },
      { type: 'stopped', after: 0, total: 0 },
    ]);
    expect(v.announce?.key).toBe('agent.announce.stopped');
    expect(v.items.map((i) => i.kind)).toEqual(['reply', 'stopped']);
    const e = run([{ type: 'error', code: 'RUN_LIMIT', retryable: false }]);
    expect(e.announce?.key).toBe('agent.error.RUN_LIMIT');
  });

  it('résultats d’outils : exécutés dans l’ordre, outil non relayé en erreur, question en attente', () => {
    const r = toolResults(
      [
        { type: 'tool_use', id: 't1', name: 'get_step', input: { step: '1' } },
        { type: 'tool_use', id: 't2', name: 'publish_demo', input: {} },
      ],
      new Set(['t1']),
      demo,
    )!;
    expect(r.results.map((b) => [b.tool_use_id, b.is_error ?? false])).toEqual([
      ['t1', false],
      ['t2', true],
    ]);
    expect(String(r.results[1]!.content)).toContain('UNKNOWN_TOOL');
    expect(
      toolResults([{ type: 'tool_use', id: 'q', name: 'ask_user', input: {} }], new Set(), demo),
    ).toBeNull();
    expect(answerBlocks([{ type: 'tool_use', id: 'q', name: 'ask_user', input: {} }], 'Étape 2')).toEqual([
      { type: 'tool_result', tool_use_id: 'q', content: 'Étape 2' },
    ]);
    // Choix rapide d'un élément (AGENT-01 b) : la réponse dite et l'identifiant de l'élément
    expect(
      answerBlocks(
        [{ type: 'tool_use', id: 'q', name: 'ask_user', input: {} }],
        'Modifier · en haut à droite',
        't3',
      ),
    ).toEqual([
      {
        type: 'tool_result',
        tool_use_id: 'q',
        content: JSON.stringify({ answer: 'Modifier · en haut à droite', target: 't3' }),
      },
    ]);
    // Question sur des éléments : step et cibles gardés sur la ligne du journal
    const q = reduce(EMPTY_VIEW, { type: 'question', text: '', step: 3, targets: ['t1', 't2'] });
    expect(q.items[0]).toMatchObject({ kind: 'question', step: 3, targets: ['t1', 't2'] });
  });
});

describe('AGENT-01 §1 ter : adresses retirées par le serveur', () => {
  it('réponse : compteurs des morceaux additionnés ; question et carte de lecture gardent le leur', () => {
    const v = run([
      { type: 'start', runId: 'r', mode: 'apply', level: 'balanced' },
      { type: 'delta', text: 'Voir [adresse retirée] ', removed: 1 },
      { type: 'delta', text: 'puis ' },
      { type: 'delta', text: '[adresse retirée].', removed: 1 },
      { type: 'card', cardId: 'f1', tool: 'flag_content_instruction' },
      { type: 'tool_input', cardId: 'f1', input: { source: 'x [adresse retirée]' }, removed: 1 },
      { type: 'question', text: 'Le lien [adresse retirée] ?', choices: ['Non'], removed: 1 },
    ]);
    const reply = v.items.find((it) => it.kind === 'reply');
    const card = v.items.find((it) => it.kind === 'card');
    const q = v.items.find((it) => it.kind === 'question');
    expect(reply?.kind === 'reply' && reply.removed).toBe(2);
    expect(card?.kind === 'card' && card.removed).toBe(1);
    expect(q?.kind === 'question' && q.removed).toBe(1);
  });
  it('sans adresse retirée : aucun compteur', () => {
    const v = run([{ type: 'delta', text: 'Bonjour.' }]);
    expect(v.items[0]).not.toHaveProperty('removed');
  });
});
