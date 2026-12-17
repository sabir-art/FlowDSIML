// Assistant agent, lot A2 : route de la tâche `agent` de la fonction `ai` (docs/tech/assistant-agent.md §1.1, §2.3,
// §5.1). Membre de l'espace (un Lecteur est en lecture seule), modèle et niveau contrôlés contre le menu et le
// plafond, historique validé et masqué, puis runAgent en SSE. Le fournisseur réel viendra avec la clé ; d'ici là,
// seul le faux fournisseur (AGENT_FAKE_PROVIDER=1) répond, sinon 503 UNAVAILABLE.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { demoLinks } from '../_shared/ai/linkTrust.ts';
import { corsHeaders } from '../_shared/cors.ts';
import {
  autoMenuOf,
  autoPickLevel,
  effortError,
  isAgentLevel,
  requested,
  type AutoRules,
  type EffortCapResult,
} from '../_shared/ai/assistant.ts';
import {
  cleanMessages,
  fileIds,
  runAgent,
  withFileData,
  type AgentMode,
  type AgentProvider,
  type HelpCard,
} from '../_shared/ai/agent.ts';
import { systemPrompt } from '../_shared/ai/agentPrompt.ts';
import type { Confirmation } from '../_shared/ai/agent.ts';
import { fakeAgentProvider } from '../_shared/ai/providers/agentFake.ts';
import KB_FR from '../_shared/ai/help-kb.fr.json' with { type: 'json' };
import KB_EN from '../_shared/ai/help-kb.en.json' with { type: 'json' };
import { redact } from './lib.ts';
import { dataBlock, type FileKind } from '../_shared/ai/attachments.ts';
import { filesAllowed } from '../agent-file/route.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODES: AgentMode[] = ['ask', 'apply', 'read'];

export interface AgentRouteCtx {
  admin: SupabaseClient;
  json: (status: number, body: unknown) => Response;
  menu: (ws: string) => Promise<{
    menu: Array<{ id: string }>;
    all: Array<{ id: string }>;
    rules: AutoRules;
    effort: EffortCapResult;
  }>;
  /** Fournisseur donné tel quel (tests). */
  provider?: AgentProvider | null;
  /**
   * Fournisseur réel, résolu à la demande : l'adaptateur Anthropic sur la clé de l'assistant (coffre, puis
   * ANTHROPIC_API_KEY) ; null sans clé. `AGENT_FAKE_PROVIDER=1` passe avant (développement, e2e).
   */
  providerFor?: () => Promise<AgentProvider | null>;
  /** Variables de la fonction (Deno.env par défaut ; remplacé dans les tests). */
  env?: (name: string) => string | undefined;
}

