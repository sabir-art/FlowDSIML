// Logique de `track`, sans dépendance à la plateforme : testée par logic_test.ts.
// L'ordre des contrôles est celui d'origine : méthode, plafond par IP, taille, JSON, forme du lot, puis la base.

export const MAX_BODY = 32_000;
export const RATE_WINDOW_MS = 60_000;
export const RATE_MAX = 120; // lots par minute et par IP (meilleur effort : mémoire locale de l'instance)

/** Plafond par IP, en mémoire : vrai quand l'IP a dépassé RATE_MAX lots dans la fenêtre. */
export function rateLimiter(now: () => number = Date.now) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (ip: string): boolean => {
    const t = now();
    const h = hits.get(ip);
    if (!h || h.reset < t) {
      hits.set(ip, { n: 1, reset: t + RATE_WINDOW_MS });
      if (hits.size > 10_000) hits.clear();
      return false;
    }
    h.n++;
    return h.n > RATE_MAX;
  };
}

/** IP posée par la plateforme (comme open-demo) : jamais la première valeur de x-forwarded-for, que le client choisit. */
export function clientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real;
  const xff = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  return xff[xff.length - 1] ?? 'unknown';
}

export interface Deps {
  rateLimited(ip: string): boolean;
  /** RPC track_events : la base valide le lot (démo publiée, version, types d'événements). */
  insert(batch: Record<string, unknown>): Promise<{ data: unknown; error: boolean }>;
}
export type Reply = { status: number; body: unknown };

export async function handle(
  req: { method: string; headers: Headers; text(): Promise<string> },
  deps: Deps,
): Promise<Reply> {
  if (req.method !== 'POST') return { status: 405, body: { error: 'method_not_allowed' } };

  const ip = clientIp(req.headers);
  if (deps.rateLimited(ip)) return { status: 429, body: { error: 'rate_limited' } };

  const text = await req.text();
  if (text.length > MAX_BODY) return { status: 413, body: { error: 'too_large' } };
  let batch: Record<string, unknown>;
  try {
    batch = JSON.parse(text);
  } catch {
    return { status: 400, body: { error: 'bad_json' } };
  }
  if (!batch || typeof batch !== 'object' || !Array.isArray(batch.events))
    return { status: 400, body: { error: 'bad_batch' } };

  // L'IP n'est jamais stockée (minimisation RGPD). Pays (L19) : seul le code à 2 lettres de l'en-tête
  // cf-ipcountry est gardé, et il remplace toujours une valeur envoyée par le client ; null sinon.
  const cc = (req.headers.get('cf-ipcountry') ?? '').trim().toUpperCase();
  batch.country = /^[A-Z]{2}$/.test(cc) ? cc : null;
  const { data, error } = await deps.insert(batch);
  if (error) return { status: 400, body: { error: 'rejected' } };
  return { status: 200, body: { inserted: data } };
}
