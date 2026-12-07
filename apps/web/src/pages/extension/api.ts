import { supabase } from '../../lib/supabase';

/**
 * Accès aux données de l'écran de l'extension. L'écran n'appelle pas Supabase : il passe par cette fonction, qui
 * rend la requête telle quelle.
 */

export const demoTitle = (demoId: string) =>
  supabase.from('demos').select('title').eq('id', demoId).maybeSingle();
