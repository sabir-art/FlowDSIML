// Edge Function `exports` (L27 b) : fabrique par le serveur la version accessible (HTML) ou le paquet SCORM d'une démo
// publiée.
//  * POST { demo, format: 'html', images, text, texts } ou { demo, format: 'scorm', options }, avec le jeton du membre.
//  * Le ticket export_begin est demandé AU NOM DU MEMBRE (règle « Téléchargement des exports », accès au dossier,
//    publication, plafond, journal). La clé de service ne sert qu'ensuite, pour lire la version publiée et ses
//    captures, puis pour noter la ligne du journal (origine « serveur », taille, ou « Échec »).
//  * Le fichier est rendu dans la réponse (le paquet SCORM en flux) ; rien n'est stocké.
// JWT vérifié par la plateforme (config.toml : verify_jwt = true).
import { serverClient, userClient } from '../_shared/serverClient.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { exportHtml, type Deps, type Ticket } from './lib.ts';
import { exportScorm } from './scorm.ts';

const TRACK_URL = `${(Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')}/functions/v1/track`;

const admin = serverClient();

function deps(authorization: string): Deps {
  const user = userClient(authorization);
  return {
    async ticket(demo, format) {
      const { data, error } = await user.rpc('export_begin', { p_demo: demo, p_format: format });
      if (error || !data) return { ok: false, code: 'FORBIDDEN' };
      return data as Ticket;
    },
    async published(demo) {
      const { data: d } = await admin
        .from('demos')
        .select('title, current_version_id, workspace_id')
        .eq('id', demo)
        .maybeSingle();
      if (!d?.current_version_id) return null;
      const [v, ws] = await Promise.all([
        admin.from('demo_versions').select('manifest, number').eq('id', d.current_version_id).single(),
        admin.from('workspaces').select('name').eq('id', d.workspace_id).single(),
      ]);
      if (v.error || !v.data) return null;
      return {
        title: d.title,
        versionId: d.current_version_id,
        workspace: ws.data?.name ?? '',
        number: v.data.number ?? 1,
        manifest: v.data.manifest,
      };
    },
    async asset(demo, path) {
      const { data, error } = await admin.storage.from('published').download(`${demo}/${path}`);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async size(demo, path) {
      const { data, error } = await admin.storage.from('published').info(`${demo}/${path}`);
      if (error || !data) return null;
      return typeof data.size === 'number' ? data.size : null;
    },
    async head(demo, path) {
      // Demande d'une plage ; si le stockage l'ignore, la lecture s'arrête quand même après 16 octets
      const { data } = await admin.storage.from('published').createSignedUrl(`${demo}/${path}`, 60);
      if (!data?.signedUrl) return null;
      const res = await fetch(data.signedUrl, { headers: { range: 'bytes=0-15' } }).catch(() => null);
      if (!res || !res.ok || !res.body) return null;
      const reader = res.body.getReader();
      const out: number[] = [];
      while (out.length < 16) {
        const { done, value } = await reader.read();
        if (done) break;
        out.push(...value.subarray(0, 16 - out.length));
      }
      await reader.cancel().catch(() => {});
      return new Uint8Array(out);
    },
    async done(id, size) {
      await admin.from('export_log').update({ origin: 'server', size_bytes: size }).eq('id', id);
    },
    async failed(id) {
      await admin
        .from('export_log')
        .update({ result: 'failed', reason: 'failed' })
        .eq('id', id)
        .eq('result', 'ok');
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  const authorization = req.headers.get('authorization') ?? '';
  if (!/^Bearer\s+\S+/i.test(authorization))
    return new Response(JSON.stringify({ error: 'UNAUTHORIZED' }), {
      status: 401,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'BAD_REQUEST' }), {
      status: 400,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
    });
  }
  const r =
    body.format === 'scorm'
      ? await exportScorm(body, deps(authorization), TRACK_URL)
      : await exportHtml(body, deps(authorization));
  return new Response(r.body, {
    status: r.status,
    headers: {
      ...corsHeaders,
      'access-control-expose-headers':
        'content-disposition, x-export-id, x-export-size, x-export-images, x-export-images-size, x-export-version, x-export-version-id',
      ...r.headers,
    },
  });
});
