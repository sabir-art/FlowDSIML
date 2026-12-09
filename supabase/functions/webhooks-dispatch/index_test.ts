// `webhooks-dispatch` est déployée sans vérification de jeton par la plateforme : chaque mode vérifie lui-même
// son accès. Ces tests chargent son vrai index.ts, sans réseau ni base (_shared/serve_harness.ts), et fixent
// ses portes : méthode, secret des tâches planifiées (absent : aucune tâche), jeton d'utilisateur vérifié par
// Auth, et l'utilisateur transmis à la base pris du jeton, jamais du corps.
import { assertEquals } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

const SECRET = 'secret-fictif-des-taches';
const USER = '0b5c1f0e-0000-4000-8000-0000000000c1';
const DELIVERY = '0b5c1f0e-0000-4000-8000-0000000000d1';
const LIMITED = '0b5c1f0e-0000-4000-8000-0000000000d2';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** Auth ne reconnaît que « jeton-valide » ; les tâches réclamées sont vides (rien n'est envoyé). */
function respond(c: Call): Response {
  if (c.url.includes('/auth/v1/user'))
    return c.auth === 'Bearer jeton-valide'
      ? reply(200, { id: USER, aud: 'authenticated', role: 'authenticated', email: 'max@acme.example' })
      : reply(401, { code: 401, msg: 'invalid JWT' });
  if (c.url.includes('/rpc/webhook_claim_one') && c.body.includes(LIMITED))
    return reply(400, { code: 'P0001', message: 'RATE_LIMIT' });
  if (c.url.includes('/rpc/slack_claim_test')) return reply(200, null);
  if (c.url.includes('/rpc/')) return reply(200, []);
  return reply(200, {});
}
const { handler, calls, env } = await loadFunction(() => import('./index.ts'), respond, {
  WEBHOOKS_DISPATCH_SECRET: SECRET,
});
const since = (n: number) => calls.slice(n);
const rpcs = (list: Call[]) =>
  list.filter((c) => c.url.includes('/rpc/')).map((c) => c.url.split('/rpc/')[1]);
const send = (body: unknown, authorization?: string) =>
  handler(post(JSON.stringify(body), authorization ? { authorization } : {}));

edgeTest('OPTIONS : en-têtes CORS ; autre méthode que POST : 405, rien n’est demandé', async () => {
  const o = await handler(new Request('https://x.example/', { method: 'OPTIONS' }));
  assertEquals(o.headers.get('access-control-allow-origin'), '*');
  await o.body?.cancel();
  const n = calls.length;
  const r = await handler(new Request('https://x.example/', { method: 'GET' }));
  assertEquals(r.status, 405);
  await r.body?.cancel();
  assertEquals(calls.length, n);
});

edgeTest('Sans jeton ni secret : 401, aucun appel à Auth ni à la base', async () => {
  const n = calls.length;
  for (const authorization of [undefined, 'Bearer ', 'Basic dXNlcjpwYXNz', SECRET]) {
    const r = await send({}, authorization);
    assertEquals(r.status, 401);
    assertEquals(await r.json(), { error: 'auth' });
  }
  assertEquals(since(n), []);
});

edgeTest(
  'Secret faux : traité comme un jeton d’utilisateur, refusé par Auth (401), aucune tâche réclamée',
  async () => {
    const n = calls.length;
    for (const bad of [`Bearer ${SECRET}x`, `Bearer ${SECRET.slice(0, -1)}`, `bearer ${SECRET}`]) {
      const r = await send({ task: 'purge_videos' }, bad);
      assertEquals(r.status, 401);
      await r.body?.cancel();
    }
    assertEquals(rpcs(since(n)), []);
  },
);

edgeTest('Bon secret : la tâche planifiée demandée est réclamée, et elle seule', async () => {
  for (const [task, rpc] of [
    [undefined, 'webhook_claim_due'],
    ['purge_videos', 'orphan_videos'],
    ['purge_orphans', 'storage_orphans_claim'],
    ['slack', 'slack_claim_due'],
  ] as const) {
    const n = calls.length;
    const r = await send(task ? { task } : {}, `Bearer ${SECRET}`);
    assertEquals(r.status, 200);
    await r.body?.cancel();
    assertEquals(rpcs(since(n)), [rpc]);
  }
});

edgeTest(
  'Secret non configuré : « Bearer » seul ne passe pas, et aucun texte n’ouvre les tâches planifiées',
  async () => {
    env.WEBHOOKS_DISPATCH_SECRET = '';
    try {
      const n = calls.length;
      const empty = await send({}, 'Bearer ');
      assertEquals(empty.status, 401);
      await empty.body?.cancel();
      const old = await send({ task: 'purge_videos' }, `Bearer ${SECRET}`);
      assertEquals(old.status, 401);
      await old.body?.cancel();
      assertEquals(rpcs(since(n)), []);
    } finally {
      env.WEBHOOKS_DISPATCH_SECRET = SECRET;
    }
  },
);

edgeTest(
  'Jeton d’utilisateur valide : l’utilisateur transmis à la base vient du jeton, jamais du corps',
  async () => {
    const n = calls.length;
    const r = await send({ delivery_id: DELIVERY, p_user: 'autre', user: 'autre' }, 'Bearer jeton-valide');
    assertEquals(r.status, 404);
    await r.body?.cancel();
    const claim = since(n).find((c) => c.url.includes('/rpc/webhook_claim_one'))!;
    assertEquals(JSON.parse(claim.body), { p_delivery: DELIVERY, p_user: USER });
    const t = calls.length;
    const s = await send({ slack_test: 3, p_user: 'autre' }, 'Bearer jeton-valide');
    assertEquals(s.status, 404);
    await s.body?.cancel();
    const test = since(t).find((c) => c.url.includes('/rpc/slack_claim_test'))!;
    assertEquals(JSON.parse(test.body), { p_id: 3, p_user: USER });
  },
);

edgeTest(
  'Jeton valide, livraison mal formée : 404 sans rien réclamer ; plafond de la base : 429',
  async () => {
    const n = calls.length;
    for (const body of [{}, { delivery_id: 'pas-un-uuid' }, { delivery_id: 42 }, { slack_test: 1.5 }]) {
      const r = await send(body, 'Bearer jeton-valide');
      assertEquals(r.status, 404);
      await r.body?.cancel();
    }
    assertEquals(rpcs(since(n)), []);
    const limited = await send({ delivery_id: LIMITED }, 'Bearer jeton-valide');
    assertEquals(limited.status, 429);
    assertEquals(await limited.json(), { error: 'rate_limit' });
  },
);
