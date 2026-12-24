// Edge Function `extension-connect` : code de connexion à usage unique pour l'extension, demandé par la page
// /extension/connexion de l'app après « Autoriser ». Toute la logique est dans route.ts ; ici le client de service.
// JWT vérifié par la plateforme (config.toml : verify_jwt = true), puis ici par Auth (session encore ouverte).
import { serverClient } from '../_shared/serverClient.ts';
import { corsHeaders } from '../_shared/cors.ts';
import { DEFAULT_TTL_SECONDS } from '../access-email/ttl.ts';
import { connectRoute, type Deps } from './route.ts';

const MAX_BODY = 1_000;
const admin = serverClient();

/** Durée des liens d'Auth par e-mail, en secondes : celle du projet (config.toml, otp_expiry). Pas un secret. */
function linkTtl(): number {
  const v = Number(Deno.env.get('AUTH_LINK_TTL_SECONDS') || DEFAULT_TTL_SECONDS);
  if (Number.isInteger(v) && v >= 60 && v <= 86_400) return v;
  // Réglage illisible : la durée la plus longue qu'Auth accepte, pour ne jamais annuler un lien encore valable
  console.error('extension-connect : AUTH_LINK_TTL_SECONDS doit être un entier de 60 à 86400');
  return 86_400;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const deps: Deps = {
  async userOf(jwt) {
    const { data } = await admin.auth.getUser(jwt);
    const u = data.user;
    return u ? { id: u.id, email: u.email || null, visitor: u.app_metadata?.kind === 'visitor' } : null;
  },
  async reserve(userId) {
    const { data, error } = await admin.rpc('extension_connect_reserve', {
      p_user: userId,
      p_ttl: linkTtl(),
    });
    // Une lecture impossible (table d'Auth changée par une version) doit se voir : code d'erreur SQL seul
    if (error) console.error(`extension-connect : réservation impossible (${error.code || 'réseau'})`);
    return !error && (data === 'ok' || data === 'limit' || data === 'pending') ? data : null;
  },
  async issued(userId, digest) {
    const { data, error } = await admin.rpc('extension_connect_issued', { p_user: userId, p_digest: digest });
    return !error && data === true;
  },
  async createCode(email) {
    // generateLink ne fait que créer le lien : aucun e-mail ne part. Seul son code haché sort d'ici.
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (error || !data.user || !data.properties?.hashed_token) return null;
    return { code: data.properties.hashed_token, userId: data.user.id };
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'METHOD' });
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return json(413, { error: 'BAD_REQUEST' });
  try {
    const r = await connectRoute(await req.text(), req.headers.get('authorization'), deps);
    return json(r.status, r.body);
  } catch {
    // Sans détail : un message d'Auth pourrait contenir une adresse
    return json(500, { error: 'SERVER' });
  }
});
