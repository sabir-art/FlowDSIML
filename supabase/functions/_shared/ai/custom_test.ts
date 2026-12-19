// r103 : fournisseurs compatibles OpenAI. Aucune connexion réelle : résolveur, envoi et base simulés.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { baseUrlOf, customAction, type CustomDeps, type CustomRow } from './custom.ts';
import { endpoint, probe, text, type Probe } from './providers/openaiCompat.ts';
import type { Resolver } from '../safeFetch.ts';
import type { PinnedFetcher } from '../pinnedFetch.ts';

const PUBLIC: Resolver = () => Promise.resolve(['93.184.216.34']);
const KEY = 'sk-fictive-bonne-cle-1234';

/** Faux serveur compatible : /models et /chat/completions, clé attendue KEY. */
function fakeServer(
  log: Array<{ url: string; auth: string | null; body?: string }>,
  models = ['b-model', 'a-model'],
) {
  // Envoi simulé à la place du transport épinglé : (adresse, requête, IP vérifiée)
  return (async (input: string, init?: RequestInit, _ip?: string) => {
    const url = String(input);
    const auth = new Headers(init?.headers).get('authorization');
    log.push({ url, auth, body: typeof init?.body === 'string' ? init.body : undefined });
    if (auth !== `Bearer ${KEY}`) return new Response('{"error":"nope"}', { status: 401 });
    if (url.endsWith('/models'))
      return Response.json({ data: [...models.map((id) => ({ id })), { id: 'avec espace' }, { id: 3 }] });
    if (url.endsWith('/chat/completions'))
      return Response.json({
        choices: [{ message: { content: 'Bonjour' } }],
        usage: { prompt_tokens: 12, completion_tokens: 3 },
      });
    return new Response('', { status: 404 });
  }) satisfies PinnedFetcher;
}

Deno.test('openaiCompat : liste des modèles filtrée et triée, clé dans l’en-tête', async () => {
  const log: Array<{ url: string; auth: string | null }> = [];
  const r = await probe('https://llm.example.com/v1/', KEY, { resolve: PUBLIC, send: fakeServer(log) });
  assertEquals(r, { ok: true, ms: r.ms, models: ['a-model', 'b-model'] });
  assertEquals(log[0].url, 'https://llm.example.com/v1/models');
  assertEquals(endpoint('https://h.example.com/v1//', '/models'), 'https://h.example.com/v1/models');
});

Deno.test('openaiCompat : refus nommés (clé, adresse privée, réponse non compatible)', async () => {
  const log: Array<{ url: string; auth: string | null }> = [];
  const bad = await probe('https://llm.example.com/v1', 'sk-mauvaise-cle-0000', {
    resolve: PUBLIC,
    send: fakeServer(log),
  });
  assertEquals(bad.ok ? '' : bad.cause, 'KEY_REFUSED');
  // Nom qui se résout vers une adresse interne : aucune requête ne part
  const n = log.length;
  const priv = await probe('https://interne.example.com/v1', KEY, {
    resolve: () => Promise.resolve(['10.0.0.5']),
    send: fakeServer(log),
  });
  assertEquals(priv.ok ? '' : priv.cause, 'PRIVATE_ADDRESS');
  assertEquals(log.length, n);
  const http = await probe('http://llm.example.com/v1', KEY, { resolve: PUBLIC, send: fakeServer(log) });
  assertEquals(http.ok ? '' : http.cause, 'NOT_HTTPS');
  const html = await probe('https://llm.example.com/v1', KEY, {
    resolve: PUBLIC,
    send: () => Promise.resolve(new Response('<html>')),
  });
  assertEquals(html.ok ? '' : html.cause, 'NOT_COMPATIBLE');
  const empty = await probe('https://llm.example.com/v1', KEY, {
    resolve: PUBLIC,
    send: fakeServer(log, []),
  });
  assertEquals(empty.ok ? '' : empty.cause, 'NO_MODELS');
});

Deno.test('openaiCompat : demande de texte, jetons comptés', async () => {
  const log: Array<{ url: string; auth: string | null; body?: string }> = [];
  const out = await text(
    'https://llm.example.com/v1',
    KEY,
    { model: 'a-model', system: 'S', prompt: 'P', maxTokens: 50 },
    { resolve: PUBLIC, send: fakeServer(log) },
  );
  assertEquals(out, { text: 'Bonjour', inputTokens: 12, outputTokens: 3 });
  const sent = JSON.parse(log[0].body ?? '{}');
  assertEquals(sent.model, 'a-model');
  assertEquals(sent.messages.length, 2);
});

Deno.test('custom : adresse de l’API normalisée, formes dangereuses refusées', () => {
  assertEquals(baseUrlOf(' https://llm.example.com/v1/ '), 'https://llm.example.com/v1');
  for (const u of [
    'http://llm.example.com/v1',
    'https://user:pw@llm.example.com',
    'https://localhost/v1',
    'https://127.0.0.1/v1',
    'https://llm.example.com:8443/v1',
    'https://llm.example.com/v1?x=1',
    'https://metadata.google.internal',
    42,
  ])
    assertEquals(baseUrlOf(u), null, String(u));
});

