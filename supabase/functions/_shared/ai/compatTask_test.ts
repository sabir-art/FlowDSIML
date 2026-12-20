// r103 P3 : tâche de texte envoyée à un fournisseur compatible. Aucune connexion : résolveur et envoi simulés.
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { compatTask, UnsupportedInput } from './providers/compatTask.ts';
import type { TextRequest } from './providers/anthropic.ts';
import type { Resolver } from '../safeFetch.ts';
import type { PinnedFetcher } from '../pinnedFetch.ts';

const PUBLIC: Resolver = () => Promise.resolve(['93.184.216.34']);
const KEY = 'sk-fictive-bonne-cle-1234';
const req = (extra: Partial<TextRequest> = {}): TextRequest => ({
  model: 'claude-haiku-5-5',
  maxTokens: 300,
  system: 'Tu rédiges des bulles.',
  messages: [{ role: 'user', content: 'Écris la bulle de l’étape 2.' }],
  ...extra,
});

/** Faux fournisseur : garde la requête reçue, renvoie `reply` (corps JSON) avec `status`. */
function fake(reply: unknown, status = 200) {
  const seen: Array<{ url: string; body: Record<string, unknown>; auth: string | null; ip: string }> = [];
  const send: PinnedFetcher = (url, init, ip) => {
    seen.push({
      url,
      body: JSON.parse(String(init.body)),
      auth: new Headers(init.headers).get('authorization'),
      ip,
    });
    return Promise.resolve(new Response(JSON.stringify(reply), { status }));
  };
  return { send, seen };
}

Deno.test('compatTask : texte, modèle du fournisseur, clé, adresse vérifiée, jetons comptés', async () => {
  const f = fake({
    choices: [{ message: { content: 'Cliquez sur « Valider ».' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 40, completion_tokens: 9 },
  });
  const r = await compatTask('https://llm.example.com/v1', KEY, 'mistral-large', req(), {
    resolve: PUBLIC,
    send: f.send,
  });
  assertEquals(r, { usage: { input: 40, output: 9 }, out: { text: 'Cliquez sur « Valider ».' } });
  const s = f.seen[0]!;
  assertEquals(s.url, 'https://llm.example.com/v1/chat/completions');
  assertEquals(s.ip, '93.184.216.34');
  assertEquals(s.auth, `Bearer ${KEY}`);
  assertEquals(s.body.model, 'mistral-large');
  assertEquals(s.body.max_tokens, 300);
  assertEquals(s.body.messages, [
    { role: 'system', content: 'Tu rédiges des bulles.' },
    { role: 'user', content: 'Écris la bulle de l’étape 2.' },
  ]);
});

Deno.test(
  'compatTask : schéma JSON (consigne dans le système, réponse relue, clôture de code tolérée)',
  async () => {
    const schema = { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] };
    const ok = fake({ choices: [{ message: { content: '```json\n{"title":"Étape 2"}\n```' } }] });
    const r = await compatTask('https://llm.example.com/v1', KEY, 'm', req({ schema }), {
      resolve: PUBLIC,
      send: ok.send,
    });
    assertEquals(r.out, { title: 'Étape 2' });
    const sys = (ok.seen[0]!.body.messages as Array<{ content: string }>)[0]!.content;
    assert(sys.includes('objet JSON') && sys.includes('"required":["title"]'));
    const bad = fake({ choices: [{ message: { content: 'Voici le titre : Étape 2' } }] });
    const r2 = await compatTask('https://llm.example.com/v1', KEY, 'm', req({ schema }), {
      resolve: PUBLIC,
      send: bad.send,
    });
    assertEquals(r2.error, 'BAD_OUTPUT');
  },
);

Deno.test('compatTask : réponse trop longue, refus, format inconnu, erreur du fournisseur', async () => {
  const o = (send: PinnedFetcher) => ({ resolve: PUBLIC, send });
  const long = fake({ choices: [{ message: { content: 'x' }, finish_reason: 'length' }] });
  assertEquals(
    (await compatTask('https://llm.example.com/v1', KEY, 'm', req(), o(long.send))).error,
    'TOO_LONG',
  );
  const refused = fake({ choices: [{ message: { content: null, refusal: 'non' } }] });
  assertEquals(
    (await compatTask('https://llm.example.com/v1', KEY, 'm', req(), o(refused.send))).error,
    'REFUSED',
  );
  const odd = fake({ data: [] });
  const e1 = await assertRejects(() =>
    compatTask('https://llm.example.com/v1', KEY, 'm', req(), o(odd.send)),
  );
  assertEquals((e1 as Error).message, 'NOT_COMPATIBLE');
  const denied = fake({ error: 'nope' }, 401);
  const e2 = await assertRejects(() =>
    compatTask('https://llm.example.com/v1', KEY, 'm', req(), o(denied.send)),
  );
  assertEquals((e2 as Error).message, 'KEY_REFUSED');
});

Deno.test('compatTask : image ou fichier dans la demande refusé avant tout envoi', async () => {
  const f = fake({ choices: [{ message: { content: 'x' } }] });
  await assertRejects(
    () =>
      compatTask(
        'https://llm.example.com/v1',
        KEY,
        'm',
        req({
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: 'Décris la capture.' },
                { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
              ],
            },
          ],
        }),
        { resolve: PUBLIC, send: f.send },
      ),
    UnsupportedInput,
  );
  assertEquals(f.seen.length, 0);
});
