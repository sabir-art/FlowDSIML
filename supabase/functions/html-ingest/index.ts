// Edge Function `html-ingest` (A8) : seule porte d'écriture du bucket html.
//  * POST JSON { workspaceId, demoId, html } : utilisateur éditeur ou plus du workspace, démo du
//    workspace ; 10 Mo au plus, refusé avant la lecture du corps (Content-Length) puis pendant la
//    lecture ; second assainissement (lib.ts) ; dépôt sous <ws>/<démo>/<uuid>.html ; renvoie { path }.
//  * L49 P1 : { url } = adresse de la page (enregistrée ensuite dans html_meta.url). Réglage « Captures
//    HTML » de l'espace : 403 HTML_CAPTURE_DISABLED ou HTML_CAPTURE_DOMAIN ; l'hôte vient de cette adresse,
//    jamais d'un en-tête. Un déclencheur sur steps applique la même règle à l'adresse enregistrée.
//  * L49 P2 : { security } = compteurs de l'extension sur la page d'origine. Le serveur compte à nouveau
//    sur la page reçue, garde le plus grand des deux par compteur et l'enregistre dans
//    html_page_security ; un déclencheur le recopie dans steps.html_meta.security. Renvoie { path, security }.
//  * L49 P4 : liens et images vérifiés par Google Safe Browsing (safebrowsing.ts) ; un lien signalé est
//    bloqué (data-tc-ext="blocked") et compté. Ni la clé ni les adresses ne sont journalisées.
//  * Enregistrement vivant (Sandbox v2, D16) : seconde requête { workspaceId, demoId, path, live } pour une page déjà déposée
//    (path rendu par la première) : enregistrement rejouable contrôlé par live.ts, déposé dans html_live sous
//    le même nom (.json) ; D16 : pour toute capture HTML, sans réglage d'espace. Renvoie { livePath, live }.
//  * Envoi rejouable (r013, capture-en-direct.md §3) : { stepId } facultatif = étape que la page remplira, fixée par
//    l'extension à la capture ; le fichier porte ce nom. Tant que l'étape n'existe pas, un nouvel envoi remplace
//    le fichier (la personne a pu corriger un flou entre-temps) ; ensuite, 409 STEP_EXISTS et rien n'est touché.
//    Sans { stepId }, le nom est tiré au sort, comme avant.
// JWT vérifié par la plateforme (config.toml : verify_jwt = true), puis ici l'utilisateur et son rôle.
import { serverClient } from '../_shared/serverClient.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { MAX_BYTES, captureVerdict, inert, sanitizePage } from './lib.ts';
import { countSecurity, mergeSecurity, pageUrls } from './security.ts';
import { checkUrls } from './safebrowsing.ts';
import { LIVE_MAX, applyFlags, liveMeta, liveUrls, parseLive } from './live.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RANK: Record<string, number> = { viewer: 1, editor: 2, admin: 3, owner: 4 };
// Enveloppe JSON (échappements) autour de la page : marge de 25 %
const MAX_BODY = Math.ceil(MAX_BYTES * 1.25);
// Enregistrement vivant : 30 Mo au plus, même marge
const MAX_LIVE_BODY = Math.ceil(LIVE_MAX.record * 1.25);

const admin = serverClient();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'access-control-allow-methods': 'POST, OPTIONS',
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });

async function readCapped(req: Request, cap: number): Promise<string | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > cap) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.length;
  }
  return new TextDecoder().decode(all);
}

async function editorOf(req: Request, ws: string): Promise<string | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  const uid = data.user?.id;
  if (!uid) return null;
  const { data: m } = await admin
    .from('members')
    .select('role')
    .eq('workspace_id', ws)
    .eq('user_id', uid)
    .maybeSingle();
  return m && (RANK[m.role as string] ?? 0) >= RANK.editor! ? uid : null;
}

/** Démo du workspace, visible par l'utilisateur ; null si inconnue (même réponse que pour un dossier restreint). */
async function demoOk(ws: string, demo: string, uid: string): Promise<boolean> {
  const { data: d } = await admin
    .from('demos')
    .select('id')
    .eq('id', demo)
    .eq('workspace_id', ws)
    .is('deleted_at', null)
    .maybeSingle();
  if (!d) return false;
  const { data: visible } = await admin.rpc('demo_visible_to', { p_demo: demo, p_user: uid });
  return visible === true;
}

/** Une étape correspond-elle déjà ? En cas d'erreur de lecture : null, l'appelant refuse (jamais de remplacement à l'aveugle). */
async function stepExists(column: 'id' | 'html_path', value: string): Promise<boolean | null> {
  const { data, error } = await admin.from('steps').select('id').eq(column, value).limit(1);
  return error ? null : (data ?? []).length > 0;
}

