// r103 : appels sortants protégés (SSRF). Aucune connexion extérieure : résolveur simulé, envoi simulé ou
// transport épinglé réel vers un faux serveur local (127.0.0.1).
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { SafeFetchError, checkUrl, isPrivateIp, safeFetch, type Resolver } from './safeFetch.ts';
import { pinnedFetch, type Dial } from './pinnedFetch.ts';

const code = (f: () => unknown) => {
  try {
    f();
    return 'ok';
  } catch (e) {
    return e instanceof SafeFetchError ? e.code : String(e);
  }
};

Deno.test('safeFetch : adresses IP privées, de bouclage, lien-local, réservées ; publiques acceptées', () => {
  for (const ip of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    'fc00::abcd',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::a9fe:a9fe',
    '[::1]',
  ])
    assertEquals(isPrivateIp(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])
    assertEquals(isPrivateIp(ip), false, ip);
  assertEquals(isPrivateIp('api.example.com'), null);
});

Deno.test(
  'safeFetch : forme de l’adresse (https, port 443, sans identifiants, noms internes refusés)',
  () => {
    assertEquals(
      code(() => checkUrl('https://api.example.com/v1')),
      'ok',
    );
    assertEquals(
      code(() => checkUrl('https://api.example.com:443/v1')),
      'ok',
    );
    assertEquals(
      code(() => checkUrl('http://api.example.com/v1')),
      'NOT_HTTPS',
    );
    assertEquals(
      code(() => checkUrl('ftp://api.example.com')),
      'NOT_HTTPS',
    );
    assertEquals(
      code(() => checkUrl('file:///etc/passwd')),
      'NOT_HTTPS',
    );
    assertEquals(
      code(() => checkUrl('https://api.example.com:8443')),
      'BAD_PORT',
    );
    assertEquals(
      code(() => checkUrl('https://user:pw@api.example.com')),
      'CREDENTIALS',
    );
    assertEquals(
      code(() => checkUrl('pas une adresse')),
      'BAD_URL',
    );
    for (const h of [
      'localhost',
      'app.localhost',
      'intranet',
      'db.internal',
      'nas.local',
      'srv.corp',
      'x.home.arpa',
    ])
      assertEquals(
        code(() => checkUrl(`https://${h}/v1`)),
        'INTERNAL_HOST',
        h,
      );
    for (const h of [
      '127.0.0.1',
      '[::1]',
      '169.254.169.254',
      '2130706433',
      '0x7f000001',
      '0177.0.0.1',
      '10.0.0.1',
    ])
      assertEquals(
        code(() => checkUrl(`https://${h}/v1`)),
        'PRIVATE_ADDRESS',
        h,
      );
  },
);

const resolverOf =
  (map: Record<string, string[]>): Resolver =>
  (h) =>
    Promise.resolve(map[h] ?? []);
const reply = (status: number, body = '', headers: Record<string, string> = {}) =>
  new Response(body, { status, headers });

Deno.test('safeFetch : nom résolu vers une adresse privée refusé (DNS), nom introuvable refusé', async () => {
  const send = () => Promise.resolve(reply(200, '{}'));
  const e1 = await assertRejects(
    () =>
      safeFetch(
        'https://evil.example.com/v1',
        {},
        {
          resolve: resolverOf({ 'evil.example.com': ['93.184.216.34', '127.0.0.1'] }),
          send,
        },
      ),
    SafeFetchError,
  );
  assertEquals(e1.code, 'PRIVATE_ADDRESS');
  const e2 = await assertRejects(
    () => safeFetch('https://nowhere.example.com/v1', {}, { resolve: resolverOf({}), send }),
    SafeFetchError,
  );
  assertEquals(e2.code, 'DNS');
});

