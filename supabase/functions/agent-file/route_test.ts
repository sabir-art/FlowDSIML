// AGENT-01 §4.1 (c) : route de la fonction agent-file avec un client Supabase factice (aucun réseau, aucune donnée
// réelle) : droits, réglage d'espace, contrôles refaits par le serveur, masquage, effacement à la fermeture.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { redact } from '../ai/lib.ts';
import { filesAllowed, fileRoute } from './route.ts';

const WS = '00000000-0000-4000-8000-0000000000a1';
const DEMO = '00000000-0000-4000-8000-0000000000d1';

interface Fake {
  member: boolean;
  settings: unknown;
  rows: Array<Record<string, unknown>>;
  deleted: Array<Record<string, string>>;
}
function admin(f: Fake) {
  const from = (table: string) => {
    const filters: Record<string, string> = {};
    let op: 'select' | 'delete' | 'insert' = 'select';
    let payload: Record<string, unknown> = {};
    const q = {
      select: (_c?: string, opts?: { count?: string }) => {
        if (opts?.count) return Object.assign(q, { count: f.rows.length });
        return q;
      },
      eq: (k: string, v: string) => {
        filters[k] = v;
        return q;
      },
      is: () => q,
      delete: () => {
        op = 'delete';
        return q;
      },
      insert: (p: Record<string, unknown>) => {
        op = 'insert';
        payload = p;
        return q;
      },
      maybeSingle: async () => {
        if (table === 'members') return { data: f.member ? { role: 'viewer' } : null, error: null };
        if (table === 'demos') return { data: { id: DEMO }, error: null };
        if (table === 'workspaces') return { data: { settings: f.settings }, error: null };
        return { data: null, error: null };
      },
      single: async () => {
        f.rows.push(payload);
        return { data: { id: '00000000-0000-4000-8000-00000000f001' }, error: null };
      },
      then: (ok: (v: unknown) => unknown) => {
        if (op === 'delete') f.deleted.push({ table, ...filters });
        return ok({ data: null, error: null, count: f.rows.length });
      },
    };
    return q;
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'u-1' } } }) },
    from,
    rpc: async () => ({ data: 0, error: null }),
  } as unknown as SupabaseClient;
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const fake = (p: Partial<Fake> = {}): Fake => ({
  member: true,
  settings: { ai: { enabled: true, features: {} } },
  rows: [],
  deleted: [],
  ...p,
});
const upload = (name: string, content: BlobPart, ws = WS) => {
  const fd = new FormData();
  fd.set('file', new File([content], name));
  fd.set('ws', ws);
  fd.set('demo', DEMO);
  return new Request('http://local/functions/v1/agent-file', {
    method: 'POST',
    headers: { authorization: 'Bearer jeton-fictif' },
    body: fd,
  });
};
const call = async (f: Fake, req: Request) => {
  const res = await fileRoute(req, { admin: admin(f), json, redact });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

Deno.test('agent-file : réglage d’espace, comme ai_config (activé par défaut)', () => {
  assert(filesAllowed({ ai: { enabled: true } }));
  assert(!filesAllowed({ ai: { enabled: true, features: { agentFiles: false } } }));
  assert(!filesAllowed({ ai: { enabled: false } }));
  assert(!filesAllowed({}));
});

Deno.test('agent-file : texte masqué et gardé, réponse sans contenu', async () => {
  const f = fake();
  const r = await call(f, upload('brief.txt', 'Rappeler lea.martin@acme.example demain.'));
  assertEquals(r.status, 200);
  assertEquals(r.body.kind, 'txt');
  assertEquals(r.body.masked, 1);
  assertEquals(r.body.content, undefined);
  assertEquals(f.rows.length, 1);
  assert(!String(f.rows[0]!.content).includes('lea.martin@acme.example'));
  assertEquals(f.rows[0]!.user_id, 'u-1');
});

Deno.test('agent-file : contrôles refaits par le serveur (type, PDF protégé), rien n’est gardé', async () => {
  const f = fake();
  const html = await call(f, upload('photo.png', '<!doctype html><script>alert(1)</script>'));
  assertEquals([html.status, html.body.reason], [422, 'type']);
  const svg = await call(f, upload('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'));
  assertEquals([svg.status, svg.body.reason], [422, 'type']);
  const pdf = await call(
    f,
    upload('offre.pdf', '%PDF-1.4\n2 0 obj << /Type /Page >>\n/Encrypt 3 0 R\n%%EOF\n'),
  );
  assertEquals([pdf.status, pdf.body.reason], [422, 'password']);
  assertEquals(f.rows.length, 0);
});

Deno.test('agent-file : réglage coupé, non-membre ou autre espace : refusé', async () => {
  const off = fake({ settings: { ai: { enabled: true, features: { agentFiles: false } } } });
  assertEquals((await call(off, upload('a.txt', 'x'))).body, { error: 'FILES_OFF', reason: 'off' });
  const outsider = fake({ member: false });
  assertEquals((await call(outsider, upload('a.txt', 'x'))).status, 403);
  assertEquals((await call(fake(), upload('a.txt', 'x', 'pas-un-uuid'))).status, 403);
  assertEquals(off.rows.length + outsider.rows.length, 0);
});

Deno.test('agent-file : fermeture de la conversation, les fichiers de la personne sont effacés', async () => {
  const f = fake();
  const r = await call(
    f,
    new Request('http://local/functions/v1/agent-file', {
      method: 'POST',
      headers: { authorization: 'Bearer jeton-fictif', 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'clear', ws: WS, demo: DEMO }),
    }),
  );
  assertEquals(r.status, 200);
  assertEquals(f.deleted, [{ table: 'agent_files', user_id: 'u-1', demo_id: DEMO }]);
});

Deno.test('agent-file : PDF, texte extrait et masqué, nombre de pages rendu', async () => {
  const { makePdf } = await import('../_shared/ai/attachmentsPdf_test.ts');
  const f = fake();
  const pdf = makePdf(['Offre 2026', 'Ecrire a lea.martin@acme.example']);
  const r = await call(f, upload('offre-2026.pdf', pdf));
  assertEquals([r.status, r.body.kind, r.body.pages, r.body.masked], [200, 'pdf', 2, 1]);
  const content = String(f.rows[0]!.content);
  assert(content.includes('--- Page 1 ---\nOffre 2026'));
  assert(!content.includes('lea.martin@acme.example'));
});

Deno.test(
  'agent-file : images refusées pour cette mise en ligne (décision du 17/12), rien n’est gardé',
  async () => {
    const f = fake();
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    const r = await call(f, upload('capture.png', png));
    assertEquals([r.status, r.body.reason], [422, 'image']);
    assertEquals(f.rows.length, 0);
  },
);