export async function agentRoute(req: Request, body: Record<string, unknown>, ctx: AgentRouteCtx) {
  const { admin, json } = ctx;
  const ws = String(body.ws ?? '');
  const demo = String(body.demo ?? '');
  if (!UUID.test(ws) || !UUID.test(demo)) return json(400, { error: 'BAD_REQUEST' });
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const uid = u.user?.id;
  if (!uid) return json(403, { error: 'FORBIDDEN' });
  const { data: m } = await admin
    .from('members')
    .select('role')
    .eq('workspace_id', ws)
    .eq('user_id', uid)
    .maybeSingle();
  if (!m) return json(403, { error: 'FORBIDDEN' });

  // Secret du jeton de demande : obligatoire, sans valeur par défaut ; sans lui, la tâche refuse (jamais de jeton
  // non signé). Le message reste générique côté navigateur, la cause est écrite dans les journaux du serveur.
  const env = ctx.env ?? ((k: string) => Deno.env.get(k));
  const secret = env('AGENT_RUN_SECRET') ?? '';
  if (secret.length < 16) {
    console.error('agent: AGENT_RUN_SECRET manquant ou trop court (coffre de la fonction ai)');
    return json(503, { error: 'UNAVAILABLE' });
  }
  const provider =
    env('AGENT_FAKE_PROVIDER') === '1'
      ? fakeAgentProvider
      : (ctx.provider ?? (ctx.providerFor ? await ctx.providerFor() : null));
  if (!provider) {
    console.error('agent: aucune clé Anthropic (coffre ou ANTHROPIC_API_KEY)');
    return json(503, { error: 'UNAVAILABLE' });
  }

  const level = body.effort === undefined ? 'balanced' : body.effort;
  const mode = body.mode === undefined ? 'ask' : body.mode;
  if (!isAgentLevel(level) || !MODES.includes(mode as AgentMode)) return json(400, { error: 'BAD_REQUEST' });
  const lang = body.lang === 'en' ? 'en' : 'fr';
  const cleaned = cleanMessages(body.messages, (s) => redact(s).text);
  if (!cleaned) return json(400, { error: 'BAD_MESSAGES' });
  // AGENT-01 §4.1 (c) : fichiers joints, relus à chaque tour (contenu déjà masqué par agent-file), ceux de la personne
  // pour cette démo, non expirés. Réglage d'espace coupé : la demande est refusée, aucun crédit n'est consommé.
  let messages = cleaned;
  const ids = fileIds(cleaned);
  if (ids.length) {
    const w = await admin.from('workspaces').select('settings').eq('id', ws).maybeSingle();
    if (w.error) return json(500, { error: 'SERVER' });
    if (!filesAllowed(w.data?.settings)) return json(403, { error: 'FILES_OFF' });
    const { data: rows, error } = await admin
      .from('agent_files')
      .select('id, name, kind, pages, content')
      .in('id', [...new Set(ids)])
      .eq('user_id', uid)
      .eq('demo_id', demo)
      .gt('expires_at', new Date().toISOString());
    if (error) return json(500, { error: 'SERVER' });
    const data = new Map<string, string>();
    for (const r of (rows ?? []) as Array<{
      id: string;
      name: string;
      kind: FileKind;
      pages: number | null;
      content: string;
    }>)
      data.set(r.id, dataBlock(r));
    messages = withFileData(cleaned, data);
  }
  const run = typeof body.run === 'string' ? body.run : undefined;
  // AGENT-01 §4.1 « Mode Plan » : booléen facultatif ; il ne fait que restreindre (aucune modification sans plan lancé)
  if (body.plan !== undefined && typeof body.plan !== 'boolean') return json(400, { error: 'BAD_REQUEST' });
  const plan = body.plan === true;
  // Confirmations des actions C (§3.2) : au plus 25 par tour, champs courts ; une forme inattendue est refusée
  const confirms = body.confirms === undefined ? [] : body.confirms;
  if (
    !Array.isArray(confirms) ||
    confirms.length > 25 ||
    !confirms.every(
      (c) =>
        typeof c === 'object' &&
        c !== null &&
        typeof c.id === 'string' &&
        c.id.length <= 64 &&
        typeof c.value === 'string' &&
        c.value.length <= 200 &&
        typeof c.at === 'number' &&
        typeof c.label === 'string' &&
        c.label.length <= 200,
    )
  ) {
    return json(400, { error: 'BAD_REQUEST' });
  }

  // Premier tour : modèle et niveau contrôlés contre le menu de l'espace et le plafond (comme l'assistant, A1a) ;
  // tours suivants : ceux du jeton
  let model = '';
  if (!run) {
    const asst = await ctx.menu(ws);
    const want = requested(String(body.model ?? 'auto'), asst.menu);
    if (!want) return json(403, { error: 'MODEL' });
    const bad = effortError(level, asst.effort.cap, want.auto ? null : want.model);
    if (bad) return json(bad === 'EFFORT' ? 403 : 400, { error: bad });
    model =
      (want.auto ? autoPickLevel(asst.rules, autoMenuOf(asst.menu, asst.all), level) : want.model) ?? '';
    if (!model) return json(503, { error: 'UNAVAILABLE' });
  }

  const rpcErr = (e: { message?: string } | null) => {
    if (e) throw new Error(e.message ?? 'SERVER');
  };
  const reply = await runAgent(
    {
      ws,
      demo,
      user: uid,
      role: String(m.role),
      lang,
      level,
      mode: mode as AgentMode,
      model,
      messages,
      run,
      confirms: confirms as Confirmation[],
      plan,
    },
    {
      secret,
      now: () => Date.now(),
      provider,
      cards: ((lang === 'en' ? KB_EN : KB_FR) as { cards: HelpCard[] }).cards,
      system: systemPrompt,
      policy: async () => {
        const { data } = await admin.rpc('agent_zone_levels');
        return (data ?? {}) as Record<string, 'none' | 'L' | 'M' | 'C'>;
      },
      reserve: async (lvl, md) => {
        const { data, error } = await admin.rpc('ai_reserve_run', {
          p_ws: ws,
          p_user: uid,
          p_demo: demo,
          p_level: lvl,
          p_mode: md,
        });
        rpcErr(error);
        const r = data as { runId: string; mode: AgentMode };
        return { runId: r.runId, mode: r.mode };
      },
      turn: async (runId) => rpcErr((await admin.rpc('ai_run_turn', { p_run: runId, p_user: uid })).error),
      end: async (runId, status, refund) =>
        rpcErr(
          (await admin.rpc('ai_run_end', { p_run: runId, p_user: uid, p_status: status, p_refund: refund }))
            .error,
        ),
      // AGENT-01 §1 bis : domaines de capture de l'espace et champs de lien de la démo, lus en base à chaque tour
      knownSources: async () => {
        const [w, st, hs] = await Promise.all([
          admin.from('workspaces').select('settings').eq('id', ws).maybeSingle(),
          admin.from('steps').select('title, body, cta, options').eq('demo_id', demo).is('deleted_at', null),
          admin.from('hotspots').select('title, body, action, cta').eq('demo_id', demo),
        ]);
        if (w.error || st.error || hs.error) throw new Error('SERVER');
        const settings = (w.data?.settings ?? {}) as { htmlCapture?: { domains?: unknown } };
        const domains = Array.isArray(settings.htmlCapture?.domains) ? settings.htmlCapture.domains : [];
        return {
          captureDomains: domains.filter((d): d is string => typeof d === 'string'),
          links: demoLinks(st.data ?? [], hs.data ?? []),
        };
      },
      // AGENT-01 §1 quater : la variable sert-elle dans une autre démo de l'espace (corbeille exclue) ?
      variableElsewhere: async (key) => {
        if (!/^[a-z][a-z0-9_]{0,39}$/.test(key)) return false;
        const re = new RegExp(`\\{\\{\\s*${key}\\s*(\\|[^}]*)?\\}\\}`);
        const like = `title.ilike.%${key}%,body.ilike.%${key}%`;
        const [st, hs] = await Promise.all([
          admin
            .from('steps')
            .select('title, body')
            .eq('workspace_id', ws)
            .neq('demo_id', demo)
            .is('deleted_at', null)
            .or(like),
          admin.from('hotspots').select('title, body').eq('workspace_id', ws).neq('demo_id', demo).or(like),
        ]);
        if (st.error || hs.error) throw new Error('SERVER');
        return [...(st.data ?? []), ...(hs.data ?? [])].some((r) =>
          re.test(`${r.title ?? ''} ${r.body ?? ''}`),
        );
      },
      commit: async (usage) =>
        rpcErr(
          (
            await admin.rpc('ai_commit', {
              p_ws: ws,
              p_user: uid,
              p_input: usage.input,
              p_output: usage.output,
            })
          ).error,
        ),
    },
    req.signal,
  );
  if ('status' in reply) return json(reply.status, reply.body);
  return new Response(reply.stream, {
    headers: {
      ...corsHeaders,
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    },
  });
}
