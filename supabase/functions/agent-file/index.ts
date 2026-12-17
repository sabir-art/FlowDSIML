// Edge Function `agent-file` (AGENT-01 §4.1 c, « Joindre un fichier ») : seule porte d'entrée des fichiers joints à
// l'Assistant. Toute la logique est dans route.ts ; ici le client de service, les en-têtes et la limite du corps.
// JWT vérifié par la plateforme (config.toml : verify_jwt = true), puis ici l'utilisateur et son appartenance.
import { serverClient } from '../_shared/serverClient.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { redact } from '../ai/lib.ts';
import { fileRoute } from './route.ts';

/** 10 Mo de fichier et l'enveloppe multipart. */
const MAX_BODY = 10 * 1024 * 1024 + 64 * 1024;
const admin = serverClient();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'METHOD' });
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY)
    return json(413, { error: 'FILE_REFUSED', reason: 'size' });
  return fileRoute(req, { admin, json, redact });
});
