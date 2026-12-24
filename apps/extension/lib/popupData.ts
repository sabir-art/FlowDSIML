import { isAuthSessionMissingError } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * Accès aux données du popup. Le popup ne parle pas à Supabase directement : il passe par ces fonctions,
 * qui rendent des valeurs simples. Changer de base ne touche que ce fichier.
 */

export type FolderRow = { id: string; name: string; parent_id: string | null };
export type DemoRow = { id: string; title: string; folder_id: string | null; steps: number };
export type Membership = { role: string; workspace: { id: string; name: string } | null };
export type FillStep = { id: string; title: string; demo_id: string; demos: { title: string } | null };

/** Personne connectée, ou null. */
export async function currentUser(): Promise<{ id: string; email?: string } | null> {
  const { data } = await supabase.auth.getUser();
  return data.user ? { id: data.user.id, email: data.user.email } : null;
}

/**
 * La session rangée ici vaut-elle encore sur le serveur ? Se déconnecter de l'app ferme aussi la session de
 * l'extension : le serveur la refuse alors (401 ou 403), et on la retire d'ici. Une panne de réseau ne
 * déconnecte personne.
 */
export async function sessionAlive(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  // « Session introuvable » arrive sous son propre type d'erreur ; un jeton refusé, en 401 ou 403
  const gone = !!error && (isAuthSessionMissingError(error) || error.status === 401 || error.status === 403);
  if (!gone) return true;
  await supabase.auth.signOut({ scope: 'local' });
  return false;
}

export async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

/** Connexion par mot de passe : le message d'erreur du serveur, ou null si elle a réussi. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? error.message : null;
}

/** EXT-043-02 : renvoie l'e-mail de confirmation d'inscription ; le message d'erreur du serveur, ou null. */
export async function resendConfirmation(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resend({ type: 'signup', email });
  return error ? error.message : null;
}

export async function signOut(): Promise<void> {
  // Déconnexion de toutes les sessions de la personne (décision du chef, 24/12) : l'app est déconnectée aussi
  await supabase.auth.signOut();
}

/**
 * L26-01 : « Installer l'extension » se coche quand l'extension a répondu au moins une fois.
 * §7 : la page Extension de l'app affiche la version installée. Sans attente, échec ignoré.
 */
export function reportExtension(version: string): void {
  void supabase.rpc('extension_seen').then(() => undefined);
  void supabase.rpc('extension_report', { p_version: version }).then(
    () => undefined,
    () => undefined,
  );
}

/** L64 §1 : tous les espaces de la personne (le menu ⋯ montre aussi ceux où elle est lectrice). */
export async function memberships(userId: string): Promise<{ rows: Membership[]; error: string | null }> {
  const { data, error } = await supabase
    .from('members')
    .select('role, workspaces(id, name)')
    .eq('user_id', userId);
  if (error) return { rows: [], error: error.message };
  return {
    rows: (data ?? []).map((m) => ({
      role: m.role as string,
      workspace: m.workspaces as unknown as { id: string; name: string } | null,
    })),
    error: null,
  };
}

/** Une ligne par membre des espaces donnés : l'identifiant de son espace. */
export async function memberWorkspaces(workspaceIds: string[]): Promise<string[]> {
  const { data } = await supabase.from('members').select('workspace_id').in('workspace_id', workspaceIds);
  return ((data ?? []) as Array<{ workspace_id: string }>).map((r) => r.workspace_id);
}

/** Droits de l'IA dans un espace. */
export async function aiStatus(
  ws: string,
): Promise<{ enabled?: boolean; features?: Record<string, boolean> } | null> {
  const { data } = await supabase.rpc('ai_status', { p_ws: ws });
  return data as { enabled?: boolean; features?: Record<string, boolean> } | null;
}

/** Étapes « à capturer » encore sans image, dans les démos non supprimées de l'espace. */
export async function stepsToFill(ws: string): Promise<FillStep[]> {
  const { data } = await supabase
    .from('steps')
    .select('id, title, position, demo_id, demos!inner(title, deleted_at)')
    .eq('workspace_id', ws)
    .eq('to_capture', true)
    .is('image_path', null)
    .is('demos.deleted_at', null)
    .order('position');
  return (data ?? []) as unknown as FillStep[];
}

export async function foldersOf(ws: string): Promise<FolderRow[]> {
  const { data } = await supabase
    .from('folders')
    .select('id, name, parent_id')
    .eq('workspace_id', ws)
    .order('name');
  return (data ?? []) as FolderRow[];
}

/** Les 200 démos modifiées le plus récemment, avec leur nombre d'étapes. */
export async function demosOf(ws: string): Promise<DemoRow[]> {
  const { data } = await supabase
    .from('demos')
    .select('id, title, folder_id, steps(count)')
    .eq('workspace_id', ws)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(200);
  return (
    (data ?? []) as unknown as Array<{
      id: string;
      title: string | null;
      folder_id: string | null;
      steps: Array<{ count: number }> | null;
    }>
  ).map((r) => ({ id: r.id, title: r.title || '', folder_id: r.folder_id, steps: r.steps?.[0]?.count ?? 0 }));
}

/** Réglage « capture HTML » de l'espace, tel qu'enregistré (à lire avec parseHtmlCapture). */
export async function htmlCaptureSetting(ws: string): Promise<unknown> {
  const { data } = await supabase.from('workspaces').select('settings').eq('id', ws).maybeSingle();
  return (data?.settings as Record<string, unknown> | null)?.htmlCapture;
}
