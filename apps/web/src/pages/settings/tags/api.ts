import { supabase } from '../../../lib/supabase';

/** Accès aux données de la page Étiquettes (la requête est rendue telle quelle). */
export const liveDemoIds = (wsId: string) =>
  supabase.from('demos').select('id').eq('workspace_id', wsId).is('deleted_at', null);
