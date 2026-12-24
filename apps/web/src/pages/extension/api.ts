import { supabase } from '../../lib/supabase';

/**
 * Accès aux données de l'écran de l'extension. L'écran n'appelle pas Supabase : il passe par cette fonction, qui
 * rend la requête telle quelle.
 */

export const demoTitle = (demoId: string) =>
  supabase.from('demos').select('title').eq('id', demoId).maybeSingle();

/** r122 : l'extension s'est-elle déclarée pour ce compte (et avec quelle version) ? Relu toutes les 2 s. */
export const extensionDeclared = (userId: string) =>
  supabase.from('profiles').select('extension_seen_at, extension_version').eq('id', userId).maybeSingle();

/**
 * « Se connecter avec TutoClick » : code de connexion à usage unique pour la personne connectée, créé par la fonction
 * Edge. Corps vide : la personne vient de sa session. Jamais gardé ni journalisé par l'appelant.
 */
export async function connectCode(): Promise<{ code?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke<{ code?: string }>('extension-connect', {
    method: 'POST',
  });
  if (!error) return typeof data?.code === 'string' ? { code: data.code } : {};
  const response = (error as { context?: unknown }).context;
  if (!(response instanceof Response)) return {};
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' ? { error: body.error } : {};
}
