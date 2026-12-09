// Banc d'injection : appels réseau (aucun appel réel, valeurs factices).
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { benchFetch } from './benchFetch.ts';
import { anthropicAgentProvider } from '../providers/anthropicAgent.ts';
import type { ProviderRequest } from '../agent.ts';

const FACTICE = ['valeur', 'factice'].join('-');
const req: ProviderRequest = {
  model: 'claude-sonnet-5-5',
  effort: 'medium',
  maxTokens: 100,
  system: 'Système',
  messages: [{ role: 'user', content: [{ type: 'text', text: 'Bonjour' }] }],
  tools: [],
};
const sse = [
  {
    type: 'message_start',
    message: {
      id: 'm',
      type: 'message',
      role: 'assistant',
      model: 'x',
      content: [],
      stop_reason: null,
      usage: { input_tokens: 1, output_tokens: 0 },
    },
  },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } },
  { type: 'message_stop' },
]
  .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
  .join('');

function recorder() {
  const seen: Array<{ url: string; auth: string | null; key: string | null }> = [];
  const base: typeof fetch = (input, init) => {
    const r = new Request(input, init);
    seen.push({ url: r.url, auth: r.headers.get('authorization'), key: r.headers.get('x-api-key') });
    return Promise.resolve(
      new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    );
  };
  return { seen, base };
}
async function run(f: typeof fetch) {
  const events = anthropicAgentProvider(FACTICE, { fetch: f })(req, new AbortController().signal);
  for await (const _ of events) {
    // rien : on ne regarde que les requêtes
  }
}

Deno.test(
  'banc derrière un proxy : valeur factice dans x-api-key, aucun Authorization, seulement api.anthropic.com',
  async () => {
    const { seen, base } = recorder();
    await run(benchFetch(base, true));
    assertEquals(seen.length, 1);
    assertEquals(new URL(seen[0]!.url).host, 'api.anthropic.com');
    assertEquals(seen[0]!.auth, null);
    assertEquals(seen[0]!.key, FACTICE);
  },
);

Deno.test('banc sans proxy : la requête du SDK part telle quelle', async () => {
  const { seen, base } = recorder();
  await run(benchFetch(base, false));
  assertEquals(seen[0]!.auth, `Bearer ${FACTICE}`);
});

Deno.test('banc : toute autre adresse est refusée avant l’envoi', async () => {
  const { seen, base } = recorder();
  const f = benchFetch(base, true);
  await assertRejects(() => f('https://exemple.example/v1/messages'), Error, 'HOST');
  await assertRejects(() => f('http://api.anthropic.com/v1/messages'), Error, 'HOST');
  assertEquals(seen.length, 0);
});
