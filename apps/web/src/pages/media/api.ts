import { supabase } from '../../lib/supabase';

/**
 * Accès aux données de la médiathèque propres à cette page (le reste passe par les modules communs de `lib/`).
 * La requête est rendue telle quelle. Remplacer Supabase ne touchera que ce fichier.
 */
export const mediaFileDemos = (fileId: string) => supabase.rpc('media_file_demos', { p_id: fileId });
