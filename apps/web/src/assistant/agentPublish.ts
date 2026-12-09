import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 C2 : publier et dépublier (classe C, spec agent-01-confirmations.md §1). Fonction pure : rien ne change dans
 * les lignes de la démo ; la fenêtre de l'agent s'ouvre, puis le panneau fait l'action après le clic :
 *  - publier : le parcours du bouton « Publier » de l'éditeur (contrôles bloquants, avertissement RGPD, `p_ack`) ;
 *  - dépublier : `unpublish_demo`.
 * Ni l'une ni l'autre n'est défaite par « Tout annuler ». Testé par agentPublish.test.ts.
 */
export const PUBLISH_TOOLS: ReadonlySet<string> = new Set(['publish_demo', 'unpublish_demo']);

export function planPublish(tool: string, snap: EditSnapshot): EditResult {
  const d = snap.demo;
  if (!d) return { ok: false, code: 'UNKNOWN_TARGET' };
  // Dépublier une démo qui n'est pas en ligne : rien à faire
  if (tool === 'unpublish_demo' && d.status !== 'published') return { ok: false, code: 'NO_CHANGE' };
  return {
    ok: true,
    edit: {
      tool,
      step: 0,
      part: 'publish',
      count: 1,
      changes: [],
      preview: [],
      action: tool === 'publish_demo' ? 'publish' : 'unpublish',
      confirm: {
        kind: tool === 'publish_demo' ? 'publish_demo' : 'unpublish_demo',
        count: 1,
        items: [],
        title: d.title ?? '',
      },
    },
  };
}
