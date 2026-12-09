// `access-email` est déployée sans vérification de jeton par la plateforme : les demandes de visiteurs sont
// anonymes, les actions d'équipe vérifient le jeton ici. Ces tests chargent son vrai index.ts, sans réseau ni base
// (_shared/serve_harness.ts), et fixent : méthode, réglage du lecteur, corps, délai identique des demandes
// anonymes, empreinte d'IP (HMAC, jamais l'IP), jeton ignoré pour une demande anonyme, et l'utilisateur d'une
// action d'équipe pris du jeton vérifié par Auth.
import { assert, assertEquals, assertMatch, assertNotEquals } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const OTHER = '0b5c1f0e-0000-4000-8000-000000000002';
const USER = '0b5c1f0e-0000-4000-8000-0000000000c1';
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** Auth ne reconnaît que « jeton-valide » ; la base refuse toute réservation (aucun e-mail ne part). */
function respond(c: Call): Response {
  if (c.url.includes('/auth/v1/user'))
    return c.auth === 'Bearer jeton-valide'
      ? reply(200, { id: USER, aud: 'authenticated', role: 'authenticated', email: 'max@acme.example' })
      : reply(401, { code: 401, msg: 'invalid JWT' });
  if (c.url.includes('/rpc/access_email_reserve')) {
    const kind = JSON.parse(c.body).p_kind;
    return reply(200, { ok: false, reason: kind === 'request' ? 'not_found' : 'forbidden' });
  }
  return reply(200, null);
}
const { handler, calls, env } = await loadFunction(() => import('./index.ts'), respond, {
  PLAYER_URL: 'https://demos.tutoclick.example',
});
let n = 0;
const ip = () => `203.0.113.${++n}`;
const reserves = (from: number) =>
  calls
    .slice(from)
    .filter((c) => c.url.includes('/rpc/access_email_reserve'))
    .map((c) => JSON.parse(c.body));
const send = async (body: unknown, headers: Record<string, string> = {}) => {
  const r = await handler(post(JSON.stringify(body), { 'cf-connecting-ip': ip(), ...headers }));
  return { status: r.status, body: await r.json() };
};

edgeTest('OPTIONS : 204 avec CORS ; autre méthode que POST : 405, sans appel', async () => {
  const o = await handler(new Request('https://x.example/', { method: 'OPTIONS' }));
  assertEquals(o.status, 204);
  assertEquals(o.headers.get('access-control-allow-origin'), '*');
  const m = calls.length;
  const g = await handler(new Request('https://x.example/', { method: 'GET' }));
  assertEquals(g.status, 405);
  await g.body?.cancel();
  assertEquals(calls.length, m);
});

edgeTest('Adresse du lecteur absente ou invalide : 500 avant toute lecture, sans appel', async () => {
  const m = calls.length;
  for (const v of ['', 'javascript:alert(1)', 'demos.tutoclick.example']) {
    env.PLAYER_URL = v;
    try {
      assertEquals(await send({ action: 'request', demoId: DEMO, email: 'lea@acme.example' }), {
        status: 500,
        body: { error: 'player_url_missing' },
      });
    } finally {
      env.PLAYER_URL = 'https://demos.tutoclick.example';
    }
  }
  assertEquals(calls.length, m);
});

edgeTest('Corps illisible ou trop long : 400 ou 413, sans appel', async () => {
  const m = calls.length;
  assertEquals(await send({ demoId: 'pas-un-uuid' }), { status: 400, body: { error: 'bad_demo' } });
  const bad = await handler(post('{pas du json'));
  assertEquals(bad.status, 400);
  assertEquals(await bad.json(), { error: 'bad_json' });
  // « null » faisait lever une exception (erreur 500) ; refusé comme open-demo et open-center
  for (const text of ['null', '42', '"texte"', '[]']) {
    const r = await handler(post(text));
    assertEquals(r.status, 400);
    assertEquals(await r.json(), { error: 'bad_json' });
  }
  const big = await handler(post(JSON.stringify({ demoId: DEMO, pad: 'x'.repeat(9000) })));
  assertEquals(big.status, 413);
  await big.body?.cancel();
  assertEquals(calls.length, m);
});

edgeTest(
  'Demande anonyme : même réponse « sent » après le délai minimal, adresse autorisée ou non',
  async () => {
    const t0 = Date.now();
    assertEquals(await send({ action: 'request', demoId: DEMO, email: 'inconnu@ailleurs.example' }), {
      status: 200,
      body: { status: 'sent' },
    });
    assert(Date.now() - t0 >= 590, `délai ${Date.now() - t0} ms`);
  },
);

edgeTest(
  'Demande anonyme : jeton ignoré (Auth jamais appelée), empreinte HMAC sans l’IP, aucun utilisateur',
  async () => {
    const me = ip();
    const m = calls.length;
    await send(
      { action: 'request', demoId: DEMO, email: 'lea@acme.example' },
      { 'cf-connecting-ip': me, authorization: 'Bearer jeton-valide' },
    );
    assert(!calls.slice(m).some((c) => c.url.includes('/auth/v1/')), 'Auth appelée pour une demande anonyme');
    const [r] = reserves(m);
    assertEquals(r.p_user, null);
    assertMatch(r.p_client, /^[0-9a-f]{64}$/);
    assert(!JSON.stringify(calls.slice(m)).includes(me), 'IP transmise en clair');
    // Stable pour la même IP et la même démo, différente pour une autre démo
    const again = calls.length;
    await send({ action: 'request', demoId: DEMO, email: 'lea@acme.example' }, { 'cf-connecting-ip': me });
    await send({ action: 'request', demoId: OTHER, email: 'lea@acme.example' }, { 'cf-connecting-ip': me });
    const [same, other] = reserves(again);
    assertEquals(same.p_client, r.p_client);
    assertNotEquals(other.p_client, r.p_client);
  },
);

edgeTest(
  'Action d’équipe sans jeton ou avec un jeton refusé par Auth : 401, aucune réservation',
  async () => {
    const m = calls.length;
    const invite = { action: 'invite', demoId: DEMO, emails: ['lea@acme.example'] };
    assertEquals(await send(invite), { status: 401, body: { error: 'unauthorized' } });
    assertEquals(await send(invite, { authorization: 'Bearer jeton-faux' }), {
      status: 401,
      body: { error: 'unauthorized' },
    });
    assertEquals(reserves(m), []);
  },
);

edgeTest('Action d’équipe : l’utilisateur transmis à la base vient du jeton, jamais du corps', async () => {
  const m = calls.length;
  const r = await send(
    { action: 'invite', demoId: DEMO, emails: ['lea@acme.example'], user: 'autre', p_user: 'autre' },
    { authorization: 'Bearer jeton-valide' },
  );
  assertEquals(r, { status: 403, body: { error: 'forbidden' } });
  const [res] = reserves(m);
  assertEquals(res.p_user, USER);
  assertEquals(res.p_client, null);
});
