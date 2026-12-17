// Assistant agent, lot A2 : route de la tâche `agent` (demande du chef, 08/12). Sans AGENT_RUN_SECRET, la tâche refuse
// proprement (503, aucune réservation, aucun jeton) ; avec un secret fictif et le faux fournisseur, elle répond en SSE.
// Client Supabase factice, aucune variable réelle, aucun appel réseau.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { agentRoute, type AgentRouteCtx } from './agentRoute.ts';
import { DEFAULT_RULES } from '../_shared/ai/assistant.ts';

const WS = '00000000-0000-4000-8000-0000000000a1';
const DEMO = '00000000-0000-4000-8000-0000000000d1';

function admin(role: string, calls: string[]) {
  const q = {
    select: () => q,
    eq: () => q,
    is: () => q,
    maybeSingle: async () => ({ data: { role }, error: null }),
    // Liste (étapes, bulles de la démo, AGENT-01 §1 bis) : aucune ligne
    then: (ok: (v: { data: unknown[]; error: null }) => unknown) => ok({ data: [], error: null }),
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from: () => q,
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push(name);
      if (name === 'ai_reserve_run') return { data: { runId: 'run-1', mode: args.p_mode }, error: null };
      if (name === 'agent_zone_levels') return { data: {}, error: null };
      return { data: null, error: null };
    },
  } as unknown as SupabaseClient;
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ctx = (role: string, calls: string[], env: Record<string, string>): AgentRouteCtx => ({
  admin: admin(role, calls),
  json,
  menu: async () => ({
    menu: [{ id: 'claude-sonnet-5-5' }],
    all: [{ id: 'claude-sonnet-5-5' }],
    rules: DEFAULT_RULES,
    effort: { cap: 'deep', by: null },
  }),
  env: (k) => env[k],
});
const req = () =>
  new Request('http://local/functions/v1/ai', {
    method: 'POST',
    headers: { authorization: 'Bearer jeton-fictif' },
  });
const body = {
  task: 'agent',
  ws: WS,
  demo: DEMO,
  lang: 'fr',
  effort: 'balanced',
  mode: 'apply',
  messages: [{ role: 'user', content: [{ type: 'text', text: 'Bonjour' }] }],
};

Deno.test(
  'agent : sans AGENT_RUN_SECRET (ou trop court), refus propre, aucune réservation ni jeton',
  async () => {
    for (const env of <Record<string, string>[]>[
      { AGENT_FAKE_PROVIDER: '1' },
      { AGENT_FAKE_PROVIDER: '1', AGENT_RUN_SECRET: 'court' },
    ]) {
      const calls: string[] = [];
      const errors: unknown[] = [];
      const orig = console.error;
      console.error = (...a: unknown[]) => void errors.push(a.join(' '));
      try {
        // Fournisseur espion : il ne doit jamais être appelé
        let called = 0;
        const res = await agentRoute(req(), body, {
          ...ctx('editor', calls, env),
          provider: async function* () {
            called++;
            yield* [];
          },
        });
        assertEquals(called, 0);
        assertEquals(res.status, 503);
        assertEquals(await res.json(), { error: 'UNAVAILABLE' });
      } finally {
        console.error = orig;
      }
      assertEquals(calls, []);
      assert(String(errors[0]).includes('AGENT_RUN_SECRET'));
    }
  },
);

Deno.test('agent : sans fournisseur (ni réel ni faux), 503 sans réservation', async () => {
  const calls: string[] = [];
  const res = await agentRoute(
    req(),
    body,
    ctx('editor', calls, { AGENT_RUN_SECRET: 'secret-fictif-de-test-0001' }),
  );
  assertEquals(res.status, 503);
  assertEquals(calls, []);
});

Deno.test('agent : fournisseur réel résolu à la demande ; sans clé, 503 et cause au journal', async () => {
  const env = { AGENT_RUN_SECRET: 'secret-fictif-de-test-0001' };
  const errors: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => void errors.push(a.join(' '));
  try {
    const calls: string[] = [];
    const none = await agentRoute(req(), body, {
      ...ctx('editor', calls, env),
      providerFor: () => Promise.resolve(null),
    });
    assertEquals([none.status, await none.json()], [503, { error: 'UNAVAILABLE' }]);
    assertEquals(calls, []);
    assert(errors.some((e) => e.includes('aucune clé Anthropic')));
  } finally {
    console.error = orig;
  }
  // Avec une clé : l'adaptateur rendu est celui qui répond
  let asked = 0;
  const res = await agentRoute(req(), body, {
    ...ctx('editor', [], env),
    providerFor: () => {
      asked++;
      return Promise.resolve(async function* () {
        yield { type: 'text' as const, text: 'Réponse réelle' };
        yield {
          type: 'stop' as const,
          stopReason: 'end_turn' as const,
          usage: { input: 1, output: 1 },
          content: [{ type: 'text', text: 'Réponse réelle' }],
        };
      });
    },
  });
  assertEquals([res.status, asked], [200, 1]);
  assert((await res.text()).includes('Réponse réelle'));
});

