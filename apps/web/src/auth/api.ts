import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

/**
 * Accès à la session et au profil du compte connecté. Le fournisseur de session n'appelle pas Supabase : il passe
 * par ces fonctions, qui rendent l'appel tel quel (mêmes arguments, même réponse).
 */

export const currentSession = () => supabase.auth.getSession();
/** Écoute les changements de session (connexion, déconnexion, compte modifié, lien de mot de passe). */
export const onAuthChange = (listener: (event: AuthChangeEvent, session: Session | null) => void) =>
  supabase.auth.onAuthStateChange(listener);
export const signOutSession = () => supabase.auth.signOut();
export const profileOf = (userId: string) =>
  supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
