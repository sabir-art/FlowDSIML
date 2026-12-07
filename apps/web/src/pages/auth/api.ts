import { supabase } from '../../lib/supabase';

/**
 * Connexion, inscription et mot de passe. Les écrans n'appellent pas Supabase : ils passent par ces fonctions,
 * qui rendent l'appel tel quel (mêmes arguments, même réponse). L'adresse de retour reste calculée par l'écran.
 */

type Auth = typeof supabase.auth;

export const signInWithPassword = (credentials: Parameters<Auth['signInWithPassword']>[0]) =>
  supabase.auth.signInWithPassword(credentials);
/** Lien de connexion par e-mail. */
export const signInWithOtp = (credentials: Parameters<Auth['signInWithOtp']>[0]) =>
  supabase.auth.signInWithOtp(credentials);
export const signInWithOAuth = (credentials: Parameters<Auth['signInWithOAuth']>[0]) =>
  supabase.auth.signInWithOAuth(credentials);
export const signUp = (credentials: Parameters<Auth['signUp']>[0]) => supabase.auth.signUp(credentials);
/** Renvoie l'e-mail de confirmation d'inscription. */
export const resendConfirmation = (credentials: Parameters<Auth['resend']>[0]) =>
  supabase.auth.resend(credentials);
export const resetPasswordForEmail = (email: string, options: Parameters<Auth['resetPasswordForEmail']>[1]) =>
  supabase.auth.resetPasswordForEmail(email, options);
export const updateUser = (attributes: Parameters<Auth['updateUser']>[0]) =>
  supabase.auth.updateUser(attributes);
