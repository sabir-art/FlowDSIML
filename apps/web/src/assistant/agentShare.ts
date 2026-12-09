import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 · liens de partage, classe C (spec agent-01-outils-reportes.md §4). Fonction pure : l'entrée est validée et
 * la fenêtre décrite ; le panneau crée le lien après le clic. Le lien n'apparaît que dans la carte : il n'est jamais
 * rendu au modèle, ni écrit dans le journal de la démo. Testé par agentShare.test.ts.
 */
export const SHARE_TOOLS: ReadonlySet<string> = new Set(['create_share_link']);

export function planShare(tool: string, input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  if (tool !== 'create_share_link') return { ok: false, code: 'NOT_YET' };
  // Nom donné dans la demande, sinon vide (même défaut que Partager)
  const name = typeof input.label === 'string' ? input.label.trim().slice(0, 80) : '';
  return {
    ok: true,
    edit: {
      tool,
      step: 0,
      part: 'share',
      count: 1,
      changes: [],
      preview: [],
      action: 'link_create',
      share: { name },
      confirm: { kind: 'create_share_link', count: 1, items: [], mode: snap.access?.mode ?? 'link' },
    },
  };
}
