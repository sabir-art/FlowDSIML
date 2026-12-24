import { EXTENSION_ID } from '../../lib/env';

/**
 * « Se connecter avec TutoClick » (docs/ux/specs/extension-connexion-app.md) : ce que la page décide, sans affichage.
 * L'extension ouvre /extension/connexion?n=<demande>&ext=<son identifiant>. La page n'écrit jamais qu'à l'extension
 * figée dans la construction (EXTENSION_ID) : l'identifiant de l'adresse sert seulement à refuser.
 */

/** État final ou question ; les libellés sont dans fr.json (extension.connect.*). */
export type Outcome =
  | 'ask'
  | 'done'
  | 'cancelled'
  | 'expired'
  | 'invalid'
  | 'absent'
  | 'limit'
  | 'failed'
  | 'pending'
  | 'visitor';

/** Demande lue dans l'adresse ; null si elle est incomplète ou vient d'une autre extension. */
export function readRequest(params: URLSearchParams, expected = EXTENSION_ID): string | null {
  const n = params.get('n') ?? '';
  return /^[0-9a-f]{32}$/.test(n) && !!expected && params.get('ext') === expected ? n : null;
}

/** Réponse de l'extension à un message (null : elle ne répond pas). */
export type ExtensionReply = { ok: boolean; error?: string } | null;

export function outcomeOf(reply: ExtensionReply, whenOk: 'ask' | 'done'): Outcome {
  if (!reply) return 'absent';
  if (reply.ok === true) return whenOk;
  switch (reply.error) {
    // Demande périmée, déjà utilisée ou remplacée par une plus récente : même issue, recommencer
    case 'expired':
    case 'no-request':
    case 'nonce':
      return 'expired';
    case 'origin':
    case 'schema':
      return 'invalid';
    default:
      return 'failed';
  }
}

/** Refus de la fonction extension-connect. */
export function outcomeOfRefusal(error: string | undefined): Outcome {
  return error === 'LINK_PENDING'
    ? 'pending'
    : error === 'RATE_LIMIT'
      ? 'limit'
      : error === 'VISITOR'
        ? 'visitor'
        : 'failed';
}