Deno.test(
  'safeFetch : chaque redirection est revérifiée ; la clé ne suit pas vers un autre hôte',
  async () => {
    const resolve = resolverOf({
      'api.example.com': ['93.184.216.34'],
      'cdn.example.net': ['93.184.216.35'],
    });
    // Redirection vers une adresse interne : refusée
    const e = await assertRejects(
      () =>
        safeFetch(
          'https://api.example.com/v1/models',
          {},
          {
            resolve,
            send: () => Promise.resolve(reply(302, '', { location: 'http://169.254.169.254/latest' })),
          },
        ),
      SafeFetchError,
    );
    assertEquals(e.code, 'NOT_HTTPS');
    // Redirection vers un autre hôte public : suivie, sans l'en-tête Authorization
    const seen: Array<{ url: string; auth: string | null; ip: string }> = [];
    const r = await safeFetch(
      'https://api.example.com/v1/models',
      { headers: { authorization: 'Bearer sk-fictive' } },
      {
        resolve,
        send: (url, init, ip) => {
          seen.push({ url: String(url), auth: new Headers(init?.headers).get('authorization'), ip });
          return Promise.resolve(
            seen.length === 1
              ? reply(301, '', { location: 'https://cdn.example.net/models' })
              : reply(200, '{"data":[]}'),
          );
        },
      },
    );
    assert(r.ok && r.text === '{"data":[]}');
    assertEquals(seen[0]!.auth, 'Bearer sk-fictive');
    // Chaque saut part vers l'adresse vérifiée de son propre nom
    assertEquals(seen[0]!.ip, '93.184.216.34');
    assertEquals(seen[1], { url: 'https://cdn.example.net/models', auth: null, ip: '93.184.216.35' });
    // Boucle de redirections : arrêtée
    const e3 = await assertRejects(
      () =>
        safeFetch(
          'https://api.example.com/a',
          {},
          {
            resolve,
            send: () => Promise.resolve(reply(302, '', { location: 'https://api.example.com/a' })),
          },
        ),
      SafeFetchError,
    );
    assertEquals(e3.code, 'TOO_MANY_REDIRECTS');
  },
);

Deno.test('safeFetch : délai et taille de la réponse bornés', async () => {
  const resolve = resolverOf({ 'api.example.com': ['93.184.216.34'] });
  const big = await assertRejects(
    () =>
      safeFetch(
        'https://api.example.com/v1',
        {},
        {
          resolve,
          maxBytes: 100,
          send: () => Promise.resolve(reply(200, 'x'.repeat(1000))),
        },
      ),
    SafeFetchError,
  );
  assertEquals(big.code, 'TOO_LARGE');
  const slow = await assertRejects(
    () =>
      safeFetch(
        'https://api.example.com/v1',
        {},
        {
          resolve,
          timeoutMs: 50,
          send: (_u, init) =>
            new Promise((_res, rej) =>
              init?.signal?.addEventListener('abort', () => rej(new Error('abort'))),
            ),
        },
      ),
    SafeFetchError,
  );
  assertEquals(slow.code, 'TIMEOUT');
});

Deno.test(
  "safeFetch épinglé : la connexion part vers l'adresse vérifiée, le nom n'est pas résolu une seconde fois",
  async () => {
    // Faux serveur local : le transport réel (pinnedFetch) s'y connecte quelle que soit l'adresse demandée
    const l = Deno.listen({ hostname: '127.0.0.1', port: 0 });
    const port = (l.addr as Deno.NetAddr).port;
    let request = '';
    const served = (async () => {
      const c = await l.accept();
      const buf = new Uint8Array(65536);
      const n = await c.read(buf);
      request = new TextDecoder().decode(buf.subarray(0, n ?? 0));
      await c.write(
        new TextEncoder().encode(
          'HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: 11\r\n\r\n{"data":[]}',
        ),
      );
      c.close();
      l.close();
    })();
    const dialed: Array<{ ip: string; port: number; host: string }> = [];
    const dial: Dial = (ip, p, host) => {
      dialed.push({ ip, port: p, host });
      return Deno.connect({ hostname: '127.0.0.1', port });
    };
    let lookups = 0;
    const resolve: Resolver = (h) => {
      lookups++;
      return Promise.resolve(h === 'api.example.com' ? ['93.184.216.34'] : []);
    };
    const r = await safeFetch(
      'https://api.example.com/v1/models',
      { headers: { authorization: 'Bearer sk-fictive' } },
      { resolve, send: pinnedFetch(1000, dial) },
    );
    await served;
    assert(r.ok && r.text === '{"data":[]}');
    assertEquals(dialed, [{ ip: '93.184.216.34', port: 443, host: 'api.example.com' }]);
    assertEquals(lookups, 1);
    assert(request.startsWith('GET /v1/models HTTP/1.1\r\n'));
    assert(/\r\nhost: api\.example\.com\r\n/.test(request));
  },
);

