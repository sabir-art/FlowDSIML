import type { Database } from '@flowdsiml/supabase-types';
import { supabase } from '../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de l'aide (académie, votes et commentaires sur les articles, prise en main). Les composants
 * n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const helpComment = (args: Args<'help_comment'>) => supabase.rpc('help_comment', args);
export const helpVote = (args: Args<'help_vote'>) => supabase.rpc('help_vote', args);
export const myHelpVote = (args: Args<'my_help_vote'>) => supabase.rpc('my_help_vote', args);

// ----- Académie -----
export const learnProgress = () => supabase.from('learn_progress').select('module');
export const markModuleDone = (module: string) =>
  supabase
    .from('learn_progress')
    .upsert({ module }, { onConflict: 'user_id,module', ignoreDuplicates: true });

// ----- Prise en main -----
/** Efface les préférences de prise en main de l'espace : la carte d'accueil réapparaît. */
export const resetOnboardingPrefs = (wsId: string) =>
  supabase.from('onboarding_prefs').delete().eq('workspace_id', wsId);
