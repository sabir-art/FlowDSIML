import type { Edit, EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 · liens de partage, classe C (spec agent-01-outils-reportes.md §4). Fonction pure : l'entrée est validée et
 * la fenêtre décrite ; le panneau crée le lien après le clic. Le lien n'apparaît que dans la carte : il n'est jamais
 * rendu au modèle, ni écrit dans le journal de la démo. Désactiver un lien est réversible (« Tout annuler », Partager) ;
 * l'agent ne supprime jamais un lien. Testé par agentShare.test.ts.
 */
export const SHARE_TOOLS: ReadonlySet<string> = new Set(['create_share_link', 'revoke_share_link']);

/** Lien de partage tel que l'agent le voit (list_share_links) : jamais l'adresse ni le jeton, seulement sa fin. */
export interface ShareLinkRow {
  id: string;
  name: string;
  created_at: string;
  /** 4 derniers caractères du jeton (« …k3f9 »). */
  tail: string;
  is_active: boolean;
  expires_at: string | null;
}

/** « Désactiver » (spec §4, arbitrage UX 8ba99050) : réversible dans Partager, jamais une suppression. */
function deactivate(input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  const link = (snap.links ?? []).find((l) => l.id === input.link);
  if (!link) return { ok: false, code: 'UNKNOWN_TARGET' };
  if (!link.is_active) return { ok: false, code: 'NO_CHANGE' };
  const which = { name: link.name, at: link.created_at, tail: link.tail };
  return {
    ok: true,
    edit: {
      tool: 'revoke_share_link',
      step: 0,
      part: 'share',
      count: 1,
      changes: [],
      preview: [],
      action: 'link_off',
      share: { ...which, id: link.id },
      confirm: { kind: 'revoke_share_link', count: 1, items: [], link: which },
    },
  };
}

export function planShare(tool: string, input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  if (tool === 'revoke_share_link') return deactivate(input, snap);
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

/** Modifications défaites par « Tout annuler » : changements de lignes, et liens (désactivé ↔ réactivé). */
export const reversible = (e: Edit | undefined) =>
  !!e && (!e.action || e.action === 'link_off' || e.action === 'link_create');

/** Ligne de list_share_links : identifiant, nom, dates au jour près, fin du jeton, état. */
export const linkOut = (l: ShareLinkRow) => ({
  id: l.id,
  name: l.name,
  created: l.created_at.slice(0, 10),
  tail: l.tail,
  active: l.is_active,
  expires: l.expires_at ? l.expires_at.slice(0, 10) : null,
});
