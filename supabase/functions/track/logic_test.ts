// `track` est déployée sans vérification de jeton (visiteurs anonymes) : ces tests fixent ce qu'elle refuse.
import { assertEquals } from 'jsr:@std/assert@1';
import { clientIp, handle, MAX_BODY, RATE_MAX, RATE_WINDOW_MS, rateLimiter, type Deps } from './logic.ts';

const req = (body: string, init: { method?: string; headers?: Record<string, string> } = {}) => ({
  method: init.method ?? 'POST',
  headers: new Headers(init.headers ?? {}),
  text: () => Promise.resolve(body),
});
const deps = (over: Partial<Deps> = {}) => {
  const seen: Record<string, unknown>[] = [];
  const d: Deps = {
    rateLimited: () => false,
    insert: (batch) => {
      seen.push(batch);
      return Promise.resolve({ data: 2, error: false });
    },
    ...over,
  };
  return { d, seen };
};
const lot = JSON.stringify({ demoId: 'd', events: [{ t: 'step_view' }] });

Deno.test('lot valide : transmis à la base, nombre d’événements insérés rendu', async () => {
  const { d, seen } = deps();
  assertEquals(await handle(req(lot), d), { status: 200, body: { inserted: 2 } });
  assertEquals(seen.length, 1);
});

Deno.test('autre méthode que POST : refusée avant toute lecture', async () => {
  const { d, seen } = deps();
  assertEquals((await handle(req(lot, { method: 'GET' }), d)).status, 405);
  assertEquals(seen.length, 0);
});

Deno.test('plafond par IP dépassé : 429, rien n’atteint la base', async () => {
  const { d, seen } = deps({ rateLimited: () => true });
  assertEquals(await handle(req(lot), d), { status: 429, body: { error: 'rate_limited' } });
  assertEquals(seen.length, 0);
});

Deno.test(
  'corps trop gros, JSON invalide, lot sans tableau « events » : refusés sans appel à la base',
  async () => {
    const { d, seen } = deps();
    assertEquals((await handle(req('x'.repeat(MAX_BODY + 1)), d)).status, 413);
    assertEquals(await handle(req('{pas du json'), d), { status: 400, body: { error: 'bad_json' } });
    assertEquals(await handle(req('null'), d), { status: 400, body: { error: 'bad_batch' } });
    assertEquals(await handle(req('{"events":"x"}'), d), { status: 400, body: { error: 'bad_batch' } });
    assertEquals(seen.length, 0);
  },
);

Deno.test('refus de la base (démo non publiée, type inconnu…) : 400 « rejected », sans détail', async () => {
  const { d } = deps({ insert: () => Promise.resolve({ data: null, error: true }) });
  assertEquals(await handle(req(lot), d), { status: 400, body: { error: 'rejected' } });
});

Deno.test('pays : celui de la plateforme remplace toujours celui du client ; sinon null', async () => {
  const withCountry = JSON.stringify({ events: [], country: 'XX' });
  const a = deps();
  await handle(req(withCountry, { headers: { 'cf-ipcountry': 'fr' } }), a.d);
  assertEquals(a.seen[0].country, 'FR');
  const b = deps();
  await handle(req(withCountry), b.d);
  assertEquals(b.seen[0].country, null);
  const c = deps();
  await handle(req(withCountry, { headers: { 'cf-ipcountry': 'T1X' } }), c.d);
  assertEquals(c.seen[0].country, null);
});

Deno.test('IP : en-tête de la plateforme d’abord, jamais la première valeur de x-forwarded-for', () => {
  assertEquals(
    clientIp(new Headers({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' })),
    '203.0.113.7',
  );
  assertEquals(clientIp(new Headers({ 'x-real-ip': '203.0.113.8' })), '203.0.113.8');
  assertEquals(clientIp(new Headers({ 'x-forwarded-for': '198.51.100.1, 203.0.113.9' })), '203.0.113.9');
  assertEquals(clientIp(new Headers()), 'unknown');
});

Deno.test('plafond : RATE_MAX lots par minute et par IP, puis remise à zéro', () => {
  let t = 1_000;
  const limited = rateLimiter(() => t);
  for (let i = 0; i < RATE_MAX; i++) assertEquals(limited('203.0.113.7'), false);
  assertEquals(limited('203.0.113.7'), true);
  assertEquals(limited('203.0.113.8'), false);
  t += RATE_WINDOW_MS + 1;
  assertEquals(limited('203.0.113.7'), false);
});