/** Enregistrement rejouable d'une page déjà déposée par la première requête (D16 : toute capture HTML). */
async function ingestLive(req: Request, ws: string, demo: string, path: unknown, live: unknown) {
  if (!UUID.test(ws) || !UUID.test(demo) || typeof path !== 'string')
    return json(400, { error: 'BAD_REQUEST' });
  const m = new RegExp(`^${ws}/${demo}/([0-9a-f-]{36})\\.html$`).exec(path);
  if (!m || !UUID.test(m[1]!)) return json(400, { error: 'BAD_REQUEST' });
  const uid = await editorOf(req, ws);
  if (!uid) return json(403, { error: 'FORBIDDEN' });
  if (!(await demoOk(ws, demo, uid))) return json(404, { error: 'DEMO_NOT_FOUND' });
  // La copie inerte doit venir de html-ingest (son rapport de sécurité existe)
  const { data: sec } = await admin
    .from('html_page_security')
    .select('path')
    .eq('path', path)
    .eq('workspace_id', ws)
    .maybeSingle();
  if (!sec) return json(404, { error: 'PAGE_NOT_FOUND' });
  const taken = await stepExists('html_path', path);
  if (taken === null) return json(400, { error: 'STORAGE' });
  if (taken) return json(409, { error: 'STEP_EXISTS' });
  // Copie fixe d'un cadre du même site : même nettoyage et même contrôle que la copie de la page
  const parsed = parseLive(live, (html, url) => {
    const page = sanitizePage(html, url, new Set());
    return inert(page) ? page : null;
  });
  if ('error' in parsed) return json(parsed.error === 'TOO_BIG' ? 413 : 400, { error: parsed.error });
  // Même règle d'espace que la copie : l'hôte de l'enregistrement doit être autorisé
  const verdict = await captureVerdict(parsed.record.url, async (host) => {
    const r = await admin.rpc('html_capture_allows', { p_ws: ws, p_host: host });
    return r.error ? 'HTML_CAPTURE_DISABLED' : String(r.data);
  });
  if (verdict === 'BAD_URL') return json(400, { error: 'BAD_REQUEST' });
  if (verdict !== 'ok') return json(403, { error: verdict });
  const gsb = await checkUrls(liveUrls(parsed.record), Deno.env.get('GOOGLE_SAFE_BROWSING_API_KEY'));
  const record = applyFlags(parsed.record, gsb.flagged);
  const livePath = path.replace(/\.html$/, '.json');
  const up = await admin.storage
    .from('html_live')
    .upload(livePath, new TextEncoder().encode(JSON.stringify(record)), {
      contentType: 'application/json',
      cacheControl: '31536000',
      upsert: true,
    });
  if (up.error) return json(400, { error: 'STORAGE' });
  return json(200, { livePath, live: liveMeta(record), safeBrowsing: gsb.status });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'METHOD' });
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > MAX_LIVE_BODY) return json(413, { error: 'TOO_BIG' });
  const raw = await readCapped(req, MAX_LIVE_BODY);
  if (raw === null) return json(413, { error: 'TOO_BIG' });
  if (!raw.includes('"live"') && raw.length > MAX_BODY) return json(413, { error: 'TOO_BIG' });
  let body: {
    workspaceId?: unknown;
    demoId?: unknown;
    stepId?: unknown;
    html?: unknown;
    url?: unknown;
    security?: unknown;
    path?: unknown;
    live?: unknown;
  };
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'BAD_REQUEST' });
  }
  const ws = String(body.workspaceId ?? '');
  const demo = String(body.demoId ?? '');
  if (body.live !== undefined) return ingestLive(req, ws, demo, body.path, body.live);
  if (!UUID.test(ws) || !UUID.test(demo) || typeof body.html !== 'string' || !body.html)
    return json(400, { error: 'BAD_REQUEST' });
  if (body.stepId !== undefined && (typeof body.stepId !== 'string' || !UUID.test(body.stepId)))
    return json(400, { error: 'BAD_REQUEST' });
  const stepId = body.stepId?.toLowerCase();
  if (new TextEncoder().encode(body.html).length > MAX_BYTES) return json(413, { error: 'TOO_BIG' });
  const uid = await editorOf(req, ws);
  if (!uid) return json(403, { error: 'FORBIDDEN' });
  // Dossier restreint : même réponse que pour une démo inconnue
  if (!(await demoOk(ws, demo, uid))) return json(404, { error: 'DEMO_NOT_FOUND' });
  if (stepId) {
    const taken = await stepExists('id', stepId);
    if (taken === null) return json(400, { error: 'STORAGE' });
    if (taken) return json(409, { error: 'STEP_EXISTS' });
  }
  const verdict = await captureVerdict(body.url, async (host) => {
    const r = await admin.rpc('html_capture_allows', { p_ws: ws, p_host: host });
    // En cas d'erreur de lecture du réglage : refus (jamais d'acceptation par défaut)
    return r.error ? 'HTML_CAPTURE_DISABLED' : String(r.data);
  });
  if (verdict === 'BAD_URL') return json(400, { error: 'BAD_REQUEST' });
  if (verdict !== 'ok') return json(403, { error: verdict });

  // L49 §4.1 : liens et images vérifiés par Google Safe Browsing (préfixes de hachage seulement)
  const gsb = await checkUrls(
    pageUrls(body.html, String(body.url)),
    Deno.env.get('GOOGLE_SAFE_BROWSING_API_KEY'),
  );
  const security = {
    ...mergeSecurity(countSecurity(body.html, String(body.url)), body.security),
    dangerousLinks: gsb.flagged.size,
    blocked: [...gsb.flagged].slice(0, 300),
    safeBrowsing: gsb.status,
    analyzedAt: new Date().toISOString(),
  };
  const page = sanitizePage(body.html, String(body.url), gsb.flagged);
  if (!inert(page)) return json(422, { error: 'NOT_INERT' });
  const bytes = new TextEncoder().encode(page);
  if (bytes.length > MAX_BYTES) return json(413, { error: 'TOO_BIG' });
  const path = `${ws}/${demo}/${stepId ?? crypto.randomUUID()}.html`;
  const up = await admin.storage.from('html').upload(path, bytes, {
    contentType: 'text/html',
    cacheControl: '31536000',
    upsert: !!stepId,
  });
  if (up.error) return json(400, { error: 'STORAGE' });
  const rec = await admin
    .from('html_page_security')
    .upsert({ path, workspace_id: ws, security }, { onConflict: 'path' });
  if (rec.error) {
    await admin.storage.from('html').remove([path]);
    return json(400, { error: 'STORAGE' });
  }
  return json(200, { path, security });
});
