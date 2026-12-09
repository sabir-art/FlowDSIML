// Banc de test d'une fonction Edge publique, sans réseau ni base : charge son vrai index.ts en remplaçant
//  - Deno.serve : le handler est récupéré au lieu d'ouvrir un port ;
//  - Deno.env.get : valeurs fictives (aucun secret réel) ;
//  - fetch : chaque appel à Supabase (rpc, stockage) est noté et reçoit la réponse de `respond`.
// fetch est remplacé AVANT l'import : le client Supabase le capture à sa création.

export type Handler = (req: Request) => Response | Promise<Response>;
export interface Call {
  url: string;
  method: string;
  body: string;
  /** En-tête Authorization de l'appel (jeton vérifié par Auth, clé de service). */
  auth: string | null;
}

export const FAKE_ENV: Record<string, string> = {
  SUPABASE_URL: 'https://api.tutoclick.example',
  SUPABASE_SERVICE_ROLE_KEY: 'cle-fictive-de-test',
};

/** `load` : import littéral de l'index (`() => import('./index.ts')`), chargé sans droit de lecture. */
export async function loadFunction(
  load: () => Promise<unknown>,
  respond: (call: Call) => Response = () => new Response('{}', { status: 200 }),
  /**
   * Réglages en plus des valeurs fictives communes (secret partagé fictif, adresse du lecteur…). L'objet rendu
   * (`env`) reste modifiable : une fonction qui relit un réglage à chaque demande voit le changement.
   */
  extra: Record<string, string> = {},
): Promise<{ handler: Handler; calls: Call[]; env: Record<string, string> }> {
  const env = { ...FAKE_ENV, ...extra };
  const calls: Call[] = [];
  let handler: Handler | null = null;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const call = {
      url: req.url,
      method: req.method,
      body: await req.text(),
      auth: req.headers.get('authorization'),
    };
    calls.push(call);
    return respond(call);
  };
  Object.defineProperty(Deno, 'serve', {
    value: (h: Handler) => {
      handler = h;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(Deno.env, 'get', {
    value: (k: string) => env[k],
    configurable: true,
    writable: true,
  });
  await load();
  if (!handler) throw new Error('Deno.serve non appelé');
  return { handler, calls, env };
}

/** Requête POST au format du lecteur, avec l'IP posée par la plateforme. */
export function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request('https://api.tutoclick.example/functions/v1/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
}

/**
 * Deno.test pour ces bancs : le client Supabase de la fonction lance à sa création une minuterie de
 * rafraîchissement de session (auth-js, autoRefreshToken), hors du code testé ; le contrôle des minuteries
 * de Deno la prendrait pour une fuite du test en cours. Deno 2 range les minuteries parmi les ressources : les deux contrôles sont levés ici, pour ces bancs seulement.
 */
export function edgeTest(name: string, fn: () => Promise<void>) {
  Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });
}
