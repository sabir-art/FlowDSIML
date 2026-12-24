/**
 * Qui envoie un message interne ? Les pages de l'extension (popup, écrans de vérification, page des
 * autorisations) sont de confiance. Un script de contenu tourne dans une page web : si le processus de cette
 * page était compromis, c'est le seul contexte de l'extension qu'il pourrait faire parler. Les messages qui
 * démarrent une capture ou touchent aux captures gardées ne sont donc acceptés que d'une page de l'extension
 * (revue de sécurité du 24/12, docs/tech/extension-securite.md, S2).
 */
export function fromExtensionPage(
  sender: { id?: string; url?: string } | undefined,
  extensionId: string,
): boolean {
  if (!sender || sender.id !== extensionId) return false;
  return typeof sender.url === 'string' && sender.url.startsWith(`chrome-extension://${extensionId}/`);
}