Deno.test(
  'agent : secret fictif et faux fournisseur, réponse en SSE ; Lecteur en lecture seule',
  async () => {
    const calls: string[] = [];
    const res = await agentRoute(
      req(),
      body,
      ctx('viewer', calls, { AGENT_RUN_SECRET: 'secret-fictif-de-test-0001', AGENT_FAKE_PROVIDER: '1' }),
    );
    assertEquals(res.status, 200);
    assertEquals(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    const raw = await res.text();
    assert(
      raw.startsWith('id: 1\nevent: start\ndata: {"runId":"run-1","mode":"read","level":"balanced"}'),
      raw,
    );
    assert(raw.includes('event: done'));
    assert(calls.includes('ai_reserve_run') && calls.includes('ai_run_end'), calls.join(','));
  },
);

Deno.test('agent : démo ou espace invalides, historique invalide', async () => {
  const env = { AGENT_RUN_SECRET: 'secret-fictif-de-test-0001', AGENT_FAKE_PROVIDER: '1' };
  assertEquals((await agentRoute(req(), { ...body, demo: 'x' }, ctx('editor', [], env))).status, 400);
  const bad = await agentRoute(req(), { ...body, messages: [] }, ctx('editor', [], env));
  assertEquals([bad.status, await bad.json()], [400, { error: 'BAD_MESSAGES' }]);
  const eff = await agentRoute(req(), { ...body, effort: 'max' }, ctx('editor', [], env));
  assertEquals(eff.status, 400);
});

Deno.test('agent : modèle absent du menu de l’espace, 403 MODEL avant toute réservation', async () => {
  // Reprend le contrôle que l'e2e assistance-ia-modeles faisait sur l'ancienne tâche `assistant` (retirée)
  const calls: string[] = [];
  const res = await agentRoute(
    req(),
    { ...body, model: 'claude-opus-5-5' },
    {
      ...ctx('editor', calls, { AGENT_FAKE_PROVIDER: '1', AGENT_RUN_SECRET: 'secret-fictif-de-test-0001' }),
    },
  );
  assertEquals([res.status, await res.json()], [403, { error: 'MODEL' }]);
  assertEquals(calls.includes('ai_reserve_run'), false);
});

// ===== AGENT-01 §4.1 (c) : fichiers joints =====
const FILE = '00000000-0000-4000-8000-00000000f001';
const GONE = '00000000-0000-4000-8000-00000000f002';
function adminFiles(settings: unknown, calls: string[]) {
  const base = admin('editor', calls) as unknown as { from: (t: string) => Record<string, unknown> };
  return {
    ...(base as object),
    from: (table: string) => {
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        is: () => q,
        in: () => q,
        gt: () => q,
        maybeSingle: async () =>
          table === 'workspaces'
            ? { data: { settings }, error: null }
            : { data: { role: 'editor' }, error: null },
        then: (ok: (v: unknown) => unknown) =>
          ok({
            data:
              table === 'agent_files'
                ? [
                    {
                      id: FILE,
                      name: 'offre-2026.txt',
                      kind: 'txt',
                      pages: null,
                      content: 'Prix : 49 [email]',
                    },
                  ]
                : [],
            error: null,
          }),
      };
      calls.push(`from:${table}`);
      return q;
    },
  } as unknown as SupabaseClient;
}
const withFiles = {
  ...body,
  messages: [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Résume ce fichier' },
        { type: 'file', id: FILE },
        { type: 'file', id: GONE },
      ],
    },
  ],
};
const ENV = { AGENT_RUN_SECRET: 'secret-fictif-de-test-0001' };

Deno.test(
  'agent : fichiers joints remis au modèle en blocs « données », fichier effacé signalé',
  async () => {
    const calls: string[] = [];
    let sent: Array<{ role: string; content: Array<Record<string, unknown>> }> = [];
    const res = await agentRoute(req(), withFiles, {
      ...ctx('editor', calls, ENV),
      admin: adminFiles({ ai: { enabled: true } }, calls),
      provider: async function* (r) {
        sent = r.messages as typeof sent;
        yield { type: 'stop', stopReason: 'end_turn', usage: { input: 1, output: 1 }, content: [] };
      },
    });
    assertEquals(res.status, 200);
    await res.text();
    const blocks = sent[0]!.content;
    assertEquals(
      blocks.map((b) => b.type),
      ['text', 'text', 'text'],
    );
    assertEquals(blocks[0]!.text, 'Résume ce fichier');
    assert(String(blocks[1]!.text).startsWith('<donnees-fichier nom="offre-2026.txt"'));
    assert(String(blocks[1]!.text).includes('Prix : 49 [email]'));
    assert(String(blocks[2]!.text).includes('a été effacé'));
    assert(calls.includes('from:agent_files'));
  },
);

Deno.test('agent : réglage « Fichiers joints » coupé, demande refusée sans réservation', async () => {
  const calls: string[] = [];
  const res = await agentRoute(req(), withFiles, {
    ...ctx('editor', calls, ENV),
    admin: adminFiles({ ai: { enabled: true, features: { agentFiles: false } } }, calls),
    provider: async function* () {
      yield* [];
    },
  });
  assertEquals([res.status, await res.json()], [403, { error: 'FILES_OFF' }]);
  assert(!calls.includes('ai_reserve_run'));
});

Deno.test(
  'agent : bloc de fichier invalide (identifiant, plus de 3 par message), historique refusé',
  async () => {
    const bad = (content: unknown[]) => ({ ...body, messages: [{ role: 'user', content }] });
    const one = await agentRoute(
      req(),
      bad([{ type: 'file', id: '../x' }]),
      ctx('editor', [], { ...ENV, AGENT_FAKE_PROVIDER: '1' }),
    );
    assertEquals(one.status, 400);
    const four = await agentRoute(
      req(),
      bad([{ type: 'text', text: 'x' }, ...[1, 2, 3, 4].map(() => ({ type: 'file', id: FILE }))]),
      ctx('editor', [], { ...ENV, AGENT_FAKE_PROVIDER: '1' }),
    );
    assertEquals(four.status, 400);
  },
);
