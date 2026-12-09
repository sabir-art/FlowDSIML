// AGENT-01 : fournisseur réel de la tâche agent, sur un flux SSE simulé (aucun appel réel, aucune vraie clé).
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import type { ProviderEvent, ProviderRequest } from '../agent.ts';
import { agentBody, anthropicAgentProvider } from './anthropicAgent.ts';

const KEY = 'sk-test-fictive';
const req: ProviderRequest = {
  model: 'claude-sonnet-5-5',
  effort: 'medium',
  maxTokens: 8000,
  system: 'Système',
  messages: [{ role: 'user', content: [{ type: 'text', text: 'Raccourcis la bulle 1' }] }],
  tools: [
    {
      name: 'set_hotspot',
      description: 'Bulle',
      input_schema: { type: 'object', properties: { id: { type: 'string' } } },
      eager_input_streaming: true,
    },
  ],
};

const sse = (events: Array<Record<string, unknown>>) =>
  events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const start = (usage = 12) => ({
  type: 'message_start',
  message: {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [],
    stop_reason: null,
    usage: { input_tokens: usage, output_tokens: 0 },
  },
});
const end = (stop: string, out = 7) => [
  { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: out } },
  { type: 'message_stop' },
];
const textBlock = (i: number, parts: string[]) => [
  { type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } },
  ...parts.map((t) => ({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: t } })),
  { type: 'content_block_stop', index: i },
];
const toolBlock = (i: number, json: string[]) => [
  {
    type: 'content_block_start',
    index: i,
    content_block: { type: 'tool_use', id: 'toolu_1', name: 'set_hotspot', input: {} },
  },
  ...json.map((j) => ({
    type: 'content_block_delta',
    index: i,
    delta: { type: 'input_json_delta', partial_json: j },
  })),
  { type: 'content_block_stop', index: i },
];

function fake(
  body: string,
  seen: Array<{ url: string; body: Record<string, unknown>; headers: Headers }> = [],
) {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = new Request(input, init);
    seen.push({ url: r.url, body: JSON.parse(await r.text()), headers: r.headers });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
}
const collect = async (it: AsyncIterable<ProviderEvent>) => {
  const out: ProviderEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
};

Deno.test('flux : texte au fil de l’eau, puis fin du tour avec usage et contenu', async () => {
  const seen: Array<{ url: string; body: Record<string, unknown>; headers: Headers }> = [];
  const body = sse([start(), ...textBlock(0, ['Bon', 'jour']), ...end('end_turn')]);
  const evs = await collect(
    anthropicAgentProvider(KEY, { fetch: fake(body, seen) })(req, new AbortController().signal),
  );
  assertEquals(
    evs.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text),
    ['Bon', 'jour'],
  );
  const stop = evs[evs.length - 1]!;
  assertEquals(stop, {
    type: 'stop',
    stopReason: 'end_turn',
    usage: { input: 12, output: 7 },
    content: [{ type: 'text', text: 'Bonjour' }],
  });
  // Demande : flux, outils en eager_input_streaming, effort, réflexion adaptative, repli serveur (bêta)
  const sent = seen[0]!;
  assert(sent.url.startsWith('https://api.anthropic.com/v1/messages'));
  assertEquals(sent.body.stream, true);
  assertEquals((sent.body.tools as Array<Record<string, unknown>>)[0]!.eager_input_streaming, true);
  assertEquals(sent.body.output_config, { effort: 'medium' });
  assertEquals(sent.body.thinking, { type: 'adaptive' });
  assertEquals(sent.body.fallbacks, 'default');
  assert((sent.headers.get('anthropic-beta') ?? '').includes('server-side-fallback-2026-07-01'));
  // SDK 1.x : la clé part en « Authorization: Bearer »
  assertEquals(sent.headers.get('authorization'), `Bearer ${KEY}`);
});

Deno.test('appel d’outil : début (nom) puis entrée complète, fin « tool_use »', async () => {
  const body = sse([start(), ...toolBlock(0, ['{"id":', '"h1"}']), ...end('tool_use')]);
  const evs = await collect(
    anthropicAgentProvider(KEY, { fetch: fake(body) })(req, new AbortController().signal),
  );
  assertEquals(evs[0], { type: 'tool_start', id: 'toolu_1', name: 'set_hotspot' });
  assertEquals(evs[1], { type: 'tool_input', id: 'toolu_1', input: { id: 'h1' } });
  const stop = evs[2] as Extract<ProviderEvent, { type: 'stop' }>;
  assertEquals(stop.stopReason, 'tool_use');
  assertEquals(stop.content, [{ type: 'tool_use', id: 'toolu_1', name: 'set_hotspot', input: { id: 'h1' } }]);
});

Deno.test('réponse trop longue : l’appel d’outil tronqué n’est jamais rendu', async () => {
  const body = sse([start(), ...textBlock(0, ['Je ']), ...toolBlock(1, ['{"id":"h']), ...end('max_tokens')]);
  const evs = await collect(
    anthropicAgentProvider(KEY, { fetch: fake(body) })(req, new AbortController().signal),
  );
  assert(!evs.some((e) => e.type === 'tool_input'));
  const stop = evs[evs.length - 1] as Extract<ProviderEvent, { type: 'stop' }>;
  assertEquals(stop.stopReason, 'max_tokens');
  assert(!stop.content.some((c) => c.type === 'tool_use'));
});

Deno.test('Haiku : effort faible, sans réflexion ni repli serveur', () => {
  const b = agentBody({ ...req, model: 'claude-haiku-5-5', effort: 'high' }) as Record<string, unknown>;
  assertEquals(b.output_config, { effort: 'low' });
  assertEquals(b.thinking, undefined);
  assertEquals(b.fallbacks, undefined);
  assertEquals(b.betas, undefined);
});

Deno.test('erreur du fournisseur : « PROVIDER », jamais le texte ni la clé', async () => {
  const failing = (async () =>
    new Response(
      JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: `clé ${KEY}` } }),
      {
        status: 529,
        headers: { 'content-type': 'application/json' },
      },
    )) as typeof fetch;
  const err = await assertRejects(() =>
    collect(anthropicAgentProvider(KEY, { fetch: failing })(req, new AbortController().signal)),
  );
  assertEquals((err as Error).message, 'PROVIDER');
});

Deno.test('« Arrêter » : flux coupé, aucun événement après l’arrêt, pas d’erreur', async () => {
  const ctrl = new AbortController();
  const enc = new TextEncoder();
  const slow = (async (_i: RequestInfo | URL, init?: RequestInit) =>
    new Response(
      new ReadableStream({
        async start(c) {
          c.enqueue(enc.encode(sse([start(), ...textBlock(0, ['Un '])])));
          await new Promise((r) => setTimeout(r, 50));
          if (!init?.signal?.aborted) c.enqueue(enc.encode(sse(end('end_turn'))));
          c.close();
        },
      }),
      { status: 200, headers: { 'content-type': 'text/event-stream' } },
    )) as typeof fetch;
  const evs: ProviderEvent[] = [];
  for await (const e of anthropicAgentProvider(KEY, { fetch: slow })(req, ctrl.signal)) {
    evs.push(e);
    if (e.type === 'text') ctrl.abort();
  }
  assertEquals(evs, [{ type: 'text', text: 'Un ' }]);
  // Fin du faux flux (minuteur) avant la fin du test
  await new Promise((r) => setTimeout(r, 80));
});