Deno.test('safeFetch épinglé : réponse plus longue que la limite refusée, pas tronquée', async () => {
  const l = Deno.listen({ hostname: '127.0.0.1', port: 0 });
  const port = (l.addr as Deno.NetAddr).port;
  const served = (async () => {
    const c = await l.accept();
    await c.read(new Uint8Array(65536));
    try {
      await c.write(
        new TextEncoder().encode(`HTTP/1.1 200 OK\r\ncontent-length: 500\r\n\r\n${'x'.repeat(500)}`),
      );
      c.close();
    } catch {
      /* fermée par le client une fois la limite atteinte */
    }
    l.close();
  })();
  const e = await assertRejects(
    () =>
      safeFetch(
        'https://api.example.com/v1',
        {},
        {
          resolve: resolverOf({ 'api.example.com': ['93.184.216.34'] }),
          maxBytes: 100,
          send: pinnedFetch(101, () => Deno.connect({ hostname: '127.0.0.1', port })),
        },
      ),
    SafeFetchError,
  );
  await served;
  assertEquals(e.code, 'TOO_LARGE');
});

Deno.test("safeFetch : IPv6 qui embarquent une IPv4 (6to4, Teredo) jugées comme l'IPv4 incluse", () => {
  // 6to4 : 2002:7f00:0001:: = 127.0.0.1 ; 2002:c0a8:0101:: = 192.168.1.1 ; 2002:5db8:d822:: = 93.184.216.34
  assertEquals(isPrivateIp('2002:7f00:1::'), true);
  assertEquals(isPrivateIp('2002:c0a8:101::1'), true);
  assertEquals(isPrivateIp('2002:a9fe:a9fe::'), true); // 169.254.169.254
  assertEquals(isPrivateIp('2002:5db8:d822::1'), false);
  // Teredo : IPv4 client = 32 derniers bits XOR 0xffffffff
  assertEquals(isPrivateIp('2001:0:4136:e378:8000:63bf:80ff:fffe'), true); // 127.0.0.1
  assertEquals(isPrivateIp('2001:0:4136:e378:8000:63bf:3f57:fefd'), true); // 192.168.1.2
  assertEquals(isPrivateIp('2001:0:4136:e378:8000:63bf:a247:27dd'), false); // 93.184.216.34
  assertEquals(
    code(() => checkUrl('https://[2002:7f00:1::]/v1')),
    'PRIVATE_ADDRESS',
  );
});

Deno.test('safeFetch : 303, ou 301/302 après un POST, passe en GET sans corps', async () => {
  const resolve = resolverOf({ 'api.example.com': ['93.184.216.34'] });
  for (const [status, method, want] of [
    [303, 'POST', 'GET'],
    [303, 'PUT', 'GET'],
    [302, 'POST', 'GET'],
    [301, 'POST', 'GET'],
    [307, 'POST', 'POST'],
  ] as const) {
    const seen: Array<{ method?: string; body?: unknown; type: string | null }> = [];
    await safeFetch(
      'https://api.example.com/a',
      { method, body: '{"secret":1}', headers: { 'content-type': 'application/json' } },
      {
        resolve,
        send: (_u, init) => {
          seen.push({
            method: init.method,
            body: init.body,
            type: new Headers(init.headers).get('content-type'),
          });
          return Promise.resolve(
            seen.length === 1
              ? reply(status, '', { location: 'https://api.example.com/b' })
              : reply(200, 'ok'),
          );
        },
      },
    );
    assertEquals(seen[1]!.method, want, `${status} ${method}`);
    if (want === 'GET')
      assertEquals([seen[1]!.body, seen[1]!.type], [undefined, null], `${status} ${method}`);
    else assertEquals(seen[1]!.body, '{"secret":1}');
  }
});
