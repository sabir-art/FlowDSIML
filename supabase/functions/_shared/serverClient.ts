// Clients Supabase des fonctions Edge : un seul endroit pour leurs options (dettes.md, 09/12).
// Côté serveur, aucune session : ni persistance, ni rafraîchissement automatique. auth-js lancerait sinon, à la
// création du client, une minuterie de rafraîchissement inutile (et prise pour une fuite par les tests Deno).
// La clé service_role est lue dans l'environnement de la fonction, ici seulement, et ne sort jamais de la fonction.
// Garde : `scripts/check-edge-clients.mjs` refuse un createClient direct hors de ce fichier.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SERVER_AUTH = { persistSession: false, autoRefreshToken: false } as const;

/**
 * Client au rôle de service. `implicit` : flux des liens d'accès générés par Auth (access-email, invite-email),
 * inchangé.
 */
export function serverClient(opts: { implicit?: boolean } = {}): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { ...SERVER_AUTH, ...(opts.implicit ? { flowType: 'implicit' as const } : {}) },
  });
}

/** Client au nom de l'utilisateur (clé publique et son jeton) : la RLS s'applique. */
export function userClient(authorization: string): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: SERVER_AUTH,
    global: { headers: { authorization } },
  });
}
