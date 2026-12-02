// Edge Function `open-demo` (L11) : ouverture d'une démo publiée par le lecteur.
// Le bucket « published » est privé : cette fonction applique les règles d'accès côté serveur
// (liens publics du workspace, date d'expiration, mot de passe avec essais limités), puis renvoie le
// manifeste et des URL d'images signées (1 h). Déployée sans vérification JWT (visiteurs anonymes).
// L'IP n'est jamais stockée : seule une empreinte HMAC-SHA256 salée (IP + démo, clé dérivée du secret
// serveur) sert à compter les essais. Réponses refusées (introuvable, mot de passe…) rendues après un
// délai minimal identique, pour ne pas révéler l'existence d'une démo par le temps de réponse.
// CORS : toute origine en lecture (le lecteur peut être intégré), sans cookies ni identifiants.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
import { verifyAccessLink } from '../_shared/accessLink.ts';
import { openDemo, type Gate } from './logic.ts';

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 60; // ouvertures par minute et par IP (meilleur effort : mémoire locale de l'instance)
const MIN_DELAY_MS = 350;
const hits = new Map<string, { n: number; reset: number }>();

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + RATE_WINDOW_MS });
    if (hits.size > 10_000) hits.clear();
    return false;
  }
  h.n++;
  return h.n > RATE_MAX;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

let hmacKey: Promise<CryptoKey> | null = null;
function key(): Promise<CryptoKey> {
  // Clé dérivée du secret serveur, propre à cet usage (jamais exposée ni stockée)
  hmacKey ??= crypto.subtle
    .digest(
      'SHA-256',
      new TextEncoder().encode(`open-demo|rate|${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`),
    )
    .then((raw) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']));
  return hmacKey;
}
async function clientKey(ip: string, demoId: string): Promise<string> {
  const sig = await crypto.subtle.sign('HMAC', await key(), new TextEncoder().encode(`${ip}|${demoId}`));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/**
 * IP posée par la plateforme, jamais celle déclarée par le client : cf-connecting-ip (Cloudflare,
 * réécrit à l'entrée), sinon x-real-ip, sinon la DERNIÈRE valeur de x-forwarded-for (ajoutée par le
 * dernier proxy ; les premières peuvent venir du client). Le plafond global par démo (demo_gate)
 * protège de toute façon si une IP pouvait être falsifiée.
 */
let headersLogged = false;
function clientIp(req: Request): string {
  // Diagnostic (une fois par instance) : en-têtes d'IP PRÉSENTS, jamais leurs valeurs
  if (!headersLogged) {
    headersLogged = true;
    console.log(
      JSON.stringify({
        openDemoIpHeaders: {
          cfConnectingIp: req.headers.has('cf-connecting-ip'),
          xRealIp: req.headers.has('x-real-ip'),
          xForwardedForCount: (req.headers.get('x-forwarded-for') ?? '').split(',').filter((v) => v.trim())
            .length,
        },
      }),
    );
  }
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const xff = (req.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  return xff[xff.length - 1] ?? 'unknown';
}

const pause = (since: number) =>
  new Promise<void>((r) => setTimeout(r, Math.max(0, MIN_DELAY_MS - (Date.now() - since))));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const started = Date.now();
  const ip = clientIp(req);
  if (rateLimited(ip)) return json(429, { status: 'rate_limited' });

  const reply = await openDemo(await req.text(), {
    async linkEmail(demoId, token) {
      const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      return secret ? await verifyAccessLink(secret, demoId, token) : null;
    },
    async sessionEmail(token) {
      let email: string | null = null;
      const { data } = await supabase.auth.getUser(token);
      if (data.user?.email && data.user.email_confirmed_at) email = data.user.email.toLowerCase();
      // Session de ce seul lien (scope local) : les autres sessions du compte ne sont pas touchées
      await supabase.auth.admin.signOut(token, 'local').catch(() => undefined);
      return email;
    },
    async gate(args) {
      // @rpc-params p_demo, p_password, p_grant, p_client, p_email (voir logic.ts)
      const { data, error } = await supabase.rpc('demo_gate', args);
      return error || !data ? null : (data as Gate);
    },
    clientKey: (demoId) => clientKey(ip, demoId),
    async manifest(demoId) {
      const dl = await supabase.storage.from('published').download(`${demoId}/latest.json`);
      return dl.error || !dl.data ? null : await dl.data.text();
    },
    async sign(paths, ttl) {
      const { data } = await supabase.storage.from('published').createSignedUrls(paths, ttl);
      return data;
    },
    async workspace(id) {
      const { data } = await supabase.from('workspaces').select('visit_measure').eq('id', id).maybeSingle();
      return data ?? null;
    },
    pause: () => pause(started),
  });
  return json(reply.status, reply.body);
});
