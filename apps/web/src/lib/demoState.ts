/**
 * r109 C3 (Z3-01) : une démo est en ligne quand elle est publiée ET a une version courante. Seule source pour
 * l'en-tête de l'éditeur, la fenêtre Diffuser et le bouton « Publier » / « Republier » : ils ne se contredisent plus.
 */
export function isOnline<T extends { status: string; current_version_id: string | null }>(
  demo: T,
): demo is T & { current_version_id: string } {
  return demo.status === 'published' && !!demo.current_version_id;
}
