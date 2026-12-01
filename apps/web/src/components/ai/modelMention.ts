import type { AiModelChoice, AssistantModel } from '../../lib/ai';

/**
 * Nom affiché dans la mention « Généré par IA (…) » d'une réponse de l'assistant (AGENT-01 61fbd25) : le réglage
 * choisi par la personne, jamais le modèle résolu par le serveur.
 *  - Auto : « Auto », jamais le modèle qu'Auto a choisi en coulisse ;
 *  - un modèle choisi : son nom tel que la Console le nomme (libellé du menu), même si le serveur a dû se
 *    replier sur un autre ;
 *  - jamais le nom d'un fournisseur ni un identifiant technique : sans libellé connu, rien (mention simple).
 */
export function mentionModelLabel(
  choice: AiModelChoice,
  models: Pick<AssistantModel, 'id' | 'label'>[],
  autoLabel: string,
): string {
  if (choice === 'auto') return autoLabel;
  return models.find((m) => m.id === choice)?.label ?? '';
}
