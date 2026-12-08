import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import type { Json } from '@flowdsiml/supabase-types';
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
/** AGENT-01 §6.4 : préférences d'affichage de la personne (sa propre ligne seulement, politique profiles_update). */
export const updateProfilePrefs = (userId: string, prefs: { [key: string]: Json | undefined }) =>
  supabase.from('profiles').update({ prefs }).eq('id', userId);
