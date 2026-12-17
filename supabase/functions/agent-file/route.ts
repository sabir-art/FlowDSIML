// AGENT-01 §4.1 (c) « Joindre un fichier » (docs/ux/specs/agent-01-fichier-joint.md) : route de la fonction
// agent-file, sans accès réseau direct (client Supabase injecté, testé par route_test.ts).
//  * POST multipart (file, ws, demo) : membre de l'espace (un Lecteur peut joindre un fichier pour poser une question,
//    §2), démo de l'espace, IA et réglage « Fichiers joints à l'Assistant » actifs. Tous les contrôles du navigateur
//    sont refaits sur les octets reçus (§1, §5) ; les données personnelles sont masquées et un CSV de personnes est
//    résumé (§3). Seul le contenu masqué est gardé (table agent_files, 24 h au plus). Un refus ne consomme aucun
//    crédit et n'envoie rien au modèle.
//  * POST JSON { action: 'clear', ws, demo } : fermeture de la conversation, les fichiers de la personne pour cette
//    démo sont effacés (§4.4).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { check, safeName, textContent, type Redact } from '../_shared/ai/attachments.ts';
import { pdfText } from '../_shared/ai/attachmentsPdf.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Fichiers gardés en même temps par une personne pour une démo (3 par message, quelques messages). */
const LIVE_MAX = 30;

export interface FileRouteCtx {
  admin: SupabaseClient;
  json: (status: number, body: unknown) => Response;
  redact: Redact;
}

/** Réglage effectif de l'espace, comme ai_config : IA activée, « agentFiles » coché par défaut. */
export function filesAllowed(settings: unknown): boolean {
  const ai = ((settings ?? {}) as { ai?: { enabled?: unknown; features?: Record<string, unknown> } }).ai;
  return ai?.enabled === true && ai.features?.agentFiles !== false;
}

async function member(req: Request, ws: string, demo: string, ctx: FileRouteCtx) {
  const { admin } = ctx;
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const uid = u.user?.id;
  if (!uid || !UUID.test(ws) || !UUID.test(demo)) return null;
  const [m, d] = await Promise.all([
    admin.from('members').select('role').eq('workspace_id', ws).eq('user_id', uid).maybeSingle(),
    admin
      .from('demos')
      .select('id')
      .eq('id', demo)
      .eq('workspace_id', ws)
      .is('deleted_at', null)
      .maybeSingle(),
  ]);
  return m.data && d.data ? uid : null;
}

export async function fileRoute(req: Request, ctx: FileRouteCtx): Promise<Response> {
  const { admin, json } = ctx;
  const type = req.headers.get('content-type') ?? '';

  // ===== Fermeture de la conversation : effacement =====
  if (type.startsWith('application/json')) {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || body.action !== 'clear') return json(400, { error: 'BAD_REQUEST' });
    const ws = String(body.ws ?? '');
    const demo = String(body.demo ?? '');
    const uid = await member(req, ws, demo, ctx);
    if (!uid) return json(403, { error: 'FORBIDDEN' });
    const { error } = await admin.from('agent_files').delete().eq('user_id', uid).eq('demo_id', demo);
    if (error) return json(500, { error: 'SERVER' });
    return json(200, { ok: true });
  }

  // ===== Envoi d'un fichier =====
  if (!type.startsWith('multipart/form-data')) return json(400, { error: 'BAD_REQUEST' });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const ws = String(form?.get('ws') ?? '');
  const demo = String(form?.get('demo') ?? '');
  if (!form || !(file instanceof File)) return json(400, { error: 'BAD_REQUEST' });
  const uid = await member(req, ws, demo, ctx);
  if (!uid) return json(403, { error: 'FORBIDDEN' });
  const w = await admin.from('workspaces').select('settings').eq('id', ws).maybeSingle();
  if (w.error) return json(500, { error: 'SERVER' });
  if (!filesAllowed(w.data?.settings)) return json(403, { error: 'FILES_OFF', reason: 'off' });
  const name = safeName(file.name);
  if (!name) return json(400, { error: 'BAD_REQUEST' });
  // Taille d'abord : un fichier de plus de 10 Mo n'est pas lu
  if (file.size > 10 * 1024 * 1024) return json(422, { error: 'FILE_REFUSED', reason: 'size' });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = check(name, bytes);
  if (c.refusal || !c.kind) return json(422, { error: 'FILE_REFUSED', reason: c.refusal ?? 'type' });
  // PDF : le texte extrait côté serveur, page par page (§1), puis masqué comme un texte
  let text = c.text;
  let pages = c.pages ?? null;
  if (c.kind === 'pdf') {
    const p = await pdfText(bytes);
    if ('refusal' in p) return json(422, { error: 'FILE_REFUSED', reason: p.refusal });
    text = p.text;
    pages = p.pages;
  }
  // Images : refusées pour cette mise en ligne (décision du chef du 17/12, voie c) : aucune détection des données
  // personnelles sur une image (§3). Le retrait des métadonnées est prêt (attachmentsImage.ts) mais pas branché.
  if (c.kind === 'png' || c.kind === 'jpeg' || c.kind === 'webp')
    return json(422, { error: 'FILE_REFUSED', reason: 'image' });
  if (text === undefined) return json(422, { error: 'FILE_REFUSED', reason: 'broken' });
  const { content, masked } = textContent(c.kind, text, ctx.redact);

  // Ménage des fichiers expirés, puis plafond des fichiers gardés
  await admin.rpc('agent_files_purge');
  const live = await admin
    .from('agent_files')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', uid)
    .eq('demo_id', demo);
  if ((live.count ?? 0) >= LIVE_MAX) return json(429, { error: 'FILE_LIMIT', reason: 'count' });
  const ins = await admin
    .from('agent_files')
    .insert({
      workspace_id: ws,
      demo_id: demo,
      user_id: uid,
      name,
      kind: c.kind,
      size: file.size,
      pages,
      masked,
      content,
    })
    .select('id')
    .single();
  if (ins.error || !ins.data) return json(500, { error: 'SERVER' });
  // Journal d'usage : le type et la taille seulement, jamais le nom ni le contenu (§4.4)
  console.log(`agent-file: ${c.kind} ${file.size}`);
  return json(200, { id: ins.data.id, kind: c.kind, pages, masked });
}
