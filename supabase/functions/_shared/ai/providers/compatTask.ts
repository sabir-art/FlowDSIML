// r103 P3 : tâche de texte d'une fonction de la Console (rédaction, cohérence…) envoyée à un fournisseur
// « compatible OpenAI ». Même demande que pour Anthropic (TextRequest), même forme de résultat (TextResult) :
// le reste de l'Edge Function `ai` ne change pas. Tout appel passe par safeFetch (adresse IP vérifiée et
// épinglée, délai et taille bornés). La clé ne figure jamais dans une erreur ni dans un journal.
import { safeFetch, type SafeOptions } from '../../safeFetch.ts';
import { causeOf, type TextRequest, type TextResult } from './anthropic.ts';
import { endpoint } from './openaiCompat.ts';

/** Contenu non textuel (image, fichier) : le format compatible ne le reçoit pas ici. */
export class UnsupportedInput extends Error {
  constructor() {
    super('UNSUPPORTED_INPUT');
  }
}

/** Texte d'un message : chaîne, ou blocs « text » mis bout à bout ; tout autre bloc est refusé. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) throw new UnsupportedInput();
  return content
    .map((b) => {
      const x = b as { type?: unknown; text?: unknown };
      if (x.type !== 'text' || typeof x.text !== 'string') throw new UnsupportedInput();
      return x.text;
    })
    .join('\n');
}

/** Réponse JSON attendue : l'objet seul, sans clôture de code (« ```json … ``` »). */
function parseJson(out: string): unknown {
  const s = out
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(s);
}

/**
 * Demande de la tâche au modèle `upstream` du fournisseur. Lève UnsupportedInput, SafeFetchError ou
 * Error(cause) ; renvoie TextResult comme l'adaptateur Anthropic.
 */
export async function compatTask(
  base: string,
  key: string,
  upstream: string,
  req: TextRequest,
  o: SafeOptions & { deadline?: number } = {},
): Promise<TextResult> {
  // Avec un schéma, la consigne de format va dans le message système (tous les fournisseurs ne prennent pas
  // « response_format ») ; la réponse est relue comme du JSON.
  const system = req.schema
    ? `${req.system}\n\nRéponds uniquement par un objet JSON valide, sans texte autour, conforme à ce schéma JSON :\n${JSON.stringify(req.schema)}`
    : req.system;
  const messages = [
    { role: 'system', content: system },
    ...req.messages.map((m) => ({ role: m.role, content: textOf(m.content) })),
  ];
  const res = await safeFetch(
    endpoint(base, '/chat/completions'),
    {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: upstream, max_tokens: req.maxTokens, messages }),
    },
    { timeoutMs: o.deadline ?? 60_000, ...o },
  );
  if (!res.ok) throw new Error(causeOf(res.status));
  let data: {
    choices?: Array<{ message?: { content?: unknown; refusal?: unknown }; finish_reason?: unknown }>;
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  };
  try {
    data = JSON.parse(res.text);
  } catch {
    throw new Error('NOT_COMPATIBLE');
  }
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
  const usage = { input: n(data.usage?.prompt_tokens), output: n(data.usage?.completion_tokens) };
  const choice = data.choices?.[0];
  if (choice?.message?.refusal || choice?.finish_reason === 'content_filter')
    return { usage, error: 'REFUSED' };
  if (choice?.finish_reason === 'length') return { usage, error: 'TOO_LONG' };
  const out = choice?.message?.content;
  if (typeof out !== 'string') throw new Error('NOT_COMPATIBLE');
  if (!req.schema) return { usage, out: { text: out } };
  try {
    return { usage, out: parseJson(out) };
  } catch {
    return { usage, error: 'BAD_OUTPUT' };
  }
}
