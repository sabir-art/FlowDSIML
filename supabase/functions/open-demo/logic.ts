// Logique d'open-demo (L11), sans dépendance à la plateforme : testée par logic_test.ts.
// - Toute réponse refusée passe par le même délai minimal et ne contient que le statut rendu par demo_gate
//   (une démo inconnue, non publiée ou aux liens publics désactivés répondent pareil).
// - Seules les ressources relatives « assets/… » du manifeste sont signées, dans le dossier de CETTE démo.
import { isAccessLink } from '../_shared/accessLink.ts';

/** Corps de la demande : assez pour le jeton d'accès le plus long (4 096 caractères) et les autres champs. */
export const MAX_BODY = 8_000;
/** Jeton d'accès (lien copié ou session d'un lien d'accès) : au-delà, il est ignoré. */
export const MAX_TOKEN = 4_096;
export const SIGN_TTL = 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Gate {
  status: string;
  [k: string]: unknown;
}
export interface Deps {
  /** Adresse prouvée par un lien copié (jeton signé pour cette démo), sinon null. */
  linkEmail(demoId: string, token: string): Promise<string | null>;
  /** Adresse confirmée du jeton de session d'un lien d'accès, sinon null ; la session est révoquée. */
  sessionEmail(token: string): Promise<string | null>;
  /** RPC demo_gate ; null si la base ne répond pas. */
  gate(args: {
    p_demo: string;
    p_password: string | null;
    p_grant: string | null;
    p_client: string;
    p_email: string | null;
  }): Promise<Gate | null>;
  /** Empreinte de l'appelant pour cette démo (jamais l'IP). */
  clientKey(demoId: string): Promise<string>;
  /** Texte du manifeste publié (« <démo>/latest.json »), null s'il est introuvable. */
  manifest(demoId: string): Promise<string | null>;
  /** Chemins « <démo>/assets/… » → URL signées (bucket privé « published »). */
  sign(
    paths: string[],
    ttl: number,
  ): Promise<Array<{ path: string | null; signedUrl: string | null }> | null>;
  /** Réglage de mesure des visites de l'espace ; null si l'espace est introuvable. */
  workspace(id: string): Promise<{ visit_measure: unknown } | null>;
  /** Attend la fin du délai minimal (réponses refusées). */
  pause(): Promise<void>;
}
export type Reply = { status: number; body: unknown };

const ASSET = /^assets\/[\w.-]+$/;
function collect(v: unknown, out: Set<string>) {
  if (typeof v === 'string') {
    if (ASSET.test(v)) out.add(v);
  } else if (Array.isArray(v)) v.forEach((x) => collect(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => collect(x, out));
}
function replaceAssets(v: unknown, signed: Map<string, string>): unknown {
  if (typeof v === 'string') return ASSET.test(v) ? (signed.get(v) ?? '') : v;
  if (Array.isArray(v)) return v.map((x) => replaceAssets(x, signed));
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, replaceAssets(x, signed)]));
  return v;
}

/** Opérations qui cachent ou remplacent un contenu d'une page HTML (même liste que packages/core/src/htmlBake.ts). */
const MASKS = new Set(['blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart']);

/**
 * Démo publiée avant l'application des masquages au fichier : une page dont un contenu est masqué ou remplacé ne donne que sa
 * copie fixe, et les opérations ne portent plus la valeur d'avant modification. Sans effet sur une publication récente.
 */
export function fixedWhenMasked(manifest: Record<string, unknown>): void {
  if (!Array.isArray(manifest.steps)) return;
  for (const s of manifest.steps as Array<{ html?: { ops?: unknown; live?: unknown } | null } | null>) {
    if (!s?.html || !Array.isArray(s.html.ops)) continue;
    const ops = s.html.ops as Array<{ op?: unknown; before?: unknown } | null>;
    if (ops.some((o) => MASKS.has(String(o?.op)))) s.html.live = null;
    for (const o of ops) if (o && typeof o === 'object') delete o.before;
  }
}

export async function openDemo(text: string, deps: Deps): Promise<Reply> {
  if (text.length > MAX_BODY) return { status: 413, body: { error: 'too_large' } };
  let body: { demoId?: unknown; password?: unknown; grant?: unknown; accessToken?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return { status: 400, body: { error: 'bad_json' } };
  }
  // Corps valide mais pas un objet (null, nombre, texte, liste) : refusé comme un JSON invalide (dette du 02/12)
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return { status: 400, body: { error: 'bad_json' } };
  const demoId = typeof body.demoId === 'string' && UUID.test(body.demoId) ? body.demoId : null;
  if (!demoId) {
    await deps.pause();
    return { status: 200, body: { status: 'not_found' } };
  }
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : null;
  const grant = typeof body.grant === 'string' ? body.grant.slice(0, 100) : null;

  // L39 : retour d'un lien d'accès (invitation, domaine). Le jeton Supabase prouve l'adresse ; il n'est
  // utilisé qu'ici, puis révoqué : le lecteur ne garde que l'accès (grant) rendu par demo_gate.
  let email: string | null = null;
  const accessToken =
    typeof body.accessToken === 'string' && body.accessToken.length <= MAX_TOKEN ? body.accessToken : null;
  if (accessToken && isAccessLink(accessToken)) {
    // Lien copié par un éditeur : jeton signé pour cette démo et cette adresse, sans compte ni session
    email = await deps.linkEmail(demoId, accessToken);
  } else if (accessToken) {
    // Jeton d'une session ouverte par un lien d'accès : adresse confirmée seulement, puis session révoquée
    email = await deps.sessionEmail(accessToken);
  }

  const gate = await deps.gate({
    p_demo: demoId,
    p_password: password,
    p_grant: grant,
    p_client: await deps.clientKey(demoId),
    p_email: email,
  });
  if (!gate) return { status: 500, body: { error: 'gate_failed' } };
  if (gate.status !== 'ok') {
    await deps.pause();
    return { status: 200, body: gate };
  }

  const published = await deps.manifest(demoId);
  if (published === null) {
    await deps.pause();
    return { status: 200, body: { status: 'not_found' } };
  }
  let manifest: Record<string, unknown>;
  try {
    manifest = JSON.parse(published);
  } catch {
    return { status: 200, body: { status: 'not_found' } };
  }

  fixedWhenMasked(manifest);

  // Toutes les ressources relatives du manifeste (« assets/… » : images des étapes, et toute image
  // publiée ajoutée plus tard) → URL signées. Les URL absolues (logo du bucket public « branding »,
  // liens externes) sont laissées telles quelles.
  const paths = new Set<string>();
  collect(manifest, paths);
  const signed = new Map<string, string>();
  if (paths.size) {
    const urls = await deps.sign(
      [...paths].map((p) => `${demoId}/${p}`),
      SIGN_TTL,
    );
    for (const u of urls ?? [])
      if (u.path && u.signedUrl) signed.set(u.path.slice(demoId.length + 1), u.signedUrl);
  }
  manifest = replaceAssets(manifest, signed) as typeof manifest;
  // L26-08 : mesure des visites de l'espace (désactivée : le lecteur ne crée aucun identifiant)
  const ws =
    typeof manifest.workspaceId === 'string' && UUID.test(manifest.workspaceId) ? manifest.workspaceId : null;
  const measure = ws ? await deps.workspace(ws) : null;
  const visitMeasure = measure ? measure.visit_measure !== false : true;
  return { status: 200, body: { ...gate, manifest, visitMeasure } };
}
