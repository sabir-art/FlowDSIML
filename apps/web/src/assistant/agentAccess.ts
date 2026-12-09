import type { EditResult, EditSnapshot } from './agentEdits';

/**
 * AGENT-01 C3 : accès à la démo (classe C, spec agent-01-confirmations.md §1, §2). Fonctions pures : l'entrée est validée
 * et la fenêtre décrite ; le panneau fait l'action après le clic, avec les mêmes fonctions que Partager › Accès.
 *  - mode d'accès : « Toute personne avec le lien » ou « Par domaine e-mail » ; « Avec un mot de passe » ouvre la
 *    fenêtre du mot de passe ;
 *  - domaines autorisés ;
 *  - mot de passe : tapé par la personne dans la fenêtre ; aucune valeur dans l'entrée, la carte, le journal ou la
 *    conversation.
 * Testé par agentAccess.test.ts.
 */
export const ACCESS_TOOLS: ReadonlySet<string> = new Set([
  'set_access_mode',
  'set_allowed_domains',
  'set_password',
]);
const MODES = ['link', 'password', 'domain'] as const;
/** Domaine e-mail : « acme.example », sans @ ni schéma. */
const DOMAIN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function password(snap: EditSnapshot): EditResult {
  return {
    ok: true,
    edit: {
      tool: 'set_password',
      step: 0,
      part: 'access',
      count: 1,
      changes: [],
      preview: [],
      action: 'password',
      // Démo déjà protégée : « Changer le mot de passe de la démo ? »
      confirm: {
        kind: 'set_password',
        count: 1,
        items: [],
        ...(snap.access?.mode === 'password' ? { n: 1 } : {}),
      },
    },
  };
}

export function planAccess(tool: string, input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  if (tool === 'set_password') return password(snap);
  if (tool === 'set_access_mode') {
    const mode = MODES.find((m) => m === input.mode);
    if (!mode) return { ok: false, code: 'BAD_INPUT' };
    if (mode === 'password') return password(snap);
    if (snap.access?.mode === mode) return { ok: false, code: 'NO_CHANGE' };
    return {
      ok: true,
      edit: {
        tool,
        step: 0,
        part: 'access',
        count: 1,
        changes: [],
        preview: [],
        action: 'access',
        access: { mode },
        confirm: { kind: 'set_access_mode', count: 1, items: [], mode },
      },
    };
  }
  if (tool === 'set_allowed_domains') {
    const raw = input.domains;
    if (!Array.isArray(raw) || !raw.length || raw.length > 20) return { ok: false, code: 'BAD_INPUT' };
    const domains = [...new Set(raw.map((d) => String(d).trim().toLowerCase().replace(/^@/, '')))];
    if (!domains.every((d) => DOMAIN.test(d))) return { ok: false, code: 'BAD_INPUT' };
    return {
      ok: true,
      edit: {
        tool,
        step: 0,
        part: 'access',
        count: domains.length,
        changes: [],
        preview: [],
        action: 'domains',
        access: { domains },
        confirm: {
          kind: 'set_allowed_domains',
          count: domains.length,
          items: domains.map((d, i) => ({ n: i + 1, text: d })),
        },
      },
    };
  }
  return { ok: false, code: 'NOT_YET' };
}
