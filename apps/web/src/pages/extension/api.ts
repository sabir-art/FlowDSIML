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
