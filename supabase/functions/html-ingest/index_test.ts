// Envoi rejouable (r013, docs/tech/capture-en-direct.md §3) : le vrai index.ts, sans réseau ni base
// (_shared/serve_harness.ts). Un second envoi de la même page ne crée ni second fichier ni seconde étape, et ne
// touche plus rien dès que l'étape existe. Données fictives.
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { edgeTest, loadFunction, post, type Call } from '../_shared/serve_harness.ts';

const WS = '0b5c1f0e-0000-4000-8000-0000000000b1';
const DEMO = '0b5c1f0e-0000-4000-8000-0000000000d1';
const STEP = '0b5c1f0e-0000-4000-8000-0000000000e1';
const PATH = `${WS}/${DEMO}/${STEP}.html`;
const URL_PAGE = 'https://app.acme.example/fiche';

/** État simulé de la base : l'étape existe-t-elle, et la lecture répond-elle ? */
let step: 'absente' | 'presente' | 'panne' = 'absente';
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const { handler, calls } = await loadFunction(
  () => import('./index.ts'),
  (c: Call) => {
    if (c.url.includes('/auth/v1/user')) return reply({ id: '0b5c1f0e-0000-4000-8000-0000000000a1' });
    if (c.url.includes('/rest/v1/members')) return reply([{ role: 'editor' }]);
    if (c.url.includes('/rest/v1/demos')) return reply([{ id: DEMO }]);
    if (c.url.includes('/rpc/demo_visible_to')) return reply(true);
    if (c.url.includes('/rpc/html_capture_allows')) return reply('ok');
    if (c.url.includes('/rest/v1/steps'))
      return step === 'panne'
        ? reply({ message: 'panne' }, 500)
        : reply(step === 'presente' ? [{ id: STEP }] : []);
    if (c.url.includes('/rest/v1/html_page_security') && c.method === 'GET') return reply([{ path: PATH }]);
    return reply({ Key: 'x', Id: 'x' });
  },
);

const send = async (extra: Record<string, unknown>, state: typeof step = 'absente') => {
  step = state;
  const before = calls.length;
  const r = await handler(
    post(JSON.stringify({ workspaceId: WS, demoId: DEMO, ...extra }), {
      authorization: 'Bearer jeton-fictif',
    }),
  );
  const made = calls.slice(before);
  return {
    status: r.status,
    body: await r.json(),
    uploads: made.filter((c) => c.url.includes('/storage/') && c.method === 'POST'),
    reports: made.filter((c) => c.url.includes('/html_page_security') && c.method === 'POST'),
  };
};
const page = { html: '<!doctype html><html><body><p>Fiche</p></body></html>', url: URL_PAGE };
const live = { url: URL_PAGE, html: page.html, scripts: [], responses: [] };

edgeTest('stepId : le fichier porte le nom de l’étape, un second envoi le remplace', async () => {
  for (let i = 0; i < 2; i++) {
    const r = await send({ ...page, stepId: STEP.toUpperCase() });
    assertEquals([r.status, r.body.path], [200, PATH]);
    assertEquals(
      r.uploads.map((u) => [u.url.endsWith(`/object/html/${PATH}`), u.upsert]),
      [[true, 'true']],
    );
    // Le rapport d'analyse suit le nouveau contenu
    assertEquals(r.reports.length, 1);
    assertMatch(r.reports[0]!.url, /on_conflict=path/);
  }
});

edgeTest('stepId d’une étape déjà créée : 409 STEP_EXISTS, rien n’est écrit', async () => {
  const r = await send({ ...page, stepId: STEP }, 'presente');
  assertEquals([r.status, r.body], [409, { error: 'STEP_EXISTS' }]);
  assertEquals([r.uploads.length, r.reports.length], [0, 0]);
});

edgeTest('Lecture des étapes en panne : refus, jamais de remplacement à l’aveugle', async () => {
  for (const body of [
    { ...page, stepId: STEP },
    { path: PATH, live },
  ]) {
    const r = await send(body, 'panne');
    assertEquals([r.status, r.body], [400, { error: 'STORAGE' }]);
    assertEquals(r.uploads.length, 0);
  }
});

edgeTest('stepId invalide : 400, rien n’est écrit', async () => {
  for (const stepId of ['../autre', '', null, 12]) {
    const r = await send({ ...page, stepId });
    assertEquals([r.status, r.body], [400, { error: 'BAD_REQUEST' }]);
    assertEquals(r.uploads.length, 0);
  }
});

edgeTest('Sans stepId (extensions déjà installées) : nom tiré au sort, sans remplacement', async () => {
  const [a, b] = [await send(page), await send(page)];
  assertEquals([a.status, b.status], [200, 200]);
  assertMatch(a.body.path, new RegExp(`^${WS}/${DEMO}/[0-9a-f-]{36}\\.html$`));
  assertEquals(a.body.path === b.body.path, false);
  assertEquals(a.uploads[0]!.upsert, 'false');
});

edgeTest('Enregistrement vivant : remplacé tant que l’étape n’existe pas, 409 ensuite', async () => {
  const ok = await send({ path: PATH, live });
  assertEquals([ok.status, ok.body.livePath], [200, PATH.replace('.html', '.json')]);
  assertEquals(ok.uploads[0]!.upsert, 'true');
  const no = await send({ path: PATH, live }, 'presente');
  assertEquals([no.status, no.body], [409, { error: 'STEP_EXISTS' }]);
  assertEquals(no.uploads.length, 0);
});
