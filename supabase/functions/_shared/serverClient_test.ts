// Fabrique des clients Supabase des fonctions : clés lues dans l'environnement de la fonction, en-têtes inchangés,
// et aucune minuterie laissée (les contrôles des minuteries et des ressources de Deno restent actifs ici).
import { assertEquals } from 'jsr:@std/assert@1';
import { serverClient, userClient } from './serverClient.ts';

const ENV = {
  SUPABASE_URL: 'https://api.tutoclick.example',
  SUPABASE_SERVICE_ROLE_KEY: 'cle-service-fictive',
  SUPABASE_ANON_KEY: 'cle-publique-fictive',
};

/** Environnement fictif et fetch noté le temps du test ; rend les en-têtes du premier appel. */
async function headersOf(make: () => { rpc: (fn: string) => PromiseLike<unknown> }) {
  const before = Object.fromEntries(Object.keys(ENV).map((k) => [k, Deno.env.get(k)]));
  const realFetch = globalThis.fetch;
  const seen: Array<{ url: string; apikey: string | null; authorization: string | null }> = [];
  for (const [k, v] of Object.entries(ENV)) Deno.env.set(k, v);
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    seen.push({
      url: req.url,
      apikey: req.headers.get('apikey'),
      authorization: req.headers.get('authorization'),
    });
    return Promise.resolve(new Response('null', { status: 200 }));
  };
  try {
    await make().rpc('ping');
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of Object.entries(before)) v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
  }
  return seen[0]!;
}

Deno.test('serverClient : rôle de service, sans minuterie de rafraîchissement', async () => {
  const h = await headersOf(() => serverClient());
  assertEquals(h.url, 'https://api.tutoclick.example/rest/v1/rpc/ping');
  assertEquals(h.apikey, 'cle-service-fictive');
  assertEquals(h.authorization, 'Bearer cle-service-fictive');
});

Deno.test('serverClient implicite (liens d’accès) : mêmes en-têtes', async () => {
  const h = await headersOf(() => serverClient({ implicit: true }));
  assertEquals(h.apikey, 'cle-service-fictive');
});

Deno.test('userClient : clé publique et jeton de la personne (RLS)', async () => {
  const h = await headersOf(() => userClient('Bearer jeton-fictif'));
  assertEquals(h.apikey, 'cle-publique-fictive');
  assertEquals(h.authorization, 'Bearer jeton-fictif');
});
