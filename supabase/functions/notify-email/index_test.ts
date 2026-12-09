// `notify-email` est déployée sans vérification de jeton par la plateforme (désinscription à un clic depuis un
// client de messagerie). Ces tests chargent son vrai index.ts, sans réseau ni base (_shared/serve_harness.ts),
// et fixent le branchement de ses portes : secret partagé de la tâche (absent : aucune tâche), désinscription
// à un clic, corps trop long, et le journal de l'option « Bientôt », qui ne nomme que les réglages absents.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

const SECRET = 'secret-fictif-des-taches';
const TOKEN = 'ab'.repeat(24);
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** Aucune notification en attente : la tâche ne réserve rien à envoyer, aucun e-mail ne part. */
const respond = (c: Call) =>
  c.url.includes('/rpc/email_unsubscribe')
    ? reply(200, true)
    : c.url.includes('/rpc/')
      ? reply(200, [])
      : reply(200, {});
const { handler, calls, env } = await loadFunction(() => import('./index.ts'), respond, {
  WEBHOOKS_DISPATCH_SECRET: SECRET,
  BREVO_API_KEY: 'cle-brevo-fictive',
  EMAIL_FROM: 'TutoClick <notifications@tutoclick.example>',
  APP_URL: 'https://app.tutoclick.example',
});
const rpcs = (from: number) => calls.slice(from).map((c) => c.url.split('/rpc/')[1] ?? c.url);
const run = async (authorization?: string) => {
  const r = await handler(post(JSON.stringify({ action: 'run' }), authorization ? { authorization } : {}));
  return { status: r.status, body: await r.json() };
};

edgeTest('Autre méthode que POST : 405 ; corps trop long : 413 ; aucun appel', async () => {
  const n = calls.length;
  const g = await handler(new Request('https://x.example/', { method: 'GET' }));
  assertEquals(g.status, 405);
  await g.body?.cancel();
  const big = await handler(post(JSON.stringify({ action: 'run', pad: 'x'.repeat(3000) })));
  assertEquals(big.status, 413);
  await big.body?.cancel();
  assertEquals(calls.length, n);
});

edgeTest('Tâche : sans secret, ou avec un secret faux, 401 et rien n’est réservé', async () => {
  const n = calls.length;
  for (const a of [undefined, 'Bearer ', `Bearer ${SECRET}x`, `Bearer ${SECRET.slice(1)}`]) {
    assertEquals((await run(a)).status, 401);
  }
  assertEquals(calls.length, n);
});

edgeTest('Tâche : secret non configuré, aucun texte ne la lance', async () => {
  env.WEBHOOKS_DISPATCH_SECRET = '';
  try {
    const n = calls.length;
    assertEquals((await run(`Bearer ${SECRET}`)).status, 401);
    assertEquals((await run('Bearer ')).status, 401);
    assertEquals(calls.length, n);
  } finally {
    env.WEBHOOKS_DISPATCH_SECRET = SECRET;
  }
});

edgeTest('Tâche : bon secret, les résumés dus sont réservés (aucun ici, rien ne part)', async () => {
  const n = calls.length;
  assertEquals(await run(`Bearer ${SECRET}`), { status: 200, body: { sent: 0, failed: 0 } });
  assertEquals(rpcs(n), ['digest_claim']);
});

edgeTest(
  'Désinscription à un clic : corps de formulaire (pas du JSON), jeton lu dans l’adresse',
  async () => {
    const n = calls.length;
    const r = await handler(
      new Request(`https://x.example/functions/v1/notify-email?u=${TOKEN}`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      }),
    );
    assertEquals(await r.json(), { ok: true });
    assertEquals(rpcs(n), ['email_unsubscribe']);
    assertEquals(JSON.parse(calls.at(-1)!.body), { p_token: TOKEN });
    // Jeton mal formé : refusé sans interroger la base
    const m = calls.length;
    const bad = await handler(new Request('https://x.example/?u=pas-un-jeton', { method: 'POST', body: '' }));
    assertEquals(await bad.json(), { ok: false });
    assertEquals(calls.length, m);
  },
);

edgeTest('Option « Bientôt » : le journal nomme le réglage absent, jamais une valeur', async () => {
  const warn = console.warn;
  const logged: string[] = [];
  console.warn = (...a: unknown[]) => void logged.push(a.join(' '));
  delete env.EMAIL_FROM;
  try {
    const r = await handler(post(JSON.stringify({ action: 'status' })));
    assertEquals(await r.json(), { available: false });
  } finally {
    console.warn = warn;
    env.EMAIL_FROM = 'TutoClick <notifications@tutoclick.example>';
  }
  assertEquals(logged.length, 1);
  assert(logged[0]!.includes('EMAIL_FROM'), logged[0]);
  assert(
    !/cle-brevo-fictive|app\.tutoclick|secret-fictif/.test(logged[0]!),
    `valeur journalisée : ${logged[0]}`,
  );
});
