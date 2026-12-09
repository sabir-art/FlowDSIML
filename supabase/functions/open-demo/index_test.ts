// `open-demo` est déployée sans vérification de jeton (visiteurs anonymes). Ces tests chargent son vrai
// index.ts, sans réseau ni base (_shared/serve_harness.ts), et fixent ce que la couche HTTP refuse : méthode,
// corps, débit par IP (IP posée par la plateforme), délai identique des refus, l'empreinte d'IP transmise à
// demo_gate (HMAC, jamais l'IP), et le secret des liens d'accès copiés (clé serveur, démo visée).
import { assert, assertEquals, assertMatch, assertNotEquals } from 'jsr:@std/assert@1';
import { signAccessLink } from '../_shared/accessLink.ts';
import { edgeTest, FAKE_ENV, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const OTHER = '0b5c1f0e-0000-4000-8000-000000000002';

/** demo_gate répond « mot de passe requis » : aucune autre lecture (manifeste, stockage) ne doit suivre. */
const { handler, calls } = await loadFunction(
  () => import('./index.ts'),
  (c: Call) =>
    new Response(c.url.includes('/rpc/demo_gate') ? '{"status":"password_required"}' : '{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
);
const gateCalls = () => calls.filter((c) => c.url.includes('/rpc/demo_gate'));
const lastGate = () => JSON.parse(gateCalls().at(-1)!.body) as { p_client: string; p_email: string | null };
let n = 0;
/** Une IP neuve par test : le compteur de débit est gardé par l'instance. */
const ip = () => `203.0.113.${++n}`;
const open = async (body: unknown, from = ip()) => {
  const r = await handler(post(JSON.stringify(body), { 'cf-connecting-ip': from }));
  return { status: r.status, body: await r.json() };
};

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

edgeTest('Corps illisible, pas un objet ou trop long : 400 ou 413, sans appel à la base', async () => {
  const before = calls.length;
  for (const text of ['{pas du json', 'null', '42', '[]']) {
    const r = await handler(post(text, { 'cf-connecting-ip': ip() }));
    assertEquals(r.status, 400);
    assertEquals(await r.json(), { error: 'bad_json' });
    assertEquals(r.headers.get('cache-control'), 'no-store');
  }
  const big = await handler(post(JSON.stringify({ demoId: DEMO, password: 'x'.repeat(9000) }), {}));
  assertEquals(big.status, 413);
  await big.body?.cancel();
  assertEquals(calls.length, before);
});

edgeTest(
  'Identifiant de démo invalide : « not_found » après le délai minimal, sans appel à la base',
  async () => {
    const before = calls.length;
    const t0 = Date.now();
    assertEquals(await open({ demoId: '../latest.json' }), { status: 200, body: { status: 'not_found' } });
    assert(Date.now() - t0 >= 340, `délai ${Date.now() - t0} ms`);
    assertEquals(calls.length, before);
  },
);

edgeTest('Refus de demo_gate (mot de passe) : même délai minimal, aucun manifeste lu', async () => {
  const t0 = Date.now();
  assertEquals(await open({ demoId: DEMO }), { status: 200, body: { status: 'password_required' } });
  assert(Date.now() - t0 >= 340, `délai ${Date.now() - t0} ms`);
  assert(!calls.some((c) => c.url.includes('/storage/')), 'manifeste ou signature demandés malgré le refus');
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

edgeTest('Débit : x-real-ip passe avant x-forwarded-for, dont seule la dernière valeur compte', async () => {
  const proxy = ip();
  for (let i = 0; i < 60; i++) {
    const r = await handler(post('{', { 'x-forwarded-for': `198.51.100.${i}, ${proxy}` }));
    await r.body?.cancel();
  }
  const over = await handler(post('{', { 'x-forwarded-for': `198.51.100.250, ${proxy}` }));
  assertEquals(over.status, 429);
  await over.body?.cancel();
  // Même dernière valeur, mais x-real-ip posée par la plateforme : c'est elle qui compte
  const real = await handler(post('{', { 'x-real-ip': ip(), 'x-forwarded-for': proxy }));
  assertEquals(real.status, 400);
  await real.body?.cancel();
});

edgeTest(
  'Empreinte d’IP envoyée à demo_gate : HMAC hexadécimal, jamais l’IP, stable par IP et par démo',
  async () => {
    const me = ip();
    await open({ demoId: DEMO }, me);
    const a = lastGate().p_client;
    await open({ demoId: DEMO }, me);
    const b = lastGate().p_client;
    await open({ demoId: OTHER }, me);
    const c = lastGate().p_client;
    await open({ demoId: DEMO });
    const d = lastGate().p_client;
    assertMatch(a, /^[0-9a-f]{64}$/);
    assert(!JSON.stringify(gateCalls()).includes(me), 'IP transmise en clair');
    assertEquals(a, b);
    assertNotEquals(a, c);
    assertNotEquals(a, d);
  },
);

edgeTest(
  'Lien d’accès copié : l’adresse n’est transmise que si le lien est signé par le serveur pour CETTE démo',
  async () => {
    const email = 'lea@acme.example';
    const good = await signAccessLink(FAKE_ENV.SUPABASE_SERVICE_ROLE_KEY, DEMO, email);
    await open({ demoId: DEMO, accessToken: good });
    assertEquals(lastGate().p_email, email);
    // Autre clé (lien forgé) ou autre démo : aucune adresse, la démo reste fermée par demo_gate
    const forged = await signAccessLink('une-autre-cle', DEMO, email);
    await open({ demoId: DEMO, accessToken: forged });
    assertEquals(lastGate().p_email, null);
    const elsewhere = await signAccessLink(FAKE_ENV.SUPABASE_SERVICE_ROLE_KEY, OTHER, email);
    await open({ demoId: DEMO, accessToken: elsewhere });
    assertEquals(lastGate().p_email, null);
  },
);
