import type { Json } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

/** INVITE-01 §2 : cas d'un lien d'invitation, tels que rendus par la RPC `invitation_status`. */
export type InviteState =
  'invalid' | 'pending' | 'expired' | 'accepted' | 'wrong_account' | 'revoked' | 'replaced';

/** Trois éléments au plus (§4) : l'espace, « Prénom I. » de la personne qui a invité, l'adresse masquée. */
export interface InviteStatus {
  state: InviteState;
  workspace?: string;
  workspaceId?: string;
  inviter?: string;
  email?: string;
  me?: string;
  role?: string;
  at?: string;
  /** Demande de renvoi déjà faite dans les 24 h (lot C) : la page s'ouvre sur la confirmation. */
  requestedAt?: string;
}

/** Réponse de « Demander une nouvelle invitation » (INVITE-01 §3). */
export interface InviteRequest {
  inviter?: string;
  at: string;
  already: boolean;
}

const STATES: readonly InviteState[] = [
  'invalid',
  'pending',
  'expired',
  'accepted',
  'wrong_account',
  'revoked',
  'replaced',
];

function obj(v: Json | null): Record<string, Json | undefined> {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}
const str = (v: Json | undefined): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** Lecture défensive : toute réponse inattendue vaut « lien non valide », sans détail. */
export function parseStatus(data: Json | null): InviteStatus {
  const o = obj(data);
  const state = STATES.find((s) => s === o.state) ?? 'invalid';
  if (state === 'invalid') return { state };
  return {
    state,
    workspace: str(o.workspace),
    workspaceId: str(o.workspace_id),
    inviter: str(o.inviter),
    email: str(o.email),
    me: str(o.me),
    role: str(o.role),
    at: str(o.at) ?? str(o.expires),
    requestedAt: str(o.requested_at),
  };
}

export async function fetchInviteStatus(token: string): Promise<InviteStatus> {
  const { data, error } = await supabase.rpc('invitation_status', { p_token: token });
  return error ? { state: 'invalid' } : parseStatus(data);
}

/** Erreurs de la demande : limite par connexion (§3) ou échec simple. */
export type RequestError = 'rate' | 'failed';

export async function requestNewInvite(token: string): Promise<InviteRequest | RequestError> {
  // La RPC ne prend que le jeton : le serveur déduit le reste (§4)
  const { data, error } = await supabase.rpc('request_invitation', { p_token: token });
  if (error) return /RATE_LIMIT/.test(error.message) ? 'rate' : 'failed';
  const o = obj(data);
  const at = str(o.at);
  return at ? { inviter: str(o.inviter), at, already: o.already === true } : 'failed';
}

export async function acceptInvite(token: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('accept_invitation', { p_token: token });
  if (error) throw error;
  return typeof data === 'string' ? data : null;
}
