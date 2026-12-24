import { supabase } from './supabase';

/** La démo visée par un ajout n'existe plus (effacée, ou dans la corbeille). */
export class DemoGoneError extends Error {
  readonly code = 'DEMO_GONE';
  constructor() {
    super('DEMO_GONE');
  }
}

/**
 * Avant d'ajouter des étapes à une démo : existe-t-elle encore, hors de la corbeille ? La base accepte une étape
 * dans une démo en corbeille, et le stockage un fichier pour une démo effacée : sans cette lecture, l'ajout
 * semblerait réussi, ou laisserait des fichiers sans démo. Une lecture qui échoue (réseau) remonte telle quelle.
 */
export async function assertDemoAlive(demoId: string): Promise<void> {
  const { data, error } = await supabase
    .from('demos')
    .select('id, deleted_at')
    .eq('id', demoId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.deleted_at) throw new DemoGoneError();
}
