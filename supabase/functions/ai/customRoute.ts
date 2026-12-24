// r103 (retours du 19/12) : route des actions Console sur les fournisseurs « compatibles OpenAI ».
// Branche customAction (_shared/ai/custom.ts) sur la base : rôle de la Console, lecture des tables par le rôle de
// service, clé lue dans le coffre (ai_custom_key_read), enregistrement par ai_custom_save (admin revérifié par la
// base). Les appels sortants passent par l'adaptateur openaiCompat, donc par safeFetch.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { customAction, type CustomRow } from '../_shared/ai/custom.ts';
import { ping, probe } from '../_shared/ai/providers/openaiCompat.ts';
import type { ConsoleReply } from '../_shared/ai/console.ts';

const RPC_CODES = ['NO_VAULT', 'NOT_FOUND', 'BAD_NAME', 'BAD_URL', 'BAD_KEY', 'BAD_MODELS'];

export async function customRoute(
  req: Request,
  body: Record<string, unknown>,
  admin: SupabaseClient,
): Promise<ConsoleReply> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return customAction(body, {
    role: async () => {
      if (!token) return null;
      const { data } = await admin.auth.getUser(token);
      const uid = data.user?.id;
      if (!uid) return null;
      const { data: row } = await admin
        .from('platform_admins')
        .select('role')
        .eq('user_id', uid)
        .maybeSingle();
      return row ? { uid, admin: row.role === 'admin' } : null;
    },
    list: async () => {
      const { data: providers } = await admin
        .from('ai_custom_providers')
        .select(
          'id, name, base_url, key_last4, added_at, last_test_at, last_test_ok, last_test_error, last_test_ms',
        )
        .order('added_at');
      const { data: models } = await admin.from('ai_custom_models').select('id, provider_id, upstream');
      const all = (models ?? []) as Array<{ id: string; provider_id: string; upstream: string }>;
      return ((providers ?? []) as Array<Omit<CustomRow, 'models'>>).map((p) => ({
        ...p,
        models: all
          .filter((m) => m.provider_id === p.id)
          .map(({ id, upstream }) => ({ id, upstream }))
          .sort((a, b) => a.upstream.localeCompare(b.upstream)),
      }));
    },
    keyOf: async (id) => {
      const { data, error } = await admin.rpc('ai_custom_key_read', { p_id: id });
      return error || typeof data !== 'string' || !data ? null : data;
    },
    probe: (url, key) => probe(url, key),
    ping: (url, key, model) => ping(url, key, model),
    tested: async (id, r, uid) => {
      const { error } = await admin.rpc('ai_custom_tested', {
        p_id: id,
        p_ok: r.ok,
        p_cause: r.ok ? null : r.cause,
        p_ms: r.ms,
        p_actor: uid,
      });
      if (error) console.error('ai: custom tested', error.code);
    },
    save: async (p) => {
      const { data, error } = await admin.rpc('ai_custom_save', {
        p_id: p.id,
        p_name: p.name,
        p_url: p.url,
        p_key: p.key,
        p_models: p.models,
        p_actor: p.uid,
        p_ms: p.ms,
      });
      // Jamais le message complet (il pourrait citer la requête), seulement un code connu
      if (error) throw new Error(RPC_CODES.find((c) => error.message.includes(c)) ?? 'SERVER');
      return data as { id: string; models: Array<{ id: string; upstream: string }> };
    },
  });
}
