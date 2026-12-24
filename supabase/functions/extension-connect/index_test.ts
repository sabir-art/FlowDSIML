// « Se connecter avec TutoClick » : le vrai index.ts, sans réseau ni base (_shared/serve_harness.ts). Ce qui compte :
// la personne vient du jeton seulement, une adresse dans le corps est refusée, 5 codes par heure, rien dans les
// journaux, et seul le code sort. Valeurs fictives.
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

const UID = '00000000-0000-4000-8000-0000000ec001';
const EMAIL = 'olga@acme.example';
const CODE = 'codefictif0123456789abcdef0123456789abcdef';
const JWT = 'jeton.fictif.un';
const AUTH = { authorization: `Bearer ${JWT}` };

/** État du faux Supabase, remis à neuf par `reset`. */
let user: Record<string, unknown> | null;
let place: () => Response;
let link: () => Response;
let issued: () => Response;
const ok = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const linkBody = (id = UID) => ({
  id,
  email: EMAIL,
  action_link: `https://api.tutoclick.example/auth/v1/verify?token=${CODE}`,
  email_otp: '123456',
  hashed_token: CODE,
  redirect_to: '',
  verification_type: 'magiclink',
});
function reset() {
  user = { id: UID, email: EMAIL, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' };
  place = () => ok('ok');
  issued = () => ok(true);
  link = () => ok(linkBody());
  calls.length = 0;
}

const { handler, calls, env } = await loadFunction(
  () => import('./index.ts'),
  (c: Call) => {
    if (c.url.endsWith('/auth/v1/user')) return user ? ok(user) : ok({ msg: 'invalid JWT' }, 403);
    if (c.url.includes('/rpc/extension_connect_reserve')) return place();
    if (c.url.includes('/rpc/extension_connect_issued')) return issued();
    if (c.url.includes('/admin/generate_link')) return link();
    return ok({ msg: 'appel inattendu' }, 500);
  },
);
const linkCalls = () => calls.filter((c) => c.url.includes('/admin/generate_link'));

/** Lance une demande en notant tout ce qui est écrit dans les journaux. */
async function run(body: string, headers: Record<string, string> = AUTH) {
  const logs: string[] = [];
  const names = ['log', 'info', 'warn', 'error', 'debug'] as const;
  const saved = names.map((n) => console[n]);
  names.forEach((n) => (console[n] = (...a: unknown[]) => void logs.push(a.map(String).join(' '))));
  try {
    const r = await handler(post(body, headers));
    return { r, text: await r.text(), logs };
  } finally {
    names.forEach((n, i) => (console[n] = saved[i]));
  }
}

edgeTest('Personne connectée : un code, et rien d’autre, pour l’adresse du jeton', async () => {
  for (const body of ['', '{}']) {
    reset();
    const { r, text, logs } = await run(body);
    assertEquals(r.status, 200);
    assertEquals(JSON.parse(text), { code: CODE });
    assertEquals(r.headers.get('cache-control'), 'no-store');
    assertEquals(calls.find((c) => c.url.endsWith('/auth/v1/user'))?.auth, `Bearer ${JWT}`);
    assertEquals(linkCalls().length, 1);
    const sent = JSON.parse(linkCalls()[0].body);
    assertEquals([sent.type, sent.email], ['magiclink', EMAIL]);
    assertEquals(logs, []);
    // Seule l'empreinte du code est gardée en base
    const kept = calls.find((c) => c.url.includes('/rpc/extension_connect_issued'))!;
    assertEquals(kept.body.includes(CODE), false);
    assertMatch(JSON.parse(kept.body).p_digest, /^[0-9a-f]{64}$/);
    // Aucun envoi d'e-mail : seuls ces quatre appels sont faits
    assertEquals(calls.length, 4);
  }
});

edgeTest('Adresse, ou quoi que ce soit, dans le corps : 400, sans aucun appel', async () => {
  for (const body of [
    '{"email":"victime@acme.example"}',
    `{"email":"${EMAIL}"}`,
    '{"user_id":"x"}',
    '["victime@acme.example"]',
    '"victime@acme.example"',
    'null',
    '{pas du json',
  ]) {
    reset();
    const { r, text, logs } = await run(body);
    assertEquals(r.status, 400, body);
    assertEquals(JSON.parse(text), { error: 'BAD_REQUEST' });
    assertEquals(calls.length, 0);
    assertEquals(logs, []);
  }
});

edgeTest('Sans jeton, ou jeton refusé par Auth : 401, aucun code', async () => {
  reset();
  assertEquals((await run('', {})).r.status, 401);
  assertEquals((await run('', { authorization: 'Bearer ' })).r.status, 401);
  assertEquals(calls.length, 0);
  user = null;
  assertEquals((await run('')).r.status, 401);
  assertEquals(linkCalls().length, 0);
});

edgeTest('Compte visiteur ou sans adresse : 403, aucune place prise', async () => {
  for (const patch of [{ app_metadata: { kind: 'visitor' } }, { email: '' }]) {
    reset();
    user = { ...user, ...patch };
    const { r, text } = await run('');
    assertEquals(r.status, 403);
    assertEquals(JSON.parse(text), { error: 'VISITOR' });
    assertEquals(calls.length, 1);
  }
});

edgeTest(
  'Plafond de 5 par heure : 429, aucun code ; la réservation porte sur la personne du jeton',
  async () => {
    reset();
    place = () => ok('limit');
    const { r, text } = await run('');
    assertEquals(r.status, 429);
    assertEquals(JSON.parse(text), { error: 'RATE_LIMIT' });
    assertEquals(linkCalls().length, 0);
    const rpc = calls.find((c) => c.url.includes('/rpc/extension_connect_reserve'))!;
    assertEquals(JSON.parse(rpc.body), { p_user: UID, p_ttl: 3600 });
  },
);

edgeTest('Durée des liens : réglage AUTH_LINK_TTL_SECONDS ; illisible, la plus longue d’Auth', async () => {
  const sent: [string, number][] = [
    ['7200', 7200],
    ['', 3600],
    ['une heure', 86_400],
    ['0', 86_400],
    ['999999', 86_400],
  ];
  for (const [value, ttl] of sent) {
    reset();
    env.AUTH_LINK_TTL_SECONDS = value;
    assertEquals((await run('')).r.status, 200);
    const rpc = calls.find((c) => c.url.includes('/rpc/extension_connect_reserve'))!;
    assertEquals(JSON.parse(rpc.body).p_ttl, ttl, value);
  }
  delete env.AUTH_LINK_TTL_SECONDS;
});

edgeTest('Lien d’Auth en attente : 409, aucun code créé (le lien reçu n’est pas annulé)', async () => {
  reset();
  place = () => ok('pending');
  const { r, text } = await run('');
  assertEquals(r.status, 409);
  assertEquals(JSON.parse(text), { error: 'LINK_PENDING' });
  assertEquals(linkCalls().length, 0);
});

edgeTest('Base muette, table d’Auth illisible ou réponse inconnue : 500, aucun code', async () => {
  for (const bad of [
    () => ok({ message: `colonne absente pour ${EMAIL}`, code: '42703' }, 400),
    () => ok(null),
    () => ok(true),
    () => ok('autre'),
  ]) {
    reset();
    place = bad;
    const { r, logs } = await run('');
    assertEquals(r.status, 500);
    assertEquals(linkCalls().length, 0);
    assertEquals(logs.join().includes(EMAIL), false);
  }
});

edgeTest('Empreinte non gardée : 500, le code n’est pas rendu', async () => {
  reset();
  issued = () => ok(false);
  const { r, text } = await run('');
  assertEquals(r.status, 500);
  assertEquals(text.includes(CODE), false);
});

edgeTest(
  'Refus d’Auth, ou code d’un autre compte : 500, ni code ni adresse rendus ou journalisés',
  async () => {
    for (const bad of [
      () => ok({ msg: `refus pour ${EMAIL}` }, 422),
      () => ok(linkBody('00000000-0000-4000-8000-0000000ec002')),
    ]) {
      reset();
      link = bad;
      const { r, text, logs } = await run('');
      assertEquals(r.status, 500);
      assertEquals(JSON.parse(text), { error: 'SERVER' });
      assert(!`${text}${logs.join()}`.includes(EMAIL) && !`${text}${logs.join()}`.includes(CODE));
    }
  },
);

edgeTest('OPTIONS 204, autre méthode 405, corps trop long 413', async () => {
  reset();
  assertEquals((await handler(new Request('https://x.example/', { method: 'OPTIONS' }))).status, 204);
  const get = await handler(new Request('https://x.example/', { method: 'GET' }));
  assertEquals(get.status, 405);
  await get.body?.cancel();
  assertEquals((await run('{}', { ...AUTH, 'content-length': '5000' })).r.status, 413);
  assertEquals(calls.length, 0);
});
