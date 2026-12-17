import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/env';
import { supabase } from '../lib/supabase';
import type { FileKind, Refusal } from './attachFiles';

/**
 * AGENT-01 §4.1 (c) : client de la fonction Edge `agent-file`. Le fichier part dès qu'il est joint ; le serveur refait
 * les contrôles, masque les données personnelles et garde le seul contenu masqué (24 h au plus). Il rend l'identifiant
 * du fichier, cité ensuite par le message (bloc `file`), et le nombre de données masquées (« · 3 masquées »).
 */
export type Uploaded =
  | { ok: true; id: string; kind: FileKind; pages: number | null; masked: number }
  | { ok: false; reason: Refusal };

const REFUSALS: ReadonlySet<string> = new Set([
  'type',
  'image',
  'size',
  'count',
  'long',
  'big',
  'password',
  'broken',
  'off',
]);
const endpoint = () => `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/agent-file`;
async function headers() {
  const { data } = await supabase.auth.getSession();
  return {
    apikey: SUPABASE_ANON_KEY,
    authorization: `Bearer ${data.session?.access_token ?? SUPABASE_ANON_KEY}`,
  };
}

export async function uploadAgentFile(ws: string, demo: string, file: File): Promise<Uploaded> {
  const form = new FormData();
  form.set('ws', ws);
  form.set('demo', demo);
  form.set('file', file, file.name || 'image.png');
  let res: Response;
  try {
    res = await fetch(endpoint(), { method: 'POST', headers: await headers(), body: form });
  } catch {
    return { ok: false, reason: 'network' };
  }
  const body = (await res.json().catch(() => ({}))) as {
    id?: string;
    kind?: FileKind;
    pages?: number | null;
    masked?: number;
    reason?: string;
  };
  if (res.ok && body.id && body.kind)
    return { ok: true, id: body.id, kind: body.kind, pages: body.pages ?? null, masked: body.masked ?? 0 };
  if (body.reason && REFUSALS.has(body.reason)) return { ok: false, reason: body.reason as Refusal };
  return { ok: false, reason: res.status >= 500 ? 'network' : 'broken' };
}

/** Fermeture de la conversation : les fichiers joints sont effacés côté serveur (§4.4). */
export async function clearAgentFiles(ws: string, demo: string): Promise<void> {
  try {
    await fetch(endpoint(), {
      method: 'POST',
      // La fermeture peut être celle de la page : la demande part quand même
      keepalive: true,
      headers: { ...(await headers()), 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'clear', ws, demo }),
    });
  } catch {
    // Effacement au plus tard 24 h après l'envoi (agent_files_purge)
  }
}
