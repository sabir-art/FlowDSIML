import { supabase } from '../../lib/supabase';

/**
 * Accès aux données des vues d'une démo (visiteurs, leads). Les composants n'appellent pas Supabase : ils passent
 * par ces fonctions, qui rendent la requête telle quelle.
 */
export const demoById = (demoId: string) => supabase.from('demos').select('*').eq('id', demoId).maybeSingle();
export const versionPublishedAt = (versionId: string) =>
  supabase.from('demo_versions').select('published_at').eq('id', versionId).maybeSingle();
