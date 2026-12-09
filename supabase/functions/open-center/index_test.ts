// `open-center` est déployée sans vérification de jeton (visiteurs anonymes). Ces tests chargent son vrai
// index.ts, sans réseau ni base (_shared/serve_harness.ts), et fixent ce que la couche HTTP refuse : méthode,
// corps, débit par IP (IP posée par la plateforme, jamais celle du client), délai identique des refus, et
// l'empreinte d'IP transmise à center_open (HMAC, jamais l'IP).
import { assert, assertEquals, assertMatch, assertNotEquals } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

/** center_open répond « mot de passe requis » ; le stockage n'est jamais appelé dans ces cas. */
const { handler, calls } = await loadFunction(
  () => import('./index.ts'),
  (c: Call) =>
    new Response(c.url.includes('/rpc/center_open') ? '{"status":"password_required"}' : '{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
);
const rpcCalls = () => calls.filter((c) => c.url.includes('/rpc/center_open'));
let n = 0;
/** Une IP neuve par test : le compteur de débit est gardé par l'instance. */
const ip = () => `203.0.113.${++n}`;

edgeTest('OPTIONS : 204 avec les en-têtes CORS, sans identifiants', async () => {
  const r = await handler(new Request('https://x.example/', { method: 'OPTIONS' }));
  assertEquals(r.status, 204);
  assertEquals(r.headers.get('access-control-allow-origin'), '*');
  assertEquals(r.headers.get('access-control-allow-credentials'), null);
});

edgeTest('Autre méthode que POST : 405, rien n’est demandé à la base', async () => {
  const before = calls.length;
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const r = await handler(new Request('https://x.example/', { method }));
    assertEquals(r.status, 405);
    assertEquals(await r.json(), { error: 'method_not_allowed' });
  }
  assertEquals(calls.length, before);
});

edgeTest(
  'Corps illisible ou trop long : 400 ou 413, sans appel à la base, réponse non mise en cache',
  async () => {
    const before = calls.length;
    const bad = await handler(post('{pas du json', { 'cf-connecting-ip': ip() }));
    assertEquals(bad.status, 400);
    assertEquals(await bad.json(), { error: 'bad_json' });
    assertEquals(bad.headers.get('cache-control'), 'no-store');
    // « null » faisait lever une exception (erreur 500) ; refusé comme open-demo
    for (const text of ['null', '42', '[]']) {
      const r = await handler(post(text, { 'cf-connecting-ip': ip() }));
      assertEquals(r.status, 400);
      assertEquals(await r.json(), { error: 'bad_json' });
    }
    const big = await handler(post(JSON.stringify({ slug: 'a'.repeat(5000) }), { 'cf-connecting-ip': ip() }));
    assertEquals(big.status, 413);
    await big.body?.cancel();
    assertEquals(calls.length, before);
  },
);

edgeTest('Adresse invalide : « not_found » après le délai minimal, sans appel à la base', async () => {
  const before = calls.length;
  const t0 = Date.now();
  const r = await handler(post(JSON.stringify({ slug: '../Autre' }), { 'cf-connecting-ip': ip() }));
  assertEquals(await r.json(), { status: 'not_found' });
  assert(Date.now() - t0 >= 340, `délai ${Date.now() - t0} ms`);
  assertEquals(calls.length, before);
});

edgeTest('Refus de center_open (mot de passe) : même délai minimal', async () => {
  const t0 = Date.now();
  const r = await handler(post(JSON.stringify({ slug: 'centre-acme' }), { 'cf-connecting-ip': ip() }));
  assertEquals(await r.json(), { status: 'password_required' });
  assert(Date.now() - t0 >= 340, `délai ${Date.now() - t0} ms`);
});

edgeTest(
  'Débit : 60 demandes par minute et par IP, la 61e est refusée (429), une autre IP passe',
  async () => {
    const me = ip();
    for (let i = 0; i < 60; i++) {
      const r = await handler(post('{', { 'cf-connecting-ip': me }));
      assertEquals(r.status, 400);
      await r.body?.cancel();
    }
    const over = await handler(post('{', { 'cf-connecting-ip': me }));
    assertEquals(over.status, 429);
    assertEquals(await over.json(), { status: 'rate_limited' });
    const other = await handler(post('{', { 'cf-connecting-ip': ip() }));
    assertEquals(other.status, 400);
    await other.body?.cancel();
  },
);

edgeTest(
  'Débit : l’IP est la dernière de x-forwarded-for ; une première valeur changée par le client n’y échappe pas',
  async () => {
    const proxy = ip();
    for (let i = 0; i < 60; i++) {
      const r = await handler(post('{', { 'x-forwarded-for': `198.51.100.${i}, ${proxy}` }));
      await r.body?.cancel();
    }
    const over = await handler(post('{', { 'x-forwarded-for': `198.51.100.250, ${proxy}` }));
    assertEquals(over.status, 429);
    await over.body?.cancel();
  },
);

edgeTest(
  'Empreinte d’IP envoyée à center_open : HMAC hexadécimal, jamais l’IP, stable par IP et par centre',
  async () => {
    const me = ip();
    const ask = async (slug: string, from: string) => {
      const r = await handler(post(JSON.stringify({ slug }), { 'cf-connecting-ip': from }));
      await r.body?.cancel();
      return JSON.parse(rpcCalls().at(-1)!.body) as { p_client: string; p_slug: string };
    };
    const a = await ask('centre-acme', me);
    const b = await ask('centre-acme', me);
    const c = await ask('centre-nord', me);
    const d = await ask('centre-acme', ip());
    assertMatch(a.p_client, /^[0-9a-f]{64}$/);
    assert(!a.p_client.includes(me) && !JSON.stringify(rpcCalls()).includes(me), 'IP transmise en clair');
    assertEquals(a.p_client, b.p_client);
    assertNotEquals(a.p_client, c.p_client);
    assertNotEquals(a.p_client, d.p_client);
  },
);