/** Fausses dépendances : une base en mémoire, un test qui accepte KEY. */
function deps(admin: boolean | null, rows: CustomRow[] = []) {
  const calls = { probe: [] as string[], tested: 0, save: [] as Array<Record<string, unknown>> };
  const d: CustomDeps = {
    role: () => Promise.resolve(admin === null ? null : { uid: 'u-1', admin }),
    list: () => Promise.resolve(rows),
    keyOf: (id) => Promise.resolve(rows.some((r) => r.id === id) ? KEY : null),
    probe: (url, key): Promise<Probe> => {
      calls.probe.push(url);
      return Promise.resolve(
        key === KEY
          ? { ok: true, ms: 40, models: ['a-model', 'b-model'] }
          : { ok: false, ms: 30, cause: 'KEY_REFUSED', status: 401 },
      );
    },
    tested: () => {
      calls.tested++;
      return Promise.resolve();
    },
    save: (p) => {
      calls.save.push(p);
      return Promise.resolve({ id: p.id ?? '00000000-0000-4000-8000-000000000001', models: [] });
    },
  };
  return { d, calls };
}

const ROW: CustomRow = {
  id: '00000000-0000-4000-8000-0000000000aa',
  name: 'Mistral',
  base_url: 'https://llm.example.com/v1',
  key_last4: '1234',
  added_at: '2026-12-19T10:00:00Z',
  last_test_at: '2026-12-19T10:00:00Z',
  last_test_ok: true,
  last_test_error: null,
  last_test_ms: 40,
  models: [{ id: 'cx_0123456789', upstream: 'a-model' }],
};

Deno.test('custom : réservé aux admins de la Console, lecture comprise', async () => {
  assertEquals((await customAction({ action: 'console_custom_list' }, deps(null).d)).status, 404);
  assertEquals((await customAction({ action: 'console_custom_list' }, deps(false).d)).status, 403);
  const ok = await customAction({ action: 'console_custom_list' }, deps(true, [ROW]).d);
  assertEquals(ok.status, 200);
  const [view] = ok.body.result as Array<Record<string, unknown>>;
  assertEquals(view.keyLast4, '1234');
  assertEquals(view.state, 'connected');
  // Aucune clé dans la réponse
  assert(!JSON.stringify(ok.body).includes(KEY));
});

Deno.test(
  'custom : charger la liste, puis ajouter (test juste avant, modèles de la liste seulement)',
  async () => {
    const { d, calls } = deps(true);
    const url = 'https://llm.example.com/v1/';
    const p = await customAction({ action: 'console_custom_probe', url, key: KEY }, d);
    assertEquals(p.body.result, { ok: true, ms: 40, models: ['a-model', 'b-model'] });
    assertEquals(calls.probe, ['https://llm.example.com/v1']);
    assert(!JSON.stringify(p.body).includes(KEY));

    const refused = await customAction(
      { action: 'console_custom_probe', url, key: 'sk-mauvaise-cle-0000' },
      d,
    );
    assertEquals(refused.body.result, { ok: false, ms: 30, cause: 'KEY_REFUSED' });

    const base = { action: 'console_custom_save', url, key: KEY, name: ' Mistral ' };
    assertEquals((await customAction({ ...base, models: ['inconnu'] }, d)).status, 400);
    assertEquals((await customAction({ ...base, models: [] }, d)).status, 400);
    assertEquals((await customAction({ ...base, name: '', models: ['a-model'] }, d)).body.error, 'BAD_NAME');
    assertEquals(
      (await customAction({ ...base, key: undefined, models: ['a-model'] }, d)).body.error,
      'BAD_KEY',
    );
    assertEquals(
      (await customAction({ ...base, key: 'sk-mauvaise-cle-0000', models: ['a-model'] }, d)).status,
      422,
    );
    assertEquals(calls.save.length, 0);
    const saved = await customAction({ ...base, models: ['a-model', 'a-model'] }, d);
    assertEquals(saved.status, 200);
    assertEquals(calls.save[0], {
      id: null,
      name: 'Mistral',
      url: 'https://llm.example.com/v1',
      key: KEY,
      models: ['a-model'],
      uid: 'u-1',
      ms: 40,
    });
  },
);

Deno.test('custom : fournisseur existant, clé gardée ou remplacée, test enregistré', async () => {
  const { d, calls } = deps(true, [ROW]);
  const t = await customAction({ action: 'console_custom_probe', id: ROW.id }, d);
  assertEquals((t.body.result as { ok: boolean }).ok, true);
  assertEquals(calls.tested, 1);
  // Adresse changée : la clé enregistrée n'est pas envoyée à une autre adresse sans être recollée
  const moved = await customAction(
    {
      action: 'console_custom_save',
      id: ROW.id,
      url: 'https://autre.example.com/v1',
      name: 'M',
      models: ['a-model'],
    },
    d,
  );
  assertEquals(moved.body.error, 'KEY_REQUIRED');
  const kept = await customAction(
    { action: 'console_custom_save', id: ROW.id, name: 'Mistral 2', models: ['b-model'] },
    d,
  );
  assertEquals(kept.status, 200);
  assertEquals(calls.save[0].key, null);
  assertEquals((await customAction({ action: 'console_custom_probe', id: 'pas-un-uuid' }, d)).status, 400);
  assertEquals(
    (await customAction({ action: 'console_custom_probe', id: '00000000-0000-4000-8000-0000000000bb' }, d))
      .status,
    404,
  );
});
