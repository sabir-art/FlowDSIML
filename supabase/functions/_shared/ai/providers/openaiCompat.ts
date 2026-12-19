// r103 (retours du 19/12) : adaptateur des fournisseurs « compatibles OpenAI » ajoutés depuis la Console.
// L'adresse est saisie par un admin : tout appel passe par safeFetch (https, adresses privées refusées après
// résolution et à chaque redirection, délai et taille bornés). La clé ne figure jamais dans une erreur.
import { safeFetch, SafeFetchError, type SafeOptions } from '../../safeFetch.ts';
import { causeOf } from './anthropic.ts';

/** Adresse d'un chemin de l'API : la base saisie (« https://hôte/v1 ») suivie du chemin. */
export const endpoint = (base: string, path: string) => base.replace(/\/+$/, '') + path;

/** Nom de modèle accepté (même règle que la table ai_custom_models). */
export const upstreamOk = (m: unknown): m is string =>
  typeof m === 'string' && m.length >= 1 && m.length <= 200 && !/\s/.test(m);

/** Au plus 200 modèles affichés dans la Console. */
export const MAX_LISTED = 200;

export type Probe =
  { ok: true; ms: number; models: string[] } | { ok: false; ms: number; cause: string; status: number };

const causeOfError = (e: unknown) => (e instanceof SafeFetchError ? e.code : 'NETWORK');

/** Liste des modèles (GET /models) : sert aussi de test de la clé. */
export async function probe(base: string, key: string, o: SafeOptions = {}): Promise<Probe> {
  const t0 = Date.now();
  try {
    const res = await safeFetch(
      endpoint(base, '/models'),
      { headers: { authorization: `Bearer ${key}`, accept: 'application/json' } },
      o,
    );
    const ms = Date.now() - t0;
    if (!res.ok) return { ok: false, ms, cause: causeOf(res.status), status: res.status };
    let data: unknown;
    try {
      data = JSON.parse(res.text);
    } catch {
      return { ok: false, ms, cause: 'NOT_COMPATIBLE', status: res.status };
    }
    const list = (data as { data?: unknown } | null)?.data;
    if (!Array.isArray(list)) return { ok: false, ms, cause: 'NOT_COMPATIBLE', status: res.status };
    const ids = list.map((m) => (m as { id?: unknown } | null)?.id).filter(upstreamOk);
    const models = [...new Set(ids)].sort().slice(0, MAX_LISTED);
    if (!models.length) return { ok: false, ms, cause: 'NO_MODELS', status: res.status };
    return { ok: true, ms, models };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, cause: causeOfError(e), status: 0 };
  }
}

export interface CompatText {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/** Demande de texte (POST /chat/completions), sans flux. Lève SafeFetchError ou Error(cause). */
export async function text(
  base: string,
  key: string,
  req: { model: string; system: string; prompt: string; maxTokens: number },
  o: SafeOptions = {},
): Promise<CompatText> {
  const res = await safeFetch(
    endpoint(base, '/chat/completions'),
    {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: req.model,
        max_tokens: req.maxTokens,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.prompt },
        ],
      }),
    },
    { timeoutMs: 60_000, ...o },
  );
  if (!res.ok) throw new Error(causeOf(res.status));
  let out: {
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  };
  try {
    out = JSON.parse(res.text);
  } catch {
    throw new Error('NOT_COMPATIBLE');
  }
  const content = out.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('NOT_COMPATIBLE');
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
  return {
    text: content,
    inputTokens: n(out.usage?.prompt_tokens),
    outputTokens: n(out.usage?.completion_tokens),
  };
}
