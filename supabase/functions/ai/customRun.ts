// r103 P3 : modèles des fournisseurs « compatibles OpenAI » pour les fonctions de texte de la Console
// (rédaction, cohérence…). Liste lue par le rôle de service (cache de 60 s, comme les clés et les modèles
// choisis) ; appel par l'adaptateur compatible, donc par safeFetch ; clé lue dans le coffre au moment de
// l'appel (ai_custom_key_read), jamais gardée ni journalisée.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { CUSTOM_PREFIX, type CustomModel } from '../_shared/ai/functions.ts';
import { compatTask, UnsupportedInput } from '../_shared/ai/providers/compatTask.ts';
import type { TextRequest, TextResult } from '../_shared/ai/providers/anthropic.ts';
import { SafeFetchError } from '../_shared/safeFetch.ts';

/** Modèle compatible avec ce qu'il faut pour l'appeler (côté serveur seulement). */
export interface CustomTarget extends CustomModel {
  providerId: string;
  base: string;
  upstream: string;
}

let cache: { at: number; v: CustomTarget[] } | null = null;

/** Modèles compatibles enregistrés (cache de 60 s ; `fresh` pour la Console). */
export async function customModels(admin: SupabaseClient, fresh = false): Promise<CustomTarget[]> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.v;
  const [{ data: providers }, { data: models }] = await Promise.all([
    admin.from('ai_custom_providers').select('id, name, base_url'),
    admin.from('ai_custom_models').select('id, provider_id, upstream'),
  ]);
  const byId = new Map(
    ((providers ?? []) as Array<{ id: string; name: string; base_url: string }>).map((p) => [p.id, p]),
  );
  const v = ((models ?? []) as Array<{ id: string; provider_id: string; upstream: string }>).flatMap((m) => {
    const p = byId.get(m.provider_id);
    return p
      ? [
          {
            id: `${CUSTOM_PREFIX}${m.id}`,
            label: m.upstream,
            via: p.name,
            providerId: p.id,
            base: p.base_url,
            upstream: m.upstream,
          },
        ]
      : [];
  });
  cache = { at: Date.now(), v };
  return v;
}

/** Échec d'un appel compatible, sous la même forme que claude.failure (statut HTTP, code, cause journalisée). */
export function customFailure(e: unknown): { http: number; error: string; log: string } {
  if (e instanceof UnsupportedInput)
    return { http: 422, error: 'UNSUPPORTED_INPUT', log: 'unsupported input' };
  if (e instanceof SafeFetchError)
    return e.code === 'TIMEOUT'
      ? { http: 504, error: 'TIMEOUT', log: 'timeout' }
      : { http: 502, error: 'PROVIDER', log: e.code };
  return { http: 502, error: 'PROVIDER', log: e instanceof Error ? e.message : 'unknown' };
}

/** Tâche de texte envoyée au modèle compatible `id` ; lève une erreur lisible par customFailure. */
export async function runCustom(
  admin: SupabaseClient,
  id: string,
  prompt: TextRequest,
  deadline?: number,
): Promise<{ result: TextResult; label: string }> {
  const target = (await customModels(admin)).find((m) => m.id === id);
  if (!target) throw new Error('NOT_FOUND');
  const { data, error } = await admin.rpc('ai_custom_key_read', { p_id: target.providerId });
  if (error || typeof data !== 'string' || !data) throw new Error('MISSING');
  const result = await compatTask(target.base, data, target.upstream, prompt, { deadline });
  return { result, label: target.label };
}
