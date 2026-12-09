// `api` est déployée sans vérification de jeton par la plateforme : l'appelant présente une clé d'accès
// (Authorization: Bearer tc_…) que la base vérifie par son condensé. Ces tests chargent son vrai index.ts, sans
// réseau ni base (_shared/serve_harness.ts), et fixent : la clé n'est jamais transmise en clair, l'espace vient
// de la clé (jamais de la requête), le chemin est lu après le nom de la fonction, et une panne de la base rend
// une erreur 500 sans aucun détail interne.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, type Call } from '../_shared/serve_harness.ts';

/** Clés fictives au format des clés d'accès (tc_ et 48 caractères hexadécimaux). */
const KEY = `tc_${'0a1b2c3d'.repeat(6)}`;
const UNKNOWN = `tc_${'f'.repeat(48)}`;
const WS = '0b5c1f0e-0000-4000-8000-0000000000aa';
const OTHER_WS = '0b5c1f0e-0000-4000-8000-0000000000bb';
const hex = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
const HASH = await hex(KEY);

let dbDown = false;
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function respond(c: Call): Response {
  if (c.url.includes('/rpc/api_key_use'))
    return JSON.parse(c.body).p_hash === HASH
      ? reply(200, { ok: true, workspace_id: WS, scopes: ['demos', 'stats', 'leads'] })
      : reply(200, { ok: false, reason: 'invalid' });
  if (c.url.includes('/rpc/api_demos'))
    return dbDown
      ? reply(500, { code: 'XX000', message: 'détail interne : connexion à db-interne:5432 perdue' })
      : reply(200, []);
  return reply(200, null);
}
const { handler, calls } = await loadFunction(() => import('./index.ts'), respond);
const get = (path: string, authorization?: string, method = 'GET') =>
  handler(
    new Request(`https://api.tutoclick.example/functions/v1/api${path}`, {
      method,
      headers: authorization ? { authorization } : {},
    }),
  );
const rpcs = (from: number) => calls.slice(from).map((c) => c.url.split('/rpc/')[1] ?? c.url);

edgeTest('Lecture seule : une autre méthode que GET est refusée (405), sans appel à la base', async () => {
  const n = calls.length;
  const r = await get('/v1/demos', `Bearer ${KEY}`, 'POST');
  assertEquals(r.status, 405);
  assertEquals(r.headers.get('allow'), 'GET');
  await r.body?.cancel();
  assertEquals(calls.length, n);
});

edgeTest('Sans clé : 401 avec WWW-Authenticate, sans appel à la base', async () => {
  const n = calls.length;
  // Format de clé invalide compris : refusé avant toute vérification en base
  for (const a of [undefined, 'Basic dXNlcjpwYXNz', 'Bearer ', 'Bearer tc_trop_court']) {
    const r = await get('/v1/demos', a);
    assertEquals(r.status, 401);
    assertEquals(r.headers.get('www-authenticate'), 'Bearer');
    await r.body?.cancel();
  }
  assertEquals(calls.length, n);
});

edgeTest('La clé n’est transmise à la base que par son condensé SHA-256, jamais en clair', async () => {
  const n = calls.length;
  const r = await get('/v1/demos', `Bearer ${KEY}`);
  assertEquals(r.status, 200);
  await r.body?.cancel();
  const sent = calls.slice(n);
  assertEquals(JSON.parse(sent[0]!.body), { p_hash: HASH });
  assert(!JSON.stringify(sent).includes(KEY), 'clé transmise en clair');
});

edgeTest('Clé inconnue : 401, aucune donnée lue', async () => {
  const n = calls.length;
  const r = await get('/v1/demos', `Bearer ${UNKNOWN}`);
  assertEquals(r.status, 401);
  await r.body?.cancel();
  assertEquals(rpcs(n), ['api_key_use']);
});

edgeTest('L’espace lu est celui de la clé : un espace demandé dans la requête est ignoré', async () => {
  const n = calls.length;
  const r = await get(`/v1/demos?workspace=${OTHER_WS}&workspace_id=${OTHER_WS}`, `Bearer ${KEY}`);
  assertEquals(r.status, 200);
  await r.body?.cancel();
  const demos = calls.slice(n).find((c) => c.url.includes('/rpc/api_demos'))!;
  assertEquals(JSON.parse(demos.body), { p_workspace: WS });
});

edgeTest('Chemin lu après le nom de la fonction : barre finale tolérée, autre nom refusé (404)', async () => {
  const ok = await get('/v1/demos/', `Bearer ${KEY}`);
  assertEquals(ok.status, 200);
  await ok.body?.cancel();
  const r = await handler(
    new Request('https://api.tutoclick.example/functions/v1/apix/v1/demos', {
      headers: { authorization: `Bearer ${KEY}` },
    }),
  );
  assertEquals(r.status, 404);
  await r.body?.cancel();
});

edgeTest('Base en panne : 500 générique, sans détail interne, non mis en cache', async () => {
  dbDown = true;
  try {
    const r = await get('/v1/demos', `Bearer ${KEY}`);
    assertEquals(r.status, 500);
    assertEquals(r.headers.get('cache-control'), 'no-store');
    const text = await r.text();
    assertEquals(JSON.parse(text), { error: { code: 'server_error', message: 'Unexpected error.' } });
    assert(!text.includes('db-interne') && !text.includes(KEY), 'détail interne ou clé dans la réponse');
  } finally {
    dbDown = false;
  }
});
