// Edge Function `track` : ingestion des événements du player.
// Déployée sans vérification JWT (verify_jwt = false) : appelée par des visiteurs anonymes,
// y compris via navigator.sendBeacon (corps text/plain, sans en-têtes).
// La validation métier (démo publiée, version, types d'événements) est faite par la RPC SQL track_events.
// La logique (plafond par IP, taille, forme du lot, pays) est dans logic.ts, testée par logic_test.ts.
import { serverClient } from '../_shared/serverClient.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { handle, rateLimiter } from './logic.ts';

const supabase = serverClient();

const rateLimited = rateLimiter();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  const r = await handle(req, {
    rateLimited,
    async insert(batch) {
      const { data, error } = await supabase.rpc('track_events', { p_batch: batch });
      return { data, error: !!error };
    },
  });
  return json(r.status, r.body);
});
