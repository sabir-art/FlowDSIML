import { supabase } from '../lib/supabase';

/**
 * Accès aux espaces du compte connecté. Le fournisseur d'espace n'appelle pas Supabase : il passe par cette
 * fonction, qui rend la requête telle quelle.
 */

/** Espaces dont la personne est membre, avec son rôle, du plus ancien au plus récent. */
export const membershipsOf = (userId: string) =>
  supabase.from('members').select('role, workspaces(*)').eq('user_id', userId).order('created_at');
