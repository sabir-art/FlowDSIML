/**
 * Faux Supabase pour les tests e2e de l'app web : intercepte les requêtes de supabase-js
 * (page.route) et répond depuis un état en mémoire. Couvre le sous-ensemble utilisé par l'app :
 * filtres eq/is/in/ilike, embed members → workspaces, insert/update/delete, quelques RPC, Storage.
 * Ce n'est PAS un substitut aux tests pgTAP (RLS) : il valide l'interface.
 */
const { installe } = require('./_calme.cjs');
const { refusDeForme } = require('./_formes-base.cjs');
const fs = require('fs');
/** r093 : colonnes lisibles par un membre connecté (grant select (…) dans supabase/migrations). */
const COLUMN_GRANTS = {
  training_centers: [
    'workspace_id',
    'slug',
    'draft',
    'published',
    'published_at',
    'access_mode',
    'password_changed_at',
    'updated_at',
    'public_page',
    'public_page_enabled',
    'catalog_notice',
  ],
  api_keys: [
    'id',
    'workspace_id',
    'created_by',
    'name',
    'scopes',
    'last4',
    'created_at',
    'expires_at',
    'revoked_at',
    'last_used_at',
  ],
  demo_access: [
    'demo_id',
    'workspace_id',
    'mode',
    'password_changed_at',
    'ask_email',
    'expires_at',
    'updated_at',
    'locked_by_rules',
    'domains',
  ],
};

/** L62 §8 : voix fictives d'un compte du service de voix (aucun nom ni identifiant réel). */
const FAKE_VOICES = [
  ['voixFrF0000001', 'Camille', 'f', 'parisien', 'chaleureux', ['fr', 'en']],
  ['voixFrM0000001', 'Antoine', 'm', 'québécois', 'posé', ['fr']],
  ['voixFrF0000002', 'Élodie', 'f', '', 'narration', ['fr']],
  ['voixFrM0000002', 'Hugo', 'm', 'belge', 'dynamique', ['fr']],
  ['voixEnF0000001', 'Aria', 'f', 'américain', 'calme', ['en']],
  ['voixEnM0000001', 'George', 'm', 'britannique', 'narration', ['en', 'fr']],
  ['voixEnM0000002', 'Liam', 'm', 'américain', 'énergique', ['en']],
  ['voixEsF0000001', 'Lucía', 'f', 'castillan', 'vif', ['es']],
  ['voixNeutre0001', 'Sam', 'n', '', 'neutre', ['en']],
].map(([id, name, gender, accent, style, langs], i) => ({
  id,
  name,
  gender,
  accent,
  style,
  langs,
  recommended: false,
  own: i > 5,
}));
const path = require('path');
const crypto = require('crypto');

// Hôtes fictifs (captures) : l'app et le lecteur sont lancés avec VITE_SUPABASE_URL=HOST et
// VITE_PLAYER_URL=PUBLIC_PLAYER ; PUBLIC_PLAYER est servi par le lecteur local (LOCAL_PLAYER).
const HOST = process.env.FAKE_SUPABASE_HOST || 'https://api.tutoclick.example';
const PUBLIC_PLAYER =
  process.env.PUBLIC_PLAYER_URL || process.env.VITE_PLAYER_URL || 'https://demos.tutoclick.example';
const LOCAL_PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const STORAGE_KEY = `sb-${new URL(HOST).hostname.split('.')[0]}-auth-token`;
/** Messageries grand public refusées comme domaine (extrait de mail_domain_ok, migration 20261125090000). */
const PUBLIC_MAILBOXES = [
  'gmail.com',
  'googlemail.com',
  'yahoo.fr',
  'hotmail.fr',
  'outlook.fr',
  'orange.fr',
  'free.fr',
  'laposte.net',
];

function b64url(o) {
  return Buffer.from(JSON.stringify(o)).toString('base64url');
}
function fakeJwt(user) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp: now + 3600, iat: now })}.sig`;
}

/** L26-04 : modèles livrés, lus dans la migration (une seule source). */
/** L27 : styles livrés, lus dans la migration (identiques à presets.ts). */
function builtinStyles() {
  const sql = fs.readFileSync(
    path.join(__dirname, '../../../supabase/migrations/20261122090000_marque_regles.sql'),
    'utf8',
  );
  const out = {};
  for (const m of sql.matchAll(/\('([a-z]+)', \d+, '(\{.*?\})'\)/g))
    out[m[1]] = JSON.parse(m[2].replace(/''/g, "'"));
  return out;
}
let currentUserId = null;

/** L30 : état de l'Assistance IA du faux Supabase (désactivée par défaut, comme en base). */
function aiState(state) {
  // Un test peut ne donner qu'une partie de l'état (ex. { enabled: true }) : le reste vient des défauts
  if (state.ai && !state.ai.features) {
    const partial = state.ai;
    state.ai = undefined;
    return Object.assign(aiState(state), partial);
  }
  return (state.ai ||= {
    enabled: false,
    features: {
      write: true,
      translate: true,
      suggest: true,
      generate: true,
      dataset: true,
      chart: true,
      assistant: true,
      agentFiles: true,
      // L30b : voix et sous-titres décochés par défaut (consentement séparé)
      voice: false,
      captions: false,
    },
    used: 12,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    workspaceQuotaReached: false,
    userQuotaReached: false,
    ttsUsed: 0,
    ttsQuota: 300,
    sttUsed: 0,
    sttQuota: 300,
    renewsOn: '2026-12-01',
    canEdit: true,
    canManage: true,
  });
}

function builtinTemplates() {
  const sql = fs.readFileSync(
    path.join(__dirname, '../../../supabase/migrations/20261121090000_modeles.sql'),
    'utf8',
  );
  const re =
    /\('([a-z-]+)', '((?:[^']|'')*)',\s*'((?:[^']|'')*)',\s*'([a-z]+)', '([a-z-]+)', \$j\$([\s\S]*?)\$j\$::jsonb\)/g;
  const out = [];
  let m;
  let i = 0;
  while ((m = re.exec(sql))) {
    out.push({
      id: `tpl-${m[1]}`,
      workspace_id: null,
      builtin_key: m[1],
      name: m[2].replace(/''/g, "'"),
      description: m[3].replace(/''/g, "'"),
      category: m[4],
      icon: m[5],
      structure: JSON.parse(m[6]),
      with_captures: false,
      created_by: null,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
      updated_at: new Date(Date.UTC(2026, 0, 1, 0, 0, i++)).toISOString(),
    });
  }
  return out;
}

/**
 * L27 (a) : ticket d'export, comme export_begin : {ok, id} ou {ok: false, code} ; le refus de la règle est écrit au
 * journal. state.exportRefuse force un code (ex. 'RATE_LIMIT', sans ligne) ; state.exportLog garde les lignes.
 */
function exportBegin(state, demoId, format) {
  const t = state.tables;
  const demo = t.demos.find((x) => x.id === demoId);
  if (!demo) return { ok: false, code: 'FORBIDDEN' };
  if (state.exportRefuse)
    return {
      ok: false,
      code: state.exportRefuse,
      ...(state.exportRefuseMinutes ? { minutes: state.exportRefuseMinutes } : {}),
    };
  const rule = t.share_rules.find((x) => x.workspace_id === demo.workspace_id);
  const refused = rule && rule.exports_allowed === false;
  if (!refused && (demo.status !== 'published' || !demo.current_version_id))
    return { ok: false, code: 'NOT_PUBLISHED' };
  const row = {
    id: `00000000-0000-4000-8000-${String((state.exportLog ||= []).length + 1).padStart(12, '0')}`,
    workspace_id: demo.workspace_id,
    demo_id: demo.id,
    demo_title: demo.title,
    version_id: demo.current_version_id,
    format,
    origin: 'client',
    actor_id: currentUserId,
    result: refused ? 'refused' : 'ok',
    reason: refused ? 'rule' : null,
    created_at: new Date().toISOString(),
  };
  state.exportLog.push(row);
  return refused ? { ok: false, code: 'RULE_EXPORTS' } : { ok: true, id: row.id };
}

function seed() {
  const user = {
    id: 'u-alice',
    email: 'alice@example.com',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  };
  const ws = {
    id: 'ws-1',
    name: 'Acme',
    slug: 'acme',
    plan_code: 'pro',
    logo_path: null,
    brand_primary: null,
    brand_accent: null,
    settings: {},
    visit_measure: true,
    visit_gap_minutes: 30,
    created_by: user.id,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
  const now = new Date().toISOString();
  const demo = {
    id: '0b5c1f0e-0000-4000-8000-000000000001',
    workspace_id: ws.id,
    folder_id: null,
    title: 'Démo CRM',
    status: 'draft',
    theme_id: null,
    settings: {},
    cover_path: null,
    current_version_id: null,
    created_by: user.id,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
  const step = (id, position, extra) => ({
    id,
    demo_id: demo.id,
    workspace_id: ws.id,
    position,
    chapter_id: null,
    kind: 'image',
    image_path: `${ws.id}/${demo.id}/${id}.png`,
    image_width: 1100,
    image_height: 750,
    snapshot_path: null,
    title: `Écran ${position + 1}`,
    body: '',
    zoom: null,
    blurs: [],
    gate_form_id: null,
    cta: null,
    page_url: 'https://app.example.com/',
    page_title: 'App',
    element_meta: {},
    created_at: now,
    updated_at: now,
    ...extra,
  });
  return {
    user,
    tables: {
      profiles: [
        { id: user.id, full_name: 'Alice', avatar_url: null, locale: 'fr', created_at: now, updated_at: now },
      ],
      workspaces: [ws],
      members: [{ workspace_id: ws.id, user_id: user.id, role: 'owner', created_at: now }],
      invitations: [],
      demos: [
        demo,
        {
          ...demo,
          id: '0b5c1f0e-0000-4000-8000-000000000002',
          title: 'Onboarding',
          status: 'published',
          current_version_id: 'v-2',
        },
      ],
      steps: [
        step('s1', 0),
        step('s2', 1, { blurs: [{ x: 0.6, y: 0.1, w: 0.2, h: 0.06 }] }),
        step('s3', 2, { kind: 'text', image_path: null, title: 'Merci !', body: 'Réservez une **démo**' }),
      ],
      hotspots: [
        {
          id: 'h1',
          step_id: 's1',
          demo_id: demo.id,
          workspace_id: ws.id,
          // Calé sur le bouton « + Nouvelle opportunité » de la capture fictive (fixture.png)
          x: 0.243,
          y: 0.352,
          w: 0.208,
          h: 0.07,
          title: 'Créez une opportunité',
          body: 'Bienvenue chez {{company|vous}} : cliquez sur « + Nouvelle opportunité ».',
          placement: 'auto',
          action: { type: 'next' },
          cta: null,
          pulse: true,
          position: 0,
          created_at: now,
          updated_at: now,
        },
      ],
      chapters: [],
      forms: [],
      quiz_questions: [],
      demo_templates: builtinTemplates(),
      onboarding_prefs: [],
      learn_progress: [],
      variables: [
        {
          id: 'var-1',
          workspace_id: ws.id,
          key: 'company',
          label: 'Entreprise',
          default_value: 'votre entreprise',
        },
      ],
      folders: [],
      // L27 : ligne du style livré par défaut (« dsi »), comme la création d'un espace
      themes: [
        {
          id: 'th-default',
          workspace_id: ws.id,
          name: 'Par défaut',
          tokens: builtinStyles().dsi,
          is_default: true,
          builtin_key: 'dsi',
          created_by: null,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      share_links: [],
      demo_access: [],
      demo_access_invites: [],
      share_rules: [],
      folder_members: [],
      demo_addresses: [],
      leads: [
        {
          id: 'l1',
          workspace_id: ws.id,
          demo_id: '0b5c1f0e-0000-4000-8000-000000000002',
          version_id: 'v-2',
          link_id: null,
          visitor_id: 'v1',
          email: 'prospect@globex.example',
          fields: { company: 'Globex' },
          consent: true,
          created_at: now,
        },
      ],
      demo_versions: [],
      plans: [
        {
          code: 'free',
          name: 'Free',
          sort: 0,
          limits: {
            published_demos: 3,
            members: 2,
            steps_per_demo: 30,
            remove_branding: false,
            lead_forms: false,
            analytics_retention_days: 30,
          },
        },
        {
          code: 'pro',
          name: 'Pro',
          sort: 1,
          limits: {
            published_demos: 25,
            members: 5,
            steps_per_demo: 100,
            remove_branding: true,
            lead_forms: true,
            analytics_retention_days: 365,
          },
        },
        {
          code: 'business',
          name: 'Business',
          sort: 2,
          limits: {
            published_demos: null,
            members: 25,
            steps_per_demo: null,
            remove_branding: true,
            lead_forms: true,
            analytics_retention_days: 730,
          },
        },
        {
          code: 'enterprise',
          name: 'Enterprise',
          sort: 3,
          limits: {
            share_rules: true,
            published_demos: null,
            members: null,
            steps_per_demo: null,
            remove_branding: true,
            lead_forms: true,
            analytics_retention_days: 1095,
          },
        },
      ],
    },
    calls: [],
    storage: {},
    events: [],
  };
}

function matches(row, key, op, val) {
  const v = row[key];
  switch (op) {
    case 'eq':
      return String(v) === val;
    case 'neq':
      return String(v) !== val;
    case 'is':
      return val === 'null' ? v === null || v === undefined : String(v) === val;
    case 'not': {
      // not.is.null (AGENT-03 : lignes rétablissables)
      const i = val.indexOf('.');
      return !matches(row, key, val.slice(0, i), val.slice(i + 1));
    }
    case 'gt':
      return v != null && String(v) > val;
    case 'in':
      return val
        .replace(/^\(|\)$/g, '')
        .split(',')
        .map((s) => s.replace(/^"|"$/g, ''))
        .includes(String(v));
    case 'ilike':
      return new RegExp(
        '^' +
          val
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*')
            .replace(/%/g, '.*') +
          '$',
        'i',
      ).test(String(v ?? ''));
    default:
      return true;
  }
}

/**
 * FAKE_LATENCY_MS=800 : chaque réponse attend ce délai, comme sur un réseau lent. Sert à débusquer les tests qui lisent
 * l'écran avant la fin d'un chargement (méthode : docs/tech/ci-etapes-rouges.md). 0 par défaut.
 */
const LATENCY = Number(process.env.FAKE_LATENCY_MS) || 0;

async function install(page, state = seed()) {
  installe(page, HOST);
  const png = fs.readFileSync(path.join(__dirname, 'fixture.png'));
  const t = state.tables;
  currentUserId = state.user?.id ?? null;
  const json = (route, status, body, headers = {}) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', ...headers },
      body: JSON.stringify(body),
    });

  // state.signedOut : visiteur non connecté (écrans d'authentification), identifiants refusés
  if (!state.signedOut)
    await page.addInitScript(
      ([key, session]) => localStorage.setItem(key, JSON.stringify(session)),
      [
        STORAGE_KEY,
        {
          access_token: fakeJwt(state.user),
          refresh_token: 'r',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: state.user,
        },
      ],
    );

  // Adresse publique fictive du lecteur (codes d'intégration, liens, aperçus) servie par le lecteur local
  await page.route(`${PUBLIC_PLAYER}/**`, async (route) => {
    const u = new URL(route.request().url());
    try {
      // Le serveur de dev ferme une connexion après 5 s de repos. Réutilisée à cet instant, elle est coupée (ECONNRESET) : la
      // demande est rejouée. Sans cela, un seul fichier perdu et le lecteur ne démarre pas (aperçu blanc)
      const res = await route.fetch({ url: `${LOCAL_PLAYER}${u.pathname}${u.search}`, maxRetries: 3 });
      // Attendue ici : la page peut se fermer entre les deux, et un rejet hors du « try » arrêterait tout le test
      return await route.fulfill({ response: res });
    } catch {
      return route.abort().catch(() => {});
    }
  });

  await page.route(`${HOST}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const method = req.method();
    if (method === 'OPTIONS')
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
      });
    if (LATENCY) await new Promise((r) => setTimeout(r, LATENCY));
    const body =
      req.postData() && (req.headers()['content-type'] || '').includes('json')
        ? JSON.parse(req.postData())
        : null;
    state.calls.push({ method, path: p, query: url.search, body });

    // AGENT-01 §4.1 (c) : fonction agent-file (fichiers joints). Comme route.ts : réglage d'espace, refus rendus par le
    // serveur (state.agentFileRefuse : { nom: raison }), données masquées comptées (adresses e-mail), effacement à
    // la fermeture (state.agentFilesCleared). state.agentFileDown : le serveur ne répond pas (échec réseau) ;
    // state.agentFileDelay : réponse retardée (vérification en cours).
    // state.agentFiles garde les fichiers reçus (nom, type, contenu reçu) pour les vérifications.
    if (p.startsWith('/functions/v1/agent-file')) {
      if (state.agentFileDown) return route.abort();
      if (state.agentFileDelay) await new Promise((res) => setTimeout(res, state.agentFileDelay));
      if (body && body.action === 'clear') {
        state.agentFilesCleared = (state.agentFilesCleared || 0) + 1;
        state.agentFiles = [];
        return json(route, 200, { ok: true });
      }
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('latin1');
      const name = Buffer.from((/filename="([^"]*)"/.exec(raw) || [])[1] || '', 'latin1').toString('utf8');
      const content =
        (/filename="[^"]*"\r\nContent-Type: [^\r]*\r\n\r\n([\s\S]*?)\r\n--/.exec(raw) || [])[1] || '';
      const ai = aiState(state);
      if (!ai.enabled || ai.features.agentFiles === false)
        return json(route, 403, { error: 'FILES_OFF', reason: 'off' });
      const refuse = (state.agentFileRefuse || {})[name];
      if (refuse) return json(route, 422, { error: 'FILE_REFUSED', reason: refuse });
      // Images refusées pour cette mise en ligne (décision du 17/12), comme route.ts
      if (/\.(png|jpe?g|webp)$/i.test(name))
        return json(route, 422, { error: 'FILE_REFUSED', reason: 'image' });
      const ext = (/\.([a-z0-9]+)$/i.exec(name) || [])[1] || 'png';
      const kind =
        { jpg: 'jpeg', pdf: 'pdf', txt: 'txt', md: 'md', csv: 'csv', webp: 'webp', jpeg: 'jpeg' }[ext] ||
        'png';
      const pages = kind === 'pdf' ? (content.match(/\/Type\s*\/Page(?![a-z])/gi) || []).length : null;
      const masked = (content.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).length;
      const id = `00000000-0000-4000-8000-${String(1 + (state.agentFiles || []).length).padStart(12, 'f')}`;
      (state.agentFiles ||= []).push({ id, name, kind, content });
      return json(route, 200, { id, kind, pages, masked });
    }

    // L11 : Edge Function open-demo (accès décidé côté serveur, manifeste servi par la fonction)
    if (p.startsWith('/functions/v1/open-demo')) {
      const req0 = JSON.parse(req.postData() || '{}');
      const id = req0.demoId;
      const f = state.storage[`published/${id}/latest.json`];
      const demo = state.tables.demos.find((d) => d.id === id);
      if (!f || !demo) return json(route, 200, { status: 'not_found' });
      const ws = state.tables.workspaces.find((w) => w.id === demo.workspace_id);
      const info = {
        title: demo.title,
        workspace: ws?.name ?? '',
        website: ws?.settings?.websiteUrl ?? null,
      };
      const acc = (state.tables.demo_access || []).find((a) => a.demo_id === id);
      if (acc?.expires_at && new Date(acc.expires_at) <= new Date())
        return json(route, 200, { ...info, status: 'expired', expiredAt: acc.expires_at });
      // Comme la fonction : toute ressource relative « assets/… » devient une URL signée
      const sign = (v) =>
        typeof v === 'string'
          ? /^assets\/[\w.-]+$/.test(v)
            ? `${HOST}/storage/v1/object/sign/published/${id}/${v}?token=t`
            : v
          : Array.isArray(v)
            ? v.map(sign)
            : v && typeof v === 'object'
              ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sign(x)]))
              : v;
      const ok = (extra = {}) =>
        json(route, 200, { ...info, ...extra, status: 'ok', manifest: sign(JSON.parse(f.data.toString())) });
      if (!acc || acc.mode === 'link') return ok();
      state.grants = state.grants || {};
      // L39 : invitation ou domaine ; jeton de lien factice « fake-token:<adresse> » (vérifié par la fonction)
      if (acc.mode === 'invite' || acc.mode === 'domain') {
        const allowed = (e) =>
          acc.mode === 'invite'
            ? (state.tables.demo_access_invites || []).some((i) => i.demo_id === id && i.email === e)
            : (acc.domains || []).includes(e.split('@')[1]);
        const extra =
          acc.mode === 'domain' ? { mode: acc.mode, domains: acc.domains || [] } : { mode: acc.mode };
        const g = req0.grant && state.grants[req0.grant];
        if (g && g.id === id && allowed(g.email)) return ok({ mode: acc.mode });
        const tok = typeof req0.accessToken === 'string' ? req0.accessToken : '';
        state.accessTokensSeen = [...(state.accessTokensSeen || []), tok].filter(Boolean);
        const email = tok.startsWith('fake-token:') ? tok.slice(11) : null;
        if (email) {
          if (!allowed(email)) return json(route, 200, { ...info, ...extra, status: 'email_not_allowed' });
          const grant = `grant-mail-${Object.keys(state.grants).length + 1}`;
          state.grants[grant] = { id, email };
          const inv = (state.tables.demo_access_invites || []).find(
            (i) => i.demo_id === id && i.email === email,
          );
          if (inv) inv.opened_at = inv.opened_at || new Date().toISOString();
          return ok({ mode: acc.mode, grant, grantDays: 7 });
        }
        return json(route, 200, { ...info, ...extra, status: 'email_required' });
      }
      if (req0.grant && state.grants[req0.grant] === id) return ok();
      if (!req0.password) return json(route, 200, { ...info, status: 'password_required' });
      acc.failures = acc.failures || 0;
      if (acc.lockedUntil && acc.lockedUntil > Date.now())
        return json(route, 200, { ...info, status: 'locked', retryIn: 60 });
      if (req0.password === acc.password) {
        acc.failures = 0;
        const grant = `grant-${Object.keys(state.grants).length + 1}`;
        state.grants[grant] = id;
        return ok({ grant });
      }
      acc.failures++;
      if (acc.failures >= 5) {
        acc.failures = 0;
        acc.lockedUntil = Date.now() + 60_000;
        return json(route, 200, { ...info, status: 'locked', retryIn: 60 });
      }
      return json(route, 200, { ...info, status: 'password_wrong', remaining: 5 - acc.failures });
    }
    // L39 : liens d'accès (aucun envoi réel : les demandes sont notées dans state.accessEmails)
    if (p.startsWith('/functions/v1/access-email')) {
      const b = JSON.parse(req.postData() || '{}');
      state.accessEmails = state.accessEmails || [];
      const acc = (state.tables.demo_access || []).find((a) => a.demo_id === b.demoId);
      if (b.action === 'request') {
        if (acc?.mode === 'domain' && !(acc.domains || []).includes(String(b.email).split('@')[1]))
          return json(route, 200, { status: 'domain_refused' });
        state.accessEmails.push({ action: 'request', email: b.email });
        return json(route, 200, { status: 'sent' });
      }
      if (b.action === 'invite') {
        const limit = state.accessLimit ?? 10;
        const sent = b.emails.slice(0, limit);
        for (const e of sent) {
          const inv = state.tables.demo_access_invites.find((i) => i.demo_id === b.demoId && i.email === e);
          // L11 : le message part avec l'invitation (lu en base par la vraie fonction)
          state.accessEmails.push({ action: 'invite', email: e, message: inv?.message ?? null });
          if (inv) inv.last_sent_at = new Date().toISOString();
        }
        return json(route, 200, { sent, limited: b.emails.slice(limit), failed: [] });
      }
      if (b.action === 'link')
        return json(route, 200, {
          url: `${PUBLIC_PLAYER}/?acces=${b.demoId}#access_token=fake-token:${b.email}`,
        });
      return json(route, 400, { error: 'bad_action' });
    }
    // E-mails P2 : résumé par e-mail. state.brevoKey simule la présence de BREVO_API_KEY (option
    // disponible) ; state.unsubTokens les jetons de désinscription valables. Aucun envoi réel.
    if (p.startsWith('/functions/v1/notify-email')) {
      const b = JSON.parse(req.postData() || '{}');
      if (b.action === 'status') return json(route, 200, { available: !!state.brevoKey });
      if (b.action === 'unsubscribe') {
        const owner = (state.unsubTokens || {})[b.token];
        if (!owner) return json(route, 200, { ok: false });
        const row = (state.tables.notification_settings ||= []).find((x) => x.user_id === owner);
        if (row) row.email = false;
        return json(route, 200, { ok: true });
      }
      return json(route, 400, { error: 'bad_action' });
    }
    // E-mails P1 : invitations d'équipe. Aucun envoi réel : faux transport (state.inviteEmails) ;
    // state.inviteTransport = 'fail' simule l'échec, state.existingAccounts les comptes confirmés
    // (notification et e-mail direct de TutoClick, state.directEmails), state.emailBudget le compteur
    // du jour (150 au plus).
    if (p.startsWith('/functions/v1/invite-email')) {
      const b = JSON.parse(req.postData() || '{}');
      state.inviteEmails = state.inviteEmails || [];
      const results = (b.invitations || []).map((id) => {
        const inv = state.tables.invitations.find((i) => i.id === id);
        if (!inv) return { id, status: 'not_found' };
        if (inv.sent_at) return { id, status: 'sent_before' };
        const hour = state.tables.invitations.filter(
          (i) => i.sent_at && Date.parse(i.sent_at) > Date.now() - 3600_000,
        ).length;
        if (hour >= 20) return { id, status: 'rate_limit' };
        // Comme la base : budget pris avant de savoir s'il y a un compte, même réponse dans les deux cas
        if ((state.emailBudget ?? 0) >= 150) return { id, status: 'budget' };
        if ((state.existingAccounts || []).includes(inv.email)) {
          state.emailBudget = (state.emailBudget ?? 0) + 1;
          inv.sent_at = new Date().toISOString();
          (state.directEmails ||= []).push({ email: inv.email, link: `#/invite/${inv.token}` });
          return { id, status: 'sent' };
        }
        // INVITE-01 §7.1 : comme invite_send_failed, la raison est gardée (« Pas envoyée »)
        if (state.inviteTransport === 'fail') {
          inv.send_error = 'unavailable';
          return { id, status: 'failed' };
        }
        inv.send_error = null;
        state.emailBudget = (state.emailBudget ?? 0) + 1;
        inv.sent_at = new Date().toISOString();
        state.inviteEmails.push({
          email: inv.email,
          redirectTo: `${b.appUrl}?next=${encodeURIComponent(`/invite/${inv.token}`)}`,
          data: {
            workspace_name: state.tables.workspaces.find((w) => w.id === inv.workspace_id)?.name ?? '',
            inviter_name: state.tables.profiles.find((x) => x.id === state.user.id)?.full_name ?? '',
            demo_title: '',
          },
        });
        return { id, status: 'sent' };
      });
      return json(route, 200, { results });
    }
    // L49 §4.1 : nouvelle vérification Safe Browsing à la publication. state.flaggedUrls : adresses
    // signalées (simulées, aucun appel réel) ; comme le serveur, retire les autorisations concernées.
    if (p.startsWith('/functions/v1/html-recheck')) {
      const b = JSON.parse(req.postData() || '{}');
      const flagged = new Set(state.flaggedUrls || []);
      const blocked = [];
      const changed = [];
      for (const st of t.steps.filter((x) => x.demo_id === b.demoId && x.kind === 'html')) {
        const meta = st.html_meta || {};
        const hit = (st.html_ops || []).filter((o) => o.op === 'extlink' && flagged.has(o.value));
        if (!hit.length) continue;
        const sec = meta.security || {};
        const list = [...new Set([...(sec.blocked || []), ...hit.map((o) => o.value)])];
        st.html_meta = {
          ...meta,
          security: { ...sec, blocked: list, dangerousLinks: list.length, safeBrowsing: 'ok' },
        };
        st.html_ops = st.html_ops.filter((o) => !hit.includes(o));
        changed.push(st);
        for (const o of hit)
          blocked.push({
            stepId: st.id,
            text: (meta.links || []).find((l) => l.sel === o.sel)?.label || o.value,
          });
      }
      return json(route, 200, {
        status: 'ok',
        blocked,
        steps: changed.map((x) => ({ id: x.id, html_meta: x.html_meta, html_ops: x.html_ops })),
      });
    }
    // L23 : envoi immédiat (test, rejeu) ; résultat réglable par state.dispatchResult
    if (p.startsWith('/functions/v1/webhooks-dispatch')) {
      // ALERT-01 : test de la carte Slack (state.slackTestFails simule un refus de Slack)
      if (typeof body?.slack_test === 'number') {
        if (!state.slack?.url) return json(route, 404, { error: 'not_found' });
        if (!state.slackTestFails) state.slack.tests += 1;
        return json(route, 200, { ok: !state.slackTestFails });
      }
      const d = (t.webhook_deliveries || []).find(
        (x) => x.id === body?.delivery_id && x.status === 'pending',
      );
      if (!d) return json(route, 404, { error: 'not_found' });
      const r = { status: 200, duration_ms: 180, error: null, ...(state.dispatchResult || {}) };
      const ok = r.status >= 200 && r.status < 300;
      Object.assign(d, {
        status: ok ? 'success' : d.event_type === 'ping' ? 'failed' : 'pending',
        response_status: r.status,
        response_body: ok ? 'ok' : 'Not Found',
        duration_ms: r.duration_ms,
        error: r.error,
        finished_at: new Date().toISOString(),
      });
      return json(route, 200, { ...r, outcome: d.status });
    }
    // L18 : fonction media (dépôt multipart, suppression) ; type réel simulé d'après le nom du fichier
    // L30 : Assistance IA. state.ai = état renvoyé par ai_status ; state.aiReply(task, input) = résultat
    // (par défaut, texte suffixé) ; state.aiCalls garde les demandes reçues (vérifier ce qui part)
    if (p.startsWith('/functions/v1/ai') && String(body.action || '').startsWith('console_'))
      return aiConsole(state, body, route, json);
    // L41 étape 4 : menu de l'assistant (state.aiAssistant : liste de la Console simulée)
    // L41 étape 5 : menu filtré par l'espace (state.aiWsModels, null = tous les modèles proposés)
    // AGENT-01 A2b : tâche « agent » en SSE (fausses réponses scriptées, jamais de fournisseur). state.agentCalls garde
    // les demandes reçues ; state.agentScript(body, n) remplace le script ; state.agentDelay retarde la réponse
    // (pour Arrêter avant le flux) ; state.agentError rend une erreur avant le flux.
    // La tâche `assistant` est retirée du serveur (l'assistant de l'éditeur est l'agent) : BAD_TASK, comme la fonction
    if (p.startsWith('/functions/v1/ai') && body.task === 'assistant')
      return json(route, 400, { error: 'BAD_TASK' });
    if (p.startsWith('/functions/v1/ai') && body.task === 'agent') {
      (state.agentCalls ||= []).push(body);
      if (state.agentError) return json(route, state.agentError.status, { error: state.agentError.code });
      // Premier tour : modèle hors du menu de l'espace refusé (403 MODEL), comme agentRoute.ts
      if (!body.run && body.model && body.model !== 'auto' && !wsMenu(state).some((m) => m.id === body.model))
        return json(route, 403, { error: 'MODEL' });
      if (state.agentDelay) await new Promise((res) => setTimeout(res, state.agentDelay));
      const events = (state.agentScript || agentScript)(body, state.agentCalls.length, state);
      const frames = events.map(
        ([type, data], i) => `id: ${i + 1}\nevent: ${type}\ndata: ${JSON.stringify(data)}\n\n`,
      );
      return route
        .fulfill({
          status: 200,
          contentType: 'text/event-stream; charset=utf-8',
          headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
          body: frames.join(''),
        })
        .catch(() => {});
    }
    if (p.startsWith('/functions/v1/ai') && body.action === 'assistant_models')
      return json(route, 200, {
        result: {
          models: wsMenu(state),
          all: assistantMenu(state),
          chosen: wsChosen(state),
          // AGENT-01 §4.3 : plafond d'effort et son motif (state.aiEffort, par défaut aucun plafond)
          effort: state.aiEffort ?? { cap: 'deep', by: null },
        },
      });
    if (p.startsWith('/functions/v1/ai')) {
      (state.aiCalls ||= []).push(body);
      const ai = aiState(state);
      if (!ai.enabled) return json(route, 403, { error: 'AI_DISABLED' });
      // L41 étape 3 : fonction coupée par TutoClick (state.aiCut) : 503 UNAVAILABLE, rien n'est décompté
      const featureOf = {
        write_all: 'write',
        step_draft: 'write',
        voice_sample: 'voice',
        voice_list: 'voice',
      };
      if ((state.aiCut ?? []).includes(featureOf[body.task] ?? body.task))
        return json(route, 503, { error: 'UNAVAILABLE' });
      if (ai.workspaceQuotaReached)
        return json(route, 429, { error: 'AI_QUOTA_WORKSPACE', renewsOn: ai.renewsOn });
      // L30b : extrait de voix (sans quota) ; quota audio séparé pour voix et sous-titres
      // L30b : voix prédéfinies disponibles (state.aiVoices pour en masquer)
      // L62 §8 : toutes les voix du compte (fictives), recommandées pour la langue de la démo ; aliases :
      // voix des anciens emplacements. state.aiVoiceList remplace la liste ([] : liste illisible).
      if (body.task === 'voice_list') {
        const lang = String(body.lang || 'fr').slice(0, 2);
        const list = (state.aiVoiceList || FAKE_VOICES).map((v) => ({
          ...v,
          recommended: v.langs[0] === lang,
        }));
        return json(route, 200, {
          result: {
            voices: list.sort((a, b) => Number(b.recommended) - Number(a.recommended)),
            aliases: { claire: 'voixFrF0000001', antoine: 'voixFrM0000001' },
          },
          redacted: 0,
        });
      }
      // L62 : le service audio refuse (state.aiProvider : PROVIDER_KEY, PROVIDER_QUOTA, PROVIDER_VOICE)
      if (state.aiProvider && ['voice_sample', 'voice', 'captions'].includes(body.task))
        return json(route, 424, { error: state.aiProvider });
      if (body.task === 'voice_sample')
        return json(route, 200, { result: { audio: 'data:audio/mpeg;base64,' }, redacted: 0 });
      const audio = { voice: ['ttsUsed', 'ttsQuota'], captions: ['sttUsed', 'sttQuota'] }[body.task];
      if (audio && (ai[audio[0]] || 0) >= (ai[audio[1]] ?? Infinity))
        return json(route, 429, { error: 'AI_QUOTA_AUDIO', renewsOn: ai.renewsOn });
      if (state.aiFail) return json(route, 502, { error: 'PROVIDER' });
      ai.used += 1;
      const r = state.aiReply
        ? state.aiReply(body.task, body.input)
        : body.task === 'write_all'
          ? {
              items: body.input.items.map((i) => ({
                id: i.id,
                text: i.text.replace(/ +/g, ' ').replace(/sasir/g, 'saisir'),
              })),
            }
          : { text: `${body.input.text || body.input.title} (proposition)` };
      const delay = state.aiDelay || 0;
      if (delay) await new Promise((res) => setTimeout(res, delay));
      return json(route, 200, { result: r, redacted: 0 });
    }
    // L27 (b) : fonction Edge exports, avec la VRAIE logique de la fonction (supabase/functions/exports/lib.ts, importé
    // par Node) et le vrai rendu ; ticket, version publiée, captures (fixture.png) et journal viennent du faux état.
    // state.exportAssetMissing : capture illisible ; state.exportServerCalls garde les demandes.
    if (p.startsWith('/functions/v1/exports')) {
      (state.exportServerCalls ||= []).push(body);
      // Vraie logique de la fonction (lib.ts, scorm.ts), importée par Node (types retirés)
      const dir = path.join(__dirname, '../../../supabase/functions/exports');
      const url = (f) => require('url').pathToFileURL(path.join(dir, f)).href;
      const { exportHtml } = await import(url('lib.ts'));
      const { exportScorm } = await import(url('scorm.ts'));
      const t = state.tables;
      const row = (id) => (state.exportLog || []).find((x) => x.id === id);
      // Fichier publié : stockage du faux serveur, sinon image fixture ; exportAssetMissing (tout) ou
      // exportAssetMissingPath (un chemin) : absent ; exportAssetHuge : capture de plus de 60 Mo
      const file = (demo, f) => {
        if (state.exportAssetMissing || state.exportAssetMissingPath === f) return null;
        const st = state.storage[`published/${demo}/${f}`];
        if (st?.data?.length) return new Uint8Array(Buffer.from(st.data));
        if (/\.json$/.test(f)) return null;
        if (state.exportAssetHuge) return new Uint8Array(61 * 1024 * 1024);
        // exportAssetCorruptPath : même taille, mais pas une image (refusée au contrôle des premiers octets)
        return state.exportAssetCorruptPath === f ? new Uint8Array(png.length) : new Uint8Array(png);
      };
      const deps = {
        ticket: async (demo, format) => exportBegin(state, demo, format),
        published: async (demo) => {
          const d = t.demos.find((x) => x.id === demo);
          const v = d && (t.demo_versions || []).find((x) => x.id === d.current_version_id);
          if (!v) return null;
          const ws = t.workspaces.find((x) => x.id === d.workspace_id);
          return {
            title: d.title,
            versionId: v.id,
            workspace: ws?.name ?? '',
            number: v.number ?? 1,
            manifest: v.manifest,
          };
        },
        asset: async (demo, f) => {
          // exportAssetDelayMs : fichiers lus lentement (génération en cours visible)
          if (state.exportAssetDelayMs) await new Promise((r) => setTimeout(r, state.exportAssetDelayMs));
          // exportAssetCorruptLatePath : capture remplacée après le contrôle, même taille (flux coupé en la lisant)
          if (state.exportAssetCorruptLatePath === f) return new Uint8Array(file(demo, f)?.length ?? 0);
          return file(demo, f);
        },
        size: async (demo, f) => file(demo, f)?.length ?? null,
        head: async (demo, f) => file(demo, f)?.subarray(0, 16) ?? null,
        done: async (id, size) => Object.assign(row(id) ?? {}, { origin: 'server', size_bytes: size }),
        failed: async (id) => {
          const x = row(id);
          if (x && x.result === 'ok') Object.assign(x, { result: 'failed', reason: 'failed' });
        },
      };
      const r =
        body?.format === 'scorm'
          ? await exportScorm(body, deps, `${HOST}/functions/v1/track`)
          : await exportHtml(body, deps);
      // Playwright ne sert pas de réponse en flux : le paquet est lu en entier avant d'être rendu ; un flux coupé
      // par le serveur rend seulement les octets reçus avant la coupure (paquet incomplet)
      let data;
      if (typeof r.body === 'string') data = r.body;
      else if (r.body instanceof ReadableStream) {
        const parts = [];
        const reader = r.body.getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(Buffer.from(value));
          }
        } catch {
          // coupure : on garde la partie reçue
        }
        data = Buffer.concat(parts);
      } else data = Buffer.from(r.body);
      return route
        .fulfill({
          status: r.status,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-expose-headers':
              'content-disposition, x-export-id, x-export-size, x-export-images, x-export-images-size, x-export-version, x-export-version-id',
            ...r.headers,
          },
          body: data,
        })
        .catch(() => {});
    }
    if (p.startsWith('/functions/v1/media')) {
      const list = (t.media_files ||= []);
      if (method === 'DELETE') {
        const row = list.find((x) => x.id === body?.id);
        if (!row) return json(route, 404, { error: 'NOT_FOUND' });
        t.media_files = list.filter((x) => x !== row);
        (state.mediaDeleted ||= []).push(row.id);
        return json(route, 200, { deleted: row.id });
      }
      // §3.1 : logo de l'espace ou du centre pris dans la médiathèque (copie côté serveur)
      if (body?.action === 'logo') {
        const row = list.find((x) => x.id === body.id);
        if (!row || row.kind === 'font')
          return json(route, row ? 415 : 404, { error: row ? 'BAD_TYPE' : 'NOT_FOUND' });
        const ext = row.path.split('.').pop();
        if (body.target === 'center' && !['png', 'svg', 'webp'].includes(ext))
          return json(route, 415, { error: 'BAD_TYPE' });
        const path =
          body.target === 'workspace'
            ? `${row.workspace_id}/logo-${crypto.randomUUID()}.${ext}`
            : `${row.workspace_id}/center-logo-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        if (body.target === 'workspace') t.workspaces.find((w) => w.id === row.workspace_id).logo_path = path;
        (state.logoCopies ||= []).push({ from: row.path, to: path, target: body.target });
        // Copie telle quelle, comme la fonction media (fichier posé par le test)
        const file = state.storage[`media/${row.path}`];
        if (file) state.storage[`branding/${path}`] = { ...file };
        return json(route, 200, { path });
      }
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('latin1');
      const field = (n) => new RegExp(`name="${n}"\\r\\n\\r\\n([^\\r]*)`).exec(raw)?.[1] ?? '';
      const fname = /filename="([^"]*)"/.exec(raw)?.[1] ?? field('name');
      const ext = (fname.split('.').pop() || '').toLowerCase();
      const mime = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        svg: 'image/svg+xml',
        woff2: 'font/woff2',
      }[ext];
      if (!mime) return json(route, 415, { error: 'BAD_TYPE' });
      if (state.mediaReject) return json(route, 422, { error: state.mediaReject });
      const ws = field('ws');
      const row = {
        id: crypto.randomUUID(),
        workspace_id: ws,
        kind: field('kind') || 'image',
        name: field('name') || fname,
        path: `${ws}/${crypto.randomUUID()}.${ext === 'jpeg' ? 'jpg' : ext}`,
        mime,
        size_bytes: 120000,
        width: null,
        height: null,
        created_by: state.user.id,
        created_at: new Date().toISOString(),
      };
      // Contenu du fichier (Playwright ne transmet pas les octets d'un envoi multipart) : fourni par
      // le test dans state.mediaFiles[nom], pour une vignette fidèle dans la médiathèque
      const content = state.mediaFiles?.[fname];
      if (content) {
        state.storage[`media/${row.path}`] = { data: content, type: mime };
        row.size_bytes = content.length;
      }
      list.unshift(row);
      return json(route, 200, row);
    }
    if (p.startsWith('/functions/v1/track')) {
      const batch = JSON.parse(req.postData() || '{}');
      state.events.push(...(batch.events || []));
      return json(route, 200, { inserted: (batch.events || []).length });
    }
    // Mot de passe actuel connu du test (state.currentPassword) : une connexion par mot de passe n'aboutit
    // qu'avec lui
    if (
      state.currentPassword !== undefined &&
      p.startsWith('/auth/v1/token') &&
      body?.password !== undefined &&
      body.password !== state.currentPassword
    )
      return json(route, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
    // L28-08 : nouvelle connexion par mot de passe juste avant une action sensible (option du test)
    if ((state.passwordSession || state.currentPassword !== undefined) && p.startsWith('/auth/v1/token'))
      return json(route, 200, {
        access_token: 'fake-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: 'fake-refresh',
        user: state.user,
      });
    // L61 : compte créé mais adresse pas encore confirmée (state.unconfirmed). Auth refuse la connexion
    // par mot de passe avec « Email not confirmed » ; le renvoi de l'e-mail est compté (state.resends),
    // state.resendLimited simule le plafond d'envoi. Aucun envoi réel.
    if (state.unconfirmed && p.startsWith('/auth/v1/token') && body?.password !== undefined)
      return json(route, 400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
    if (p.startsWith('/auth/v1/resend')) {
      if (state.resendLimited)
        return json(route, 429, {
          code: 429,
          error_code: 'over_email_send_rate_limit',
          msg: 'For security purposes, you can only request this after 60 seconds.',
        });
      (state.resends ||= []).push({ type: body?.type, email: body?.email });
      return json(route, 200, {});
    }
    if (state.signedOut && p.startsWith('/auth/v1/token'))
      return json(route, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
    if (p.startsWith('/auth/v1/user')) {
      // Changement de mot de passe : compté ; state.passwordRefusal simule un refus de Supabase Auth
      // (ex. { error_code: 'same_password', msg: '…' }), au format de l'API
      if (method === 'PUT' && body?.password) {
        state.passwordUpdates = (state.passwordUpdates ?? 0) + 1;
        // Le mot de passe actuel accompagne-t-il la demande ? (jamais gardé : seulement sa présence)
        state.lastUpdateHadCurrent =
          typeof body.current_password === 'string' && body.current_password !== '';
        if (state.passwordRefusal) return json(route, 422, { code: 422, ...state.passwordRefusal });
      }
      if (method === 'PUT' && body?.data)
        state.user.user_metadata = { ...state.user.user_metadata, ...body.data };
      return json(route, 200, state.user);
    }
    if (p.startsWith('/auth/v1/')) return json(route, 200, {});

    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.split('/').pop();
      const a = body || {};
      // AGENT-01 C1 : corbeille des étapes (supprimées = hors de la table lue, restaurables)
      if (fn === 'soft_delete_steps') {
        state.trash = state.trash || [];
        const gone = (t.steps || []).filter((x) => (a.p_steps || []).includes(x.id));
        t.steps = (t.steps || []).filter((x) => !gone.includes(x));
        state.trash.push(...gone.map((x) => ({ ...x, deleted_at: new Date().toISOString() })));
        dateDemo(t, 'steps', gone);
        return json(route, 200, gone.length);
      }
      // AG3-6 : suppression à la main, avec sa ligne d'Historique et la version qui montre encore l'étape
      if (fn === 'trash_steps') {
        const d = t.demos.find((x) => x.id === a.p_demo);
        const order = t.steps.filter((x) => x.demo_id === d.id).sort((x, y) => x.position - y.position);
        const gone = order.filter((x) => a.p_steps.includes(x.id));
        if (!gone.length) return json(route, 200, { count: 0, online: false });
        t.steps = t.steps.filter((x) => !gone.includes(x));
        (state.trash = state.trash || []).push(
          ...gone.map((x) => ({ ...x, deleted_at: new Date().toISOString() })),
        );
        dateDemo(t, 'steps', gone);
        const v = d.status === 'published' && t.demo_versions.find((x) => x.id === d.current_version_id);
        const online = !!v && (v.manifest?.steps || []).some((x) => a.p_steps.includes(x.id));
        (t.demo_agent_log = t.demo_agent_log || []).push({
          ...defaults('demo_agent_log'),
          demo_id: d.id,
          workspace_id: d.workspace_id,
          user_id: state.user.id,
          run_id: null,
          tool: 'delete_steps',
          summary_key: 'agent.history.delete_steps',
          summary_params: {
            manual: true,
            step: order.indexOf(gone[0]) + 1,
            count: gone.length,
            title: gone[0].title || '',
            ...(gone[0].image_path ? { image: gone[0].image_path } : {}),
            // SEL-M : détail de chaque étape
            ...(gone.length > 1
              ? { items: gone.map((x) => ({ step: order.indexOf(x) + 1, title: x.title || '' })) }
              : {}),
          },
          confirm_label: null,
          before: null,
          after: null,
          restore_ref: { kind: 'steps', ids: gone.map((x) => x.id), ...(online ? { online: v.id } : {}) },
        });
        return json(route, 200, { count: gone.length, online });
      }
      // AGENT-03 : corbeilles de l'assistant (questions, voix off) et « Rétablir » de l'Historique
      if (fn === 'trash_questions') {
        const qs = (t.quiz_questions || []).filter(
          (q) => q.demo_id === a.p_demo && (a.p_ids || []).includes(q.id),
        );
        if (!qs.length || qs.length !== new Set(a.p_ids).size)
          return json(route, 400, { code: '22023', message: 'INVALID' });
        const d = t.demos.find((x) => x.id === a.p_demo);
        const id = crypto.randomUUID();
        (t.quiz_trash = t.quiz_trash || []).push({
          id,
          demo_id: a.p_demo,
          workspace_id: d?.workspace_id,
          kind: a.p_whole_quiz ? 'quiz' : 'questions',
          items: qs.map((q) => ({ ...q })).sort((x, y) => x.position - y.position),
          deleted_at: new Date().toISOString(),
          restored_at: null,
        });
        t.quiz_questions = t.quiz_questions.filter((q) => !qs.includes(q));
        return json(route, 200, id);
      }
      if (fn === 'trash_hotspots') {
        const hs = (t.hotspots || []).filter((h) => h.demo_id === a.p_demo && (a.p_ids || []).includes(h.id));
        if (!hs.length || hs.length !== new Set(a.p_ids).size)
          return json(route, 400, { code: '22023', message: 'INVALID' });
        const d = t.demos.find((x) => x.id === a.p_demo);
        const id = crypto.randomUUID();
        (t.hotspot_trash = t.hotspot_trash || []).push({
          id,
          demo_id: a.p_demo,
          workspace_id: d?.workspace_id,
          items: hs.map((h) => ({ ...h })),
          deleted_at: new Date().toISOString(),
          restored_at: null,
        });
        t.hotspots = t.hotspots.filter((h) => !hs.includes(h));
        return json(route, 200, id);
      }
      if (fn === 'trash_voice') {
        if (state.failTrashVoice) return json(route, 500, { code: 'XX000', message: 'boom' });
        const st = (t.steps || []).find((x) => x.id === a.p_step);
        if (!st) return json(route, 400, { code: 'P0001', message: 'STEP_NOT_FOUND' });
        if (!st.voice_path) return json(route, 200, null);
        const o = st.options || {};
        const id = crypto.randomUUID();
        (t.voice_trash = t.voice_trash || []).push({
          id,
          step_id: st.id,
          demo_id: st.demo_id,
          workspace_id: st.workspace_id,
          reason: a.p_reason,
          voice_path: st.voice_path,
          voice_duration_ms: st.voice_duration_ms ?? null,
          voice_transcript: st.voice_transcript ?? null,
          voice_autoplay: st.voice_autoplay ?? null,
          voice_options: Object.fromEntries(
            ['aiVoice', 'aiVoiceName', 'voiceSource'].filter((k) => o[k] != null).map((k) => [k, o[k]]),
          ),
          deleted_at: new Date().toISOString(),
          restored_at: null,
        });
        return json(route, 200, id);
      }
      if (fn === 'restore_agent_action') {
        const fail = (m) => json(route, 400, { code: 'P0001', message: m });
        const l = (t.demo_agent_log || []).find((x) => String(x.id) === String(a.p_log));
        if (!l) return fail('NOT_FOUND');
        if (!l.restore_ref) return fail('NOT_RESTORABLE');
        if (l.restored_at) return fail('ALREADY_RESTORED');
        const now = new Date().toISOString();
        const old = (iso) => Date.now() - new Date(iso).getTime() >= 30 * 86400000;
        const live = () =>
          t.steps.filter((x) => x.demo_id === l.demo_id).sort((x, y) => x.position - y.position);
        const numberOf = (id) => live().findIndex((x) => x.id === id) + 1;
        const ref = l.restore_ref;
        let out;
        if (ref.kind === 'steps') {
          const back = (state.trash || []).filter(
            (x) => (ref.ids || []).includes(x.id) && !old(x.deleted_at),
          );
          if (!back.length) return fail('EXPIRED');
          state.trash = state.trash.filter((x) => !back.includes(x));
          // À leur place : les étapes suivantes se décalent
          for (const x of [...back].sort((x, y) => x.position - y.position)) {
            for (const y of live()) if (y.position >= x.position) y.position += 1;
            t.steps.push({ ...x, deleted_at: null });
          }
          const first = back.sort((x, y) => x.position - y.position)[0];
          out = { kind: 'steps', count: back.length, step: numberOf(first.id) };
        } else if (ref.kind === 'bubbles') {
          const ht = (t.hotspot_trash || []).find((x) => x.id === ref.trash);
          if (!ht || old(ht.deleted_at)) return fail('EXPIRED');
          if (ht.items.some((h) => (state.trash || []).some((x) => x.id === h.step_id)))
            return fail('STEP_DELETED');
          const stepPos = (id) => t.steps.find((x) => x.id === id)?.position ?? 0;
          const items = ht.items
            .filter((h) => t.steps.some((x) => x.id === h.step_id))
            .sort((x, y) => stepPos(x.step_id) - stepPos(y.step_id) || x.position - y.position);
          if (!items.length) return fail('EXPIRED');
          let unlinked = 0;
          for (const h of items) {
            for (const c of t.hotspots) if (c.step_id === h.step_id && c.position >= h.position) c.position++;
            let action = h.action || { type: 'next' };
            if (action.type === 'goto' && !t.steps.some((x) => x.id === action.stepId)) {
              action = { type: 'next' };
              unlinked++;
            }
            const taken = t.hotspots.some((c) => c.id === h.id);
            t.hotspots.push({ ...h, id: taken ? crypto.randomUUID() : h.id, action });
          }
          ht.restored_at = now;
          out = { kind: 'bubbles', count: items.length, step: numberOf(items[0].step_id), unlinked };
        } else if (ref.kind === 'quiz') {
          const qt = (t.quiz_trash || []).find((x) => x.id === ref.trash);
          if (!qt || old(qt.deleted_at)) return fail('EXPIRED');
          if (qt.items.some((q) => q.step_id && (state.trash || []).some((x) => x.id === q.step_id)))
            return fail('STEP_DELETED');
          const cur = (t.quiz_questions = t.quiz_questions || []).filter((q) => q.demo_id === l.demo_id);
          const base = cur.length ? Math.max(...cur.map((q) => q.position)) + 1 : 0;
          qt.items.forEach((q, k) => {
            let pos = base + k;
            if (qt.kind === 'questions' || base === 0) {
              pos = q.position;
              for (const c of t.quiz_questions)
                if (c.demo_id === l.demo_id && c.position >= pos) c.position++;
            }
            const taken = t.quiz_questions.some((c) => c.id === q.id);
            t.quiz_questions.push({ ...q, id: taken ? crypto.randomUUID() : q.id, position: pos });
          });
          qt.restored_at = now;
          out = { kind: qt.kind, count: qt.items.length, step: null };
        } else {
          const vt = (t.voice_trash || []).find((x) => x.id === ref.trash);
          if (!vt || old(vt.deleted_at)) return fail('EXPIRED');
          const st = t.steps.find((x) => x.id === vt.step_id);
          if (!st)
            return fail((state.trash || []).some((x) => x.id === vt.step_id) ? 'STEP_DELETED' : 'EXPIRED');
          if ((state.missingVoices || []).includes(vt.voice_path)) return fail('VOICE_FILE_MISSING');
          if (st.voice_path && st.voice_path !== vt.voice_path) {
            if (!a.p_replace) return fail('VOICE_EXISTS');
            const o = st.options || {};
            const nid = crypto.randomUUID();
            t.voice_trash.push({
              ...vt,
              id: nid,
              reason: 'replaced',
              voice_path: st.voice_path,
              voice_duration_ms: st.voice_duration_ms ?? null,
              voice_transcript: st.voice_transcript ?? null,
              voice_options: Object.fromEntries(
                ['aiVoice', 'aiVoiceName', 'voiceSource'].filter((k) => o[k] != null).map((k) => [k, o[k]]),
              ),
              deleted_at: now,
              restored_at: null,
            });
            t.demo_agent_log.push({
              ...defaults('demo_agent_log'),
              demo_id: l.demo_id,
              workspace_id: l.workspace_id,
              user_id: state.user.id,
              run_id: null,
              tool: 'restore_voice',
              summary_key: 'agent.history.restore_voice',
              summary_params: { step: numberOf(st.id), count: 1 },
              confirm_label: null,
              before: null,
              after: null,
              restore_ref: { kind: 'voice', trash: nid },
            });
          }
          const o = { ...(st.options || {}) };
          for (const k of ['aiVoice', 'aiVoiceName', 'voiceSource']) delete o[k];
          Object.assign(st, {
            voice_path: vt.voice_path,
            voice_duration_ms: vt.voice_duration_ms,
            voice_transcript: vt.voice_transcript,
            voice_autoplay: vt.voice_autoplay ?? st.voice_autoplay,
            options: { ...o, ...vt.voice_options },
          });
          vt.restored_at = now;
          out = { kind: 'voice', count: 1, step: numberOf(st.id) };
        }
        l.restored_at = now;
        l.restored_by = state.user.id;
        return json(route, 200, out);
      }
      if (fn === 'restore_steps') {
        const back = (state.trash || []).filter((x) => x.demo_id === a.p_demo && a.p_steps.includes(x.id));
        state.trash = (state.trash || []).filter((x) => !back.includes(x));
        t.steps.push(...back.map((x) => ({ ...x, deleted_at: null })));
        // Suppression à la main annulée : pas de ligne dans l'Historique, sauf s'il lui reste une étape à la corbeille
        const kept = (id) => state.trash.some((x) => x.id === id);
        t.demo_agent_log = (t.demo_agent_log || []).filter(
          (l) =>
            l.restored_at ||
            !l.summary_params?.manual ||
            !l.restore_ref?.ids?.some((id) => a.p_steps.includes(id)) ||
            l.restore_ref.ids.some(kept),
        );
        return json(route, 200, back.length);
      }
      // Calculs partagés par plusieurs RPC (dont dashboard_home, L32)
      const listMembers = () => {
        // Annuaire facultatif (maquette) : membres de t.members avec nom et email
        const dir = state.memberDirectory || {};
        const me = t.profiles?.[0]?.full_name || 'Alice';
        const others = (t.members || [])
          .filter((m) => m.user_id !== state.user.id && dir[m.user_id])
          .map((m) => ({ user_id: m.user_id, role: m.role, created_at: m.created_at, ...dir[m.user_id] }));
        return [
          {
            user_id: state.user.id,
            email: state.user.email,
            full_name: me === 'Alice' ? 'Alice' : me,
            // Le rôle de la table, s'il y est (AD-09 : il change après un transfert de propriété)
            role: (t.members || []).find((m) => m.user_id === state.user.id)?.role ?? 'owner',
            created_at: '2026-01-01',
          },
          ...others,
          ...(state.extraMembers || []),
        ];
      };
      const overview = (ws) =>
        t.demos
          .filter((d) => !ws || d.workspace_id === ws)
          .map((d) => ({
            demo_id: d.id,
            views: d.status === 'published' ? 120 : 0,
            visitors: d.status === 'published' ? 90 : 0,
            completions: d.status === 'published' ? 40 : 0,
            leads: d.status === 'published' ? 1 : 0,
          }));
      // r117 : mêmes agrégats que workspace_analytics (sans filtre), comme les vraies fonctions SQL
      const kpis = (previous) => {
        const pub = t.demos.filter((d) => d.status === 'published' && !d.deleted_at).length;
        const views = Math.round(267 * pub * (previous ? 0.85 : 1));
        return {
          views,
          visitors: Math.round(views * 0.65),
          completions: Math.round(views * 0.65 * 0.64),
          leads: Math.round(views * 0.0266),
        };
      };
      const hiddenCount = (folderId) => {
        const f = t.folders.find((x) => x.id === folderId);
        if (!f?.restricted) return 0;
        const others = (t.members || []).filter((m) => m.role !== 'admin' && m.role !== 'owner');
        return others.filter(
          (m) => !t.folder_members.some((x) => x.folder_id === f.id && x.user_id === m.user_id),
        ).length;
      };
      const byKey =
        (k, desc = false) =>
        (x, y) =>
          (x[k] > y[k] ? 1 : x[k] < y[k] ? -1 : 0) * (desc ? -1 : 1);
      if (fn.startsWith('console_') && fn !== 'console_me') return consoleRpc(state, fn, a, route, json);
      switch (fn) {
        // Page d'invitation : invitation décrite par le test (state.invitation), sinon aucune
        case 'get_invitation':
          return json(route, 200, state.invitation ? [state.invitation] : []);
        // INVITE-01 : état du lien (state.inviteStatus[jeton]), sinon déduit de state.invitation
        // PLAN-01 §1.4 : acceptation ; espace complet (offre baissée) : refus, l'invitation n'est pas consommée
        case 'accept_invitation': {
          const ws = state.invitation?.workspace_id ?? t.workspaces[0].id;
          const w = t.workspaces.find((x) => x.id === ws);
          const limit = t.plans.find((x) => x.code === w?.plan_code)?.limits?.members;
          const n = t.members.filter((m) => m.workspace_id === ws).length;
          if (limit != null && n >= limit)
            return json(route, 400, { code: 'P0001', message: 'PLAN_LIMIT:members' });
          return json(route, 200, ws);
        }
        case 'invitation_status': {
          const given = state.inviteStatus?.[a.p_token];
          if (given) return json(route, 200, given);
          const i = state.invitation;
          if (!i) return json(route, 200, { state: 'invalid' });
          if (i.accepted) return json(route, 200, { state: 'accepted', workspace: i.workspace_name });
          if (i.expired)
            return json(route, 200, { state: 'expired', workspace: i.workspace_name, email: i.email });
          return json(route, 200, {
            state: 'pending',
            workspace: i.workspace_name,
            inviter: i.inviter_name ?? null,
            email: i.email,
            role: i.role,
          });
        }
        // INVITE-01 §7.1 : demandes de renvoi en attente (state.inviteRequestsPending : [{ email, requested_at }])
        case 'invitation_requests_pending':
          return json(route, 200, state.inviteRequestsPending || []);
        // INVITE-01 §7.3 : renvoi (nouveau lien, 14 jours, rôle conservé, demande close), un par heure
        case 'resend_invitation': {
          const inv = state.tables.invitations.find((i) => i.token === a.p_token);
          if (!inv) return json(route, 400, { code: 'P0001', message: 'INVITE_NOT_FOUND' });
          if (inv.resent_at && Date.parse(inv.resent_at) > Date.now() - 3600_000)
            return json(route, 400, { code: 'P0001', message: 'INVITE_RESEND_LIMIT' });
          inv.token = crypto.randomUUID();
          inv.expires_at = new Date(Date.now() + 14 * 86400_000).toISOString();
          inv.sent_at = null;
          inv.send_error = null;
          inv.resent_at = new Date().toISOString();
          state.inviteRequestsPending = (state.inviteRequestsPending || []).filter(
            (r) => r.email !== inv.email,
          );
          for (const n of t.notifications || [])
            if (n.kind === 'invite_request' && n.data?.email && !n.read_at && n.data.invitation_id === inv.id)
              n.read_at = new Date().toISOString();
          (state.resent ||= []).push(inv.email);
          return json(route, 200, { id: inv.id, email: inv.email, role: inv.role, resent_at: inv.resent_at });
        }
        // INVITE-01 §3 : demande de renvoi ; journal dans state.inviteRequests, limite de 5 par connexion
        case 'request_invitation': {
          if (state.inviteRequestFail) return json(route, 500, { message: 'erreur' });
          const st = state.inviteStatus?.[a.p_token];
          if (!st || !['expired', 'revoked'].includes(st.state))
            return json(route, 400, { code: 'P0001', message: 'INVITE_NOT_REQUESTABLE' });
          state.inviteRequests = state.inviteRequests || [];
          const prev = state.inviteRequests.find((r) => r.token === a.p_token);
          if (prev) return json(route, 200, { already: true, at: prev.at, inviter: st.inviter ?? null });
          if (state.inviteRequests.length >= (state.inviteRequestLimit ?? 5))
            return json(route, 400, { code: 'P0001', message: 'INVITE_REQUEST_RATE_LIMIT' });
          const at = new Date().toISOString();
          state.inviteRequests.push({ token: a.p_token, at });
          // Notification de la personne qui avait invité (lue par le test)
          state.inviteRequestNotifications = (state.inviteRequestNotifications || 0) + 1;
          return json(route, 200, { already: false, at, inviter: st.inviter ?? null });
        }
        // L32 : lectures de démarrage regroupées (mêmes données que les lectures séparées)
        case 'merge_tags': {
          // L52 P3 : même logique que la RPC (retrait de p_from puis ajout de p_to sans doublon)
          const from = (t.tags || []).find((x) => x.id === a.p_from);
          const to = (t.tags || []).find((x) => x.id === a.p_to);
          if (!from || !to || from.workspace_id !== to.workspace_id || from.id === to.id)
            return json(route, 400, { code: 'P0001', message: 'TAG_WORKSPACE' });
          const demos = (t.demo_tags || []).filter((x) => x.tag_id === from.id).map((x) => x.demo_id);
          t.demo_tags = (t.demo_tags || []).filter((x) => x.tag_id !== from.id);
          for (const d of demos)
            if (!t.demo_tags.some((x) => x.demo_id === d && x.tag_id === to.id))
              t.demo_tags.push({ demo_id: d, tag_id: to.id, workspace_id: to.workspace_id });
          t.tags = t.tags.filter((x) => x.id !== from.id);
          return json(route, 200, demos.length);
        }
        case 'demo_step_counts': {
          // L48-G : étapes et étapes HTML par démo de l'espace (filtre Démo d'Analytics, Parcours)
          const ids = new Set(
            t.demos.filter((d) => d.workspace_id === a.p_ws && !d.deleted_at).map((d) => d.id),
          );
          const out = {};
          for (const st of (t.steps || []).filter((x) => ids.has(x.demo_id))) {
            const c = (out[st.demo_id] ||= { n: 0, html: 0, video: 0 });
            c.n += 1;
            if (st.kind === 'html') c.html += 1;
            if (st.kind === 'video') c.video += 1;
          }
          return json(route, 200, out);
        }
        case 'dashboard_home': {
          // L32 : délai simulé (squelettes) et panne simulée (carte d'erreur)
          if (state.homeDelay) await new Promise((res) => setTimeout(res, state.homeDelay));
          if (state.homeFail) return json(route, 503, { code: 'PGRST000', message: 'unavailable' });
          const ws = a.p_ws;
          const demos = t.demos
            .filter((d) => d.workspace_id === ws && !d.deleted_at)
            .sort(byKey('updated_at', true));
          const ids = new Set(demos.map((d) => d.id));
          const folders = (t.folders || []).filter((f) => f.workspace_id === ws).sort(byKey('name'));
          const steps = t.steps.filter((st) => ids.has(st.demo_id)).sort(byKey('position'));
          const stepCounts = {};
          const htmlCounts = {};
          const covers = {};
          for (const st of steps) {
            stepCounts[st.demo_id] = (stepCounts[st.demo_id] || 0) + 1;
            if (st.kind === 'html') htmlCounts[st.demo_id] = (htmlCounts[st.demo_id] || 0) + 1;
            if (st.image_path && !covers[st.demo_id]) covers[st.demo_id] = st.image_path;
          }
          const publishedAt = {};
          for (const d of demos) {
            const v = (t.demo_versions || []).find((x) => x.id === d.current_version_id);
            if (d.status === 'published' && v?.published_at) publishedAt[d.id] = v.published_at;
          }
          const w = t.workspaces.find((x) => x.id === ws);
          const plan = t.plans.find((x) => x.code === w?.plan_code);
          state.homeCalls = (state.homeCalls || 0) + 1;
          return json(route, 200, {
            demos,
            folders,
            overview: overview(ws),
            kpis: { cur: kpis(false), prev: kpis(true) },
            locked: (t.demo_access || [])
              .filter((x) => x.workspace_id === ws && x.locked_by_rules && ids.has(x.demo_id))
              .map((x) => x.demo_id),
            hidden: Object.fromEntries(
              folders.filter((f) => f.restricted).map((f) => [f.id, hiddenCount(f.id)]),
            ),
            stepCounts,
            htmlCounts,
            publishedAt,
            covers,
            shareRulesPlan: !!plan?.limits?.share_rules,
            memberCount: listMembers().length,
          });
        }
        case 'editor_load': {
          if (state.homeDelay) await new Promise((res) => setTimeout(res, state.homeDelay));
          if (state.homeFail) return json(route, 503, { code: 'PGRST000', message: 'unavailable' });
          const d = t.demos.find((x) => x.id === a.p_demo);
          if (!d) return json(route, 200, null);
          const of = (table, ...keys) =>
            (t[table] || []).filter((r) => r.demo_id === d.id).sort(byKey(keys[0]));
          return json(route, 200, {
            demo: d,
            steps: of('steps', 'position'),
            hotspots: of('hotspots', 'position'),
            chapters: of('chapters', 'position'),
            forms: of('forms', 'created_at'),
            variables: (t.variables || [])
              .filter((v) => v.workspace_id === d.workspace_id)
              .sort(byKey('key')),
            questions: of('quiz_questions', 'position'),
          });
        }
        case 'ai_status':
          // L41 étape 3 : fonctions coupées par TutoClick (state.aiCut, tenu à jour par la Console simulée)
          return json(route, 200, { ...aiState(state), unavailable: state.aiCut ?? [] });
        // L49 P1 : même validation que la RPC (rôle, mode, domaines), réglage dans workspaces.settings
        case 'set_html_capture': {
          const ws = t.workspaces.find((w) => w.id === a.p_ws);
          const me = state.user?.id ?? (t.members.find((m) => m.workspace_id === a.p_ws) || {}).user_id;
          const role = (t.members.find((m) => m.workspace_id === a.p_ws && m.user_id === me) || {}).role;
          if (!ws || !['admin', 'owner'].includes(role))
            return json(route, 403, { code: '42501', message: 'FORBIDDEN' });
          if (!['allowed', 'domains', 'disabled'].includes(a.p_mode))
            return json(route, 400, { code: '22023', message: 'INVALID_MODE' });
          const domains = [
            ...new Set((a.p_domains || []).map((d) => String(d).trim().toLowerCase()).filter(Boolean)),
          ];
          const ok = /^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
          if (domains.length > 50)
            return json(route, 400, { code: '22023', message: 'HTML_CAPTURE_DOMAIN_MAX' });
          if (domains.some((d) => !ok.test(d)))
            return json(route, 400, { code: '22023', message: 'HTML_CAPTURE_DOMAIN_INVALID' });
          if (a.p_mode === 'domains' && !domains.length)
            return json(route, 400, { code: '22023', message: 'HTML_CAPTURE_DOMAIN_REQUIRED' });
          const old = ws.settings?.htmlCapture ?? { mode: 'allowed', domains: [] };
          ws.settings = { ...(ws.settings || {}), htmlCapture: { mode: a.p_mode, domains } };
          if (!t.audit_log) t.audit_log = [];
          t.audit_log.push({
            workspace_id: a.p_ws,
            action: 'settings.html_capture',
            meta: { old, new: ws.settings.htmlCapture },
          });
          return json(route, 200, ws.settings.htmlCapture);
        }
        // Sandbox v2 : garde-fou d'espace (autorisé par défaut), écrit par admin ou propriétaire, journalisé
        case 'sandbox_live_allowed': {
          const ws = t.workspaces.find((w) => w.id === a.p_ws);
          return json(route, 200, ws?.settings?.sandboxLive !== false);
        }
        case 'set_sandbox_live': {
          const ws = t.workspaces.find((w) => w.id === a.p_ws);
          const me = state.user?.id ?? (t.members.find((m) => m.workspace_id === a.p_ws) || {}).user_id;
          const role = (t.members.find((m) => m.workspace_id === a.p_ws && m.user_id === me) || {}).role;
          if (!ws || !['admin', 'owner'].includes(role))
            return json(route, 403, { code: '42501', message: 'FORBIDDEN' });
          const old = ws.settings?.sandboxLive !== false;
          ws.settings = { ...(ws.settings || {}), sandboxLive: a.p_on === true };
          if (!t.audit_log) t.audit_log = [];
          if (old !== (a.p_on === true))
            t.audit_log.push({
              workspace_id: a.p_ws,
              action: 'settings.sandbox_live',
              meta: { old, new: a.p_on === true },
            });
          return json(route, 200, a.p_on === true);
        }
        // L41 étape 5 : propriétaire seulement, retrait seulement, au moins un modèle
        case 'set_ai_models': {
          if (t.members[0].role !== 'owner') return json(route, 403, { code: '42501', message: 'FORBIDDEN' });
          const list = [...new Set(a.p_models ?? [])];
          if (!list.length) return json(route, 400, { code: 'P0001', message: 'LAST_MODEL' });
          const proposed = assistantRows(state).filter((r) => r.proposed);
          if (!list.every((m) => proposed.some((r) => r.model === m)))
            return json(route, 400, { code: 'P0001', message: 'NOT_PROPOSED' });
          state.aiWsModels = [...proposed]
            .sort((x, y) => x.position - y.position)
            .map((r) => r.model)
            .filter((m) => list.includes(m));
          return json(route, 200, { models: state.aiWsModels });
        }
        case 'set_ai_settings': {
          const ai = aiState(state);
          ai.enabled = a.p_enabled;
          if (a.p_features) Object.assign(ai.features, a.p_features);
          return json(route, 200, ai);
        }
        // D20 : messagerie grand public de la personne connectée (oui ou non)
        case 'my_mail_is_public':
          return json(
            route,
            200,
            PUBLIC_MAILBOXES.includes(
              String(state.user.email || '')
                .split('@')[1]
                ?.toLowerCase() || '',
            ),
          );
        case 'workspace_delete_summary': {
          // PLAN-01 §4 : compteurs de « Supprimer l'espace » (propriétaires seulement)
          const ws = a.p_workspace;
          const live = t.demos.filter((d) => d.workspace_id === ws && !d.deleted_at);
          return json(route, 200, {
            demos: live.length,
            leads: (t.leads || []).filter((x) => x.workspace_id === ws).length,
            members: t.members.filter((m) => m.workspace_id === ws).length,
            learners: (t.learners || []).filter((x) => x.workspace_id === ws).length,
            media: (t.media_files || []).filter((x) => x.workspace_id === ws).length,
          });
        }
        case 'workspace_usage': {
          // Calculé depuis l'espace demandé (plan, démos, membres), comme la RPC réelle
          const w = t.workspaces.find((x) => x.id === a.p_workspace) || t.workspaces[0];
          const plan = t.plans.find((x) => x.code === w.plan_code) || t.plans[0];
          const live = t.demos.filter((d) => d.workspace_id === w.id && !d.deleted_at);
          return json(route, 200, {
            plan: plan.code,
            limits: plan.limits,
            published_demos: live.filter((d) => d.status === 'published').length,
            demos: live.length,
            members: t.members.filter((m) => m.workspace_id === w.id).length,
            // PLAN-01 : invitations en attente (ni acceptées ni expirées)
            invitations: t.invitations.filter(
              (i) =>
                i.workspace_id === w.id &&
                !i.accepted_at &&
                (!i.expires_at || new Date(i.expires_at).getTime() > Date.now()),
            ).length,
            // L48-A §6 : octets par type (state.storageUsage pour un test, sinon rien)
            storage: {
              media:
                (state.mediaBaseUsed || 0) +
                (t.media_files || []).reduce((n, x) => n + (x.size_bytes || 0), 0),
              videos: 0,
              voices: 0,
              ...(state.storageUsage || {}),
              limit: 524288000,
            },
          });
        }
        case 'set_comment_resolved': {
          const c = (t.step_comments || []).find((x) => x.id === a.p_comment);
          if (c) Object.assign(c, { resolved_at: a.p_resolved ? new Date().toISOString() : null });
          return json(route, 200, null);
        }
        case 'list_members':
          return json(route, 200, listMembers());
        case 'workspace_overview':
          return json(route, 200, overview(a.p_workspace));
        case 'demo_analytics':
          if (a.p_to && Date.parse(a.p_to) < Date.now() - 86400000)
            return json(route, 200, {
              views: 96,
              visitors: 80,
              completions: 30,
              ctaClicks: 14,
              leads: 0,
              steps: [],
              daily: [],
            });
          return json(route, 200, {
            views: 120,
            visitors: 90,
            completions: 40,
            ctaClicks: 12,
            // Leads réellement enregistrés pour cette démo : l'indicateur suit la vue « Leads »
            leads: (t.leads || []).filter((l) => l.demo_id === a.p_demo).length,
            steps: [
              { stepIndex: 0, visitors: 90 },
              { stepIndex: 1, visitors: 62 },
              { stepIndex: 2, visitors: 41 },
            ],
            daily: [
              { day: '2026-11-15', views: 30, visitors: 24 },
              { day: '2026-11-16', views: 50, visitors: 38 },
              { day: '2026-11-17', views: 40, visitors: 28 },
            ],
            sources: { direct: 62, embed: 34, link: 24 },
          });
        case 'workspace_analytics': {
          // Agrégats synthétiques déterministes (comme workspace_kpis) + série et sources
          const previous = a.p_to && Date.parse(a.p_to) < Date.now() - 86400000;
          const pub = t.demos.filter(
            (d) => d.status === 'published' && !d.deleted_at && (!a.p_demo || d.id === a.p_demo),
          ).length;
          const k = previous ? 0.85 : 1;
          const views = Math.round(267 * pub * k);
          const days = Math.max(
            1,
            Math.round((Date.parse(a.p_to || new Date().toISOString()) - Date.parse(a.p_from)) / 86400000),
          );
          const daily = Array.from({ length: days }, (_, i) => {
            const day = new Date(Date.parse(a.p_to || new Date().toISOString()) - (days - 1 - i) * 86400000)
              .toISOString()
              .slice(0, 10);
            const v = Math.round((views / days) * (0.7 + 0.6 * Math.abs(Math.sin(i / 3))));
            return { day, views: v, completions: Math.round(v * 0.62) };
          });
          state.lastSegment = a.p_segment ?? null;
          return json(route, 200, {
            segmentVisitors: a.p_segment ? (state.segmentVisitors ?? 120) : null,
            views,
            visitors: Math.round(views * 0.65),
            completions: Math.round(views * 0.65 * 0.64),
            ctaClicks: Math.round(views * 0.05),
            leads: Math.round(views * 0.0266),
            daily,
            sources: {
              embed: Math.round(views * 0.6),
              link: Math.round(views * 0.21),
              direct: Math.round(views * 0.19),
            },
            // L48-D : vues par appareil et par navigateur
            devices: views
              ? {
                  desktop: Math.round(views * 0.7),
                  mobile: Math.round(views * 0.25),
                  tablet: Math.round(views * 0.05),
                }
              : {},
            browsers: views
              ? {
                  chrome: Math.round(views * 0.55),
                  edge: Math.round(views * 0.2),
                  firefox: Math.round(views * 0.15),
                  safari: Math.round(views * 0.1),
                }
              : {},
          });
        }
        case 'analytics_series': {
          // L47 : mêmes agrégats synthétiques que workspace_analytics, ventilés par jour, démo et source
          const previous = a.p_to && Date.parse(a.p_to) < Date.now() - 86400000;
          const pubs = t.demos.filter(
            (d) => d.status === 'published' && !d.deleted_at && (!a.p_demo || d.id === a.p_demo),
          );
          // Démo demandée non publiée : mêmes chiffres que demo_analytics (120 vues, 96 la période
          // d'avant), pour que la courbe et la répartition suivent les indicateurs
          const draft =
            a.p_demo && !pubs.length ? t.demos.find((d) => d.id === a.p_demo && !d.deleted_at) : null;
          if (draft) pubs.push(draft);
          const k = previous ? 0.85 : 1;
          const views = draft ? (previous ? 96 : 120) : Math.round(267 * pubs.length * k);
          const end = Date.parse(a.p_to || new Date().toISOString());
          const days = Math.max(1, Math.round((end - Date.parse(a.p_from)) / 86400000));
          const row = (v) => ({
            views: v,
            visitors: Math.round(v * 0.65),
            completions: Math.round(v * 0.65 * 0.64),
            cta: Math.round(v * 0.05),
            leads: Math.round(v * 0.0266),
          });
          // Leads par jour : fractions cumulées (un arrondi jour par jour donnerait 0 partout)
          let acc = 0;
          const daily = Array.from({ length: days }, (_, i) => {
            const v = Math.round((views / days) * (0.7 + 0.6 * Math.abs(Math.sin(i / 3))));
            const before = Math.round(acc);
            acc += v * 0.0266;
            return {
              day: new Date(end - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
              ...row(v),
              leads: Math.round(acc) - before,
            };
          });
          const weights = pubs.map((_, i) => 1 / (i + 1));
          const total = weights.reduce((x, y) => x + y, 0) || 1;
          return json(route, 200, {
            daily,
            byDemo: pubs.map((d, i) => ({
              demo_id: d.id,
              ...row(Math.round((views * weights[i]) / total)),
              // A8 : guide du Sandbox (sessions qui l'ont vu, terminé, quitté sans le terminer)
              ...(d.kind === 'sandbox' ? { guideStarted: 20, guideDone: 12, guideSkipped: 5 } : {}),
            })),
            bySource: [
              { source: 'embed', ...row(Math.round(views * 0.6)) },
              { source: 'link', ...row(Math.round(views * 0.21)) },
              { source: 'direct', ...row(Math.round(views * 0.19)) },
            ],
          });
        }
        case 'workspace_leads':
        case 'workspace_leads_search': {
          const cherche = String(a.p_search ?? '')
            .trim()
            .toLowerCase();
          const rows = t.leads
            .filter((l) => !a.p_demo || l.demo_id === a.p_demo)
            .filter((l) => !cherche || l.email.toLowerCase().includes(cherche))
            .map((l, i) => ({
              id: l.id,
              email: l.email,
              fields: l.fields,
              consent: l.consent,
              created_at: l.created_at,
              demo_id: l.demo_id,
              max_step: i % 2 ? 4 : 5,
              completed: i % 2 === 0,
              steps_total: 6,
            }));
          const off = a.p_offset || 0;
          return json(route, 200, { total: rows.length, rows: rows.slice(off, off + (a.p_limit || 50)) });
        }
        case 'workspace_sessions': {
          // Sessions de la démo demandée seulement (comme en base) : la vue « Visiteurs » d'une démo
          // ne montre pas les sessions des autres
          const rows = t.leads
            .filter((l) => !a.p_demo || l.demo_id === a.p_demo)
            // AU-01 : `sessionsAnciennes`, des visites de plus de 60 jours seulement
            .filter(() => !state.sessionsAnciennes || Date.now() - Date.parse(a.p_from) > 60 * 86400000)
            .slice(0, state.sessionsMax ?? 30)
            .map((l, i) => ({
              session_id: `s${i}`,
              demo_id: l.demo_id,
              source: ['link', 'embed', 'direct'][i % 3],
              started_at: new Date(Date.now() - (i + 1) * 3 * 3600000).toISOString(),
              duration_s: 48 + ((i * 37) % 160),
              max_step: i % 2 ? 3 : 5,
              completed: i % 2 === 0,
              steps_total: 6,
              has_lead: i % 3 !== 1,
              lead_email: i % 3 === 1 || state.role === 'viewer' ? null : l.email,
              lead_fields: i % 3 === 1 || state.role === 'viewer' ? null : l.fields,
            }));
          const off = a.p_offset || 0;
          state.lastSessionsSegment = a.p_segment ?? null;
          // L19 : segment de moins de 5 visiteurs : aucune ligne
          if (a.p_segment && state.segmentVisitors != null && state.segmentVisitors < 5)
            return json(route, 200, { total: 0, rows: [], tooSmall: true });
          return json(route, 200, { total: rows.length, rows: rows.slice(off, off + (a.p_limit || 25)) });
        }
        case 'quiz_stats':
          return json(
            route,
            200,
            state.quizStats ?? { attempts: 0, visitors: 0, passRate: 0, avgScore: 0, questions: [] },
          );
        case 'workspace_kpis':
          return json(route, 200, kpis(a.p_to && Date.parse(a.p_to) < Date.now() - 86400000));
        case 'export_my_data': {
          // L28-07 : données de l'utilisateur courant seulement
          const me = state.user.id;
          return json(route, 200, {
            exportedAt: new Date().toISOString(),
            profile: { id: me, email: state.user.email, fullName: t.profiles[0]?.full_name ?? '' },
            workspaces: t.members
              .filter((m) => m.user_id === me)
              .map((m) => ({ name: t.workspaces.find((w) => w.id === m.workspace_id)?.name, role: m.role })),
            comments: (t.step_comments || [])
              .filter((c) => c.author_id === me)
              .map((c) => ({ body: c.body })),
            notifications: (t.notifications || [])
              .filter((n) => n.user_id === me)
              .map((n) => ({ kind: n.kind })),
            preferences: { notifications: null, mutedDemos: [] },
            publicationConfirmations: [],
          });
        }
        case 'account_deletion_check': {
          const me = state.user.id;
          const mine = t.members.filter((m) => m.user_id === me);
          const others = (ws) => t.members.filter((m) => m.workspace_id === ws && m.user_id !== me);
          return json(route, 200, {
            blocking: mine
              .filter(
                (m) =>
                  m.role === 'owner' &&
                  others(m.workspace_id).length &&
                  !others(m.workspace_id).some((o) => o.role === 'owner'),
              )
              .map((m) => ({
                id: m.workspace_id,
                name: t.workspaces.find((w) => w.id === m.workspace_id)?.name,
              })),
            solo: mine
              .filter((m) => !others(m.workspace_id).length)
              .map((m) => ({
                id: m.workspace_id,
                name: t.workspaces.find((w) => w.id === m.workspace_id)?.name,
                demos: t.demos.filter((d) => d.workspace_id === m.workspace_id && !d.deleted_at).length,
              })),
            hasPassword: state.hasPassword !== false,
            recentAuth: state.recentAuth !== false,
          });
        }
        case 'delete_my_account': {
          if (state.reauthRequired) return json(route, 400, { message: 'REAUTH_REQUIRED', code: 'P0001' });
          if (
            String(a.p_email || '')
              .trim()
              .toLowerCase() !== String(state.user.email).toLowerCase()
          )
            return json(route, 400, { message: 'EMAIL_MISMATCH', code: 'P0001' });
          state.accountDeleted = { email: a.p_email, orphans: a.p_orphans };
          return json(route, 200, null);
        }
        case 'restore_original_sizes': {
          // L28-04 : retour aux images d'origine (image, taille, flous, zoom, recadrage, repères)
          let n = 0;
          // Images ajoutées ramenées sur l'image d'origine (inverse de la disposition), comme en base
          const unformat = (opts, l) => {
            if (!l || !Array.isArray(opts.images)) return opts;
            const r4 = (v) => Math.round(v * 10000) / 10000;
            return {
              ...opts,
              images: opts.images.map((i) => {
                const w0 = (i.w * l.tw) / l.dw;
                const h0 = (i.h * l.th) / l.dh;
                const k = Math.min(1, 1 / w0, 1 / h0);
                const w = w0 * k;
                const h = h0 * k;
                return {
                  ...i,
                  x: r4(Math.min(1 - w, Math.max(0, (i.x * l.tw - l.ox) / l.dw))),
                  y: r4(Math.min(1 - h, Math.max(0, (i.y * l.th - l.oy) / l.dh))),
                  w: r4(w),
                  h: r4(h),
                };
              }),
            };
          };
          for (const st of t.steps.filter((x) => x.demo_id === a.p_demo && x.original)) {
            const o = st.original;
            Object.assign(st, {
              image_path: o.image_path,
              image_width: o.image_width,
              image_height: o.image_height,
              blurs: o.blurs || [],
              zoom: o.zoom || null,
              options: unformat(
                o.crop ? { ...(st.options || {}), crop: o.crop } : (({ crop, ...r }) => r)(st.options || {}),
                o.layout,
              ),
              original: null,
            });
            for (const h of o.hotspots || []) {
              const row = t.hotspots.find((x) => x.id === h.id);
              if (row) Object.assign(row, { x: h.x, y: h.y, w: h.w, h: h.h });
            }
            n += 1;
          }
          return json(route, 200, n);
        }
        case 'set_demo_address': {
          // L28 082 : partie lisible validée, suffixe base62 de 6 caractères, ancienne adresse retirée
          const label = String(a.p_label || '').toLowerCase();
          if (!/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(label))
            return json(route, 400, { message: 'ADDRESS_FORMAT', code: 'P0001' });
          if (['admin', 'api', 'demo', 'l', 'd', 'c'].includes(label))
            return json(route, 400, { message: 'ADDRESS_RESERVED', code: 'P0001' });
          const d = t.demos.find((x) => x.id === a.p_demo);
          const now = new Date().toISOString();
          for (const x of t.demo_addresses) if (x.demo_id === a.p_demo && !x.retired_at) x.retired_at = now;
          const al = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
          const sfx = Array.from({ length: 6 }, () => al[Math.floor(Math.random() * 62)]).join('');
          const address = `${label}-${sfx}`;
          t.demo_addresses.push({
            address,
            demo_id: a.p_demo,
            workspace_id: d.workspace_id,
            created_at: now,
            retired_at: null,
          });
          return json(route, 200, address);
        }
        case 'resolve_demo_address': {
          const x = t.demo_addresses.find((r) => r.address === a.p_address);
          const d = x && t.demos.find((r) => r.id === x.demo_id && r.status === 'published');
          return json(route, 200, d ? d.id : null);
        }
        case 'set_folder_access': {
          // L27-09 : dossier restreint à des membres choisis (administrateurs toujours inclus)
          const f = t.folders.find((x) => x.id === a.p_folder);
          if (!f) return json(route, 400, { code: '42501', message: 'FORBIDDEN' });
          f.restricted = !!a.p_restricted;
          t.folder_members = t.folder_members.filter((m) => m.folder_id !== f.id);
          if (f.restricted)
            for (const u of a.p_users || [])
              t.folder_members.push({ folder_id: f.id, user_id: u, workspace_id: f.workspace_id });
          state.folderAccessCalls = [...(state.folderAccessCalls || []), a];
          return json(route, 200, null);
        }
        case 'folder_hidden_count':
          return json(route, 200, hiddenCount(a.p_folder));
        case 'share_rules_preview': {
          // L27-07 : démos publiées dont le mode est interdit ou sans expiration sous la limite
          const items = [];
          let locked = 0;
          for (const d of t.demos.filter(
            (x) => x.workspace_id === a.p_ws && x.status === 'published' && !x.deleted_at,
          )) {
            const acc = (t.demo_access || []).find((x) => x.demo_id === d.id);
            if (acc?.locked_by_rules) continue;
            const mode = acc?.mode || 'link';
            if (!a.p_modes.includes(mode)) {
              items.push({ title: d.title, kind: 'mode', mode });
              if (!a.p_modes.includes('link') && !(a.p_modes.includes('password') && acc?.password)) locked++;
            } else if (
              a.p_max_days &&
              (!acc?.expires_at || Date.parse(acc.expires_at) > Date.now() + a.p_max_days * 864e5)
            )
              items.push({ title: d.title, kind: 'expiry', mode });
          }
          return json(route, 200, { count: items.length, locked, items: items.slice(0, 5) });
        }
        case 'set_share_rules': {
          const ws = t.workspaces.find((w) => w.id === a.p_ws);
          if (ws?.plan_code !== 'enterprise')
            return json(route, 400, { code: 'P0001', message: 'PLAN_REQUIRED:share_rules' });
          state.shareRulesCalls = [...(state.shareRulesCalls || []), a];
          let fixed = 0;
          let lockedN = 0;
          if (a.p_fix)
            for (const d of t.demos.filter((x) => x.workspace_id === a.p_ws && x.status === 'published')) {
              if (!t.demo_access) t.demo_access = [];
              let acc = t.demo_access.find((x) => x.demo_id === d.id);
              const mode = acc?.mode || 'link';
              if (a.p_modes.includes(mode)) continue;
              if (!acc)
                t.demo_access.push(
                  (acc = { demo_id: d.id, workspace_id: a.p_ws, mode: 'link', ask_email: false }),
                );
              if (a.p_modes.includes('password') && acc.password) {
                acc.mode = 'password';
                fixed++;
              } else {
                acc.locked_by_rules = true;
                lockedN++;
              }
            }
          t.share_rules = t.share_rules.filter((r) => r.workspace_id !== a.p_ws);
          t.share_rules.push({
            workspace_id: a.p_ws,
            modes: a.p_modes,
            max_link_days: a.p_max_days,
            publish_role: a.p_publish_role,
            exports_allowed: a.p_exports,
          });
          return json(route, 200, { fixed, locked: lockedN });
        }
        case 'set_default_style': {
          // L27-03 : style livré (ligne masquée) ou style de l'espace
          const rows = t.themes.filter((x) => x.workspace_id === a.p_ws);
          for (const r of rows) r.is_default = false;
          if (a.p_theme) {
            t.themes = t.themes.filter((x) => !(x.workspace_id === a.p_ws && x.builtin_key));
            const r = t.themes.find((x) => x.id === a.p_theme);
            if (r) r.is_default = true;
          } else {
            const tokens = builtinStyles()[a.p_builtin];
            if (!tokens) return json(route, 400, { code: 'P0001', message: 'NOT_FOUND' });
            let r = rows.find((x) => x.builtin_key);
            if (!r)
              t.themes.push(
                (r = { id: crypto.randomUUID(), workspace_id: a.p_ws, name: 'Par défaut', created_by: null }),
              );
            Object.assign(r, { builtin_key: a.p_builtin, tokens, is_default: true });
          }
          return json(route, 200, null);
        }
        case 'default_style_impact':
          return json(
            route,
            200,
            t.demos.filter((d) => d.workspace_id === a.p_ws && !d.deleted_at && !d.settings?.theme?.primary)
              .length,
          );
        case 'workspace_onboarding': {
          // L26-01 : étapes fixées par le test (state.onboarding), sinon déduites des données
          const ws = a.p_ws;
          const st = state.onboarding || {
            brand: false,
            extension: false,
            capture: t.steps.some((x) => x.workspace_id === ws && x.image_path),
            pii: false,
            publish: t.demos.some((d) => d.workspace_id === ws && d.status === 'published'),
            // Une invitation envoyée suffit (comme la fonction du serveur), sans attendre l'acceptation
            invite:
              t.members.filter((m) => m.workspace_id === ws).length >= 2 ||
              (t.invitations || []).some((i) => i.workspace_id === ws),
            distribute: false,
            // Étapes imposées par le test, les autres restant déduites des données
            ...(state.onboardingPartial || {}),
          };
          const pref = t.onboarding_prefs.find((p) => p.workspace_id === ws);
          return json(route, 200, {
            steps: st,
            doneAt: state.onboardingDoneAt ?? null,
            hiddenAt: pref?.hidden_at ?? null,
          });
        }
        // L41 : vote et commentaire sur l'aide, Nouveautés, Console propriétaire (état en mémoire)
        case 'help_vote': {
          const id = crypto.randomUUID();
          state.helpFeedback = [
            ...(state.helpFeedback || []).filter((x) => x.p_article !== a.p_article),
            { id, ...a },
          ];
          return json(route, 200, id);
        }
        case 'help_comment': {
          if (/@|\d{9,}/.test(String(a.p_text).replace(/[\s.]/g, '')))
            return json(route, 400, { message: 'PERSONAL_DATA', code: 'P0001' });
          state.helpComments = [...(state.helpComments || []), a];
          return json(route, 200, null);
        }
        case 'my_help_vote': {
          const v = (state.helpFeedback || []).find((x) => x.p_article === a.p_article);
          return json(route, 200, v ? { id: v.id, helpful: v.p_helpful, commented: false } : null);
        }
        case 'list_product_news':
          return json(
            route,
            200,
            (state.news || [])
              .filter((n) => n.state === 'published')
              .map((n) => ({ ...n, unread: !state.newsSeenAt || n.publishedAt > state.newsSeenAt })),
          );
        case 'news_unseen_count':
          return json(
            route,
            200,
            (state.news || []).filter(
              (n) => n.state === 'published' && (!state.newsSeenAt || n.publishedAt > state.newsSeenAt),
            ).length,
          );
        case 'news_mark_seen':
          state.newsSeenAt = new Date().toISOString();
          return json(route, 200, null);
        case 'console_me':
          return json(route, 200, state.platformRole ?? null);
        case 'create_demo_from_template': {
          const tpl = t.demo_templates.find(
            (x) => x.id === a.p_template && (x.workspace_id === null || x.workspace_id === a.p_ws),
          );
          if (!tpl) return json(route, 400, { message: 'TEMPLATE_NOT_FOUND', code: 'P0001' });
          const base = t.demos[0];
          const id = `demo-${crypto.randomUUID().slice(0, 6)}`;
          t.demos.push({
            ...base,
            id,
            workspace_id: a.p_ws,
            folder_id: a.p_folder ?? null,
            title: tpl.name,
            status: 'draft',
            current_version_id: null,
            settings: { ...(tpl.structure.settings || {}) },
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
          let pos = 0;
          const ids = [];
          (tpl.structure.chapters || []).forEach((c, ci) => {
            let chap = null;
            if (c.title) {
              chap = crypto.randomUUID();
              t.chapters.push({ id: chap, demo_id: id, workspace_id: a.p_ws, title: c.title, position: ci });
            }
            for (const st of c.steps || []) {
              if (st.type === 'quiz') continue;
              const sid = crypto.randomUUID();
              ids.push(sid);
              const text = ['popup', 'fin', 'texte'].includes(st.type);
              const options = { ...(st.options || {}) };
              if (st.type === 'popup') options.display = 'popup';
              if (st.type === 'saisie' && st.typing)
                options.animation = {
                  type: 'typing',
                  text: st.typing,
                  field: null,
                  fieldLabel: '',
                  speed: 'normal',
                };
              const img = tpl.workspace_id === a.p_ws && st.image ? st.image : null;
              t.steps.push({
                ...t.steps[0],
                id: sid,
                demo_id: id,
                workspace_id: a.p_ws,
                position: pos++,
                chapter_id: chap,
                kind: text ? 'text' : 'image',
                title: st.title || '',
                body: st.body || '',
                options,
                cta: st.cta || null,
                image_path: img ? img.path : null,
                image_width: img ? img.width : null,
                image_height: img ? img.height : null,
                blurs: img ? img.blurs || [] : [],
                page_url: null,
                page_title: null,
                element_meta: {},
                presenter_notes: '',
                to_capture: !text && !img,
              });
              if (!text) {
                const hs =
                  st.hotspots && st.hotspots.length
                    ? st.hotspots
                    : [{ x: 0.45, y: 0.45, w: 0.1, h: 0.06, title: st.bubble || '', body: '' }];
                hs.forEach((h, hi) =>
                  t.hotspots.push({
                    ...t.hotspots[0],
                    id: crypto.randomUUID(),
                    step_id: sid,
                    demo_id: id,
                    workspace_id: a.p_ws,
                    x: h.x,
                    y: h.y,
                    w: h.w,
                    h: h.h,
                    title: h.title || '',
                    body: h.body || '',
                    action: { type: 'next' },
                    position: hi,
                  }),
                );
              }
            }
          });
          (tpl.structure.quiz || []).forEach((q, qi) =>
            t.quiz_questions.push({
              id: crypto.randomUUID(),
              demo_id: id,
              workspace_id: a.p_ws,
              position: qi,
              type: q.type,
              prompt: q.prompt,
              answers: q.answers,
              explanation: q.explanation || '',
              step_id: null,
              points: q.points || 1,
            }),
          );
          state.lastTemplateDemo = id;
          return json(route, 200, id);
        }
        case 'save_demo_as_template': {
          const d = t.demos.find((x) => x.id === a.p_demo);
          const steps = t.steps.filter((x) => x.demo_id === d.id).sort((x, y) => x.position - y.position);
          const toJson = (x) => ({
            type:
              x.kind === 'text'
                ? x.options?.display === 'popup'
                  ? 'popup'
                  : 'texte'
                : x.options?.animation?.type === 'typing'
                  ? 'saisie'
                  : 'bulle',
            title: x.title,
            body: x.body,
            ...(a.p_with_captures && x.image_path
              ? {
                  image: { path: x.image_path, width: x.image_width, height: x.image_height, blurs: x.blurs },
                }
              : {}),
            hotspots: t.hotspots
              .filter((h) => h.step_id === x.id)
              .map((h) => ({ x: h.x, y: h.y, w: h.w, h: h.h, title: h.title, body: h.body })),
          });
          const chapters = t.chapters
            .filter((c) => c.demo_id === d.id)
            .sort((x, y) => x.position - y.position)
            .map((c) => ({ title: c.title, steps: steps.filter((x) => x.chapter_id === c.id).map(toJson) }));
          const loose = steps.filter((x) => !x.chapter_id).map(toJson);
          const row = {
            id: `tpl-${crypto.randomUUID().slice(0, 6)}`,
            workspace_id: d.workspace_id,
            builtin_key: null,
            name: a.p_name,
            description: a.p_description || '',
            category: a.p_category,
            icon: 'layout-template',
            structure: {
              settings: d.settings || {},
              chapters: [...(loose.length ? [{ title: '', steps: loose }] : []), ...chapters],
              quiz: t.quiz_questions.filter((q) => q.demo_id === d.id),
            },
            with_captures: !!a.p_with_captures,
            created_by: state.user.id,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          t.demo_templates.push(row);
          state.lastTemplateArgs = a;
          return json(route, 200, row.id);
        }
        case 'duplicate_demo': {
          const src = t.demos.find((d) => d.id === a.p_demo);
          const id = `demo-${crypto.randomUUID().slice(0, 6)}`;
          t.demos.push({
            ...src,
            id,
            title: `${src.title} (copie)`,
            status: 'draft',
            current_version_id: null,
          });
          // L30-03 : étapes et bulles copiées (positions conservées), comme la RPC réelle
          for (const st of t.steps.filter((x) => x.demo_id === src.id)) {
            const sid = `${st.id}-${id}`;
            t.steps.push({ ...st, id: sid, demo_id: id });
            for (const h of t.hotspots.filter((x) => x.step_id === st.id))
              t.hotspots.push({ ...h, id: `${h.id}-${id}`, step_id: sid, demo_id: id });
          }
          return json(route, 200, id);
        }
        // r107 : actions groupées (même contrat que la RPC : { done: [{ id, was, folder }], refused: [{ id, reason }] }).
        // state.bulkRefuse : ids refusés pour « droits insuffisants » (résultat partiel)
        case 'demos_bulk': {
          const done = [];
          const refused = [];
          state.lastBulk = a;
          for (const id of a.p_ids || []) {
            const d = t.demos.find((x) => x.id === id);
            if (!d || (a.p_action === 'restore') !== !!d.deleted_at) {
              refused.push({ id, reason: 'not_found' });
              continue;
            }
            if ((state.bulkRefuse || []).includes(id)) {
              refused.push({ id, reason: 'forbidden' });
              continue;
            }
            done.push({ id, was: d.status, folder: d.folder_id ?? null });
            if (a.p_action === 'archive') d.status = 'archived';
            else if (a.p_action === 'unarchive' && d.status === 'archived') d.status = 'draft';
            else if (a.p_action === 'delete') d.deleted_at = new Date().toISOString();
            else if (a.p_action === 'restore') d.deleted_at = null;
            else if (a.p_action === 'move') d.folder_id = a.p_folder ?? null;
          }
          return json(route, 200, { done, refused });
        }
        case 'demos_status_restore': {
          for (const it of a.p_items || []) {
            const d = t.demos.find((x) => x.id === it.id);
            if (d) d.status = it.status === 'published' && !d.current_version_id ? 'draft' : it.status;
          }
          return json(route, 200, null);
        }
        case 'publish_demo': {
          const d = t.demos.find((x) => x.id === a.p_demo);
          // P2-3 : étapes masquées non publiées ; leurs liens mènent à l'étape visible suivante, sinon à la fin
          const allSteps = t.steps.filter((s) => s.demo_id === d.id).sort((x, y) => x.position - y.position);
          const steps = allSteps.filter((s) => s.options?.hidden !== true);
          const skip = (act) => {
            const at = act?.type === 'goto' ? allSteps.findIndex((s) => s.id === act.stepId) : -1;
            if (at < 0 || allSteps[at].options?.hidden !== true) return act;
            const to = allSteps.slice(at).find((s) => s.options?.hidden !== true);
            return to ? { type: 'goto', stepId: to.id } : { type: 'end' };
          };
          if (!steps.length) return json(route, 400, { message: 'DEMO_EMPTY', code: 'P0001' });
          const toCapture = steps.filter((s) => s.to_capture && !s.image_path).length;
          if (toCapture) return json(route, 400, { message: `TO_CAPTURE:${toCapture}`, code: 'P0001' });
          const ws = t.workspaces?.find((w) => w.id === d.workspace_id);
          // D20 : en accès par domaine, ni « liens publics désactivés » ni les deux cases ; journal { mode, domains }
          const acc = (t.demo_access || []).find((x) => x.demo_id === d.id);
          const domain = acc?.mode === 'domain' && (acc.domains || []).length > 0;
          // PB-03 : une première publication respecte les accès permis par les règles
          const permis = t.share_rules.find((x) => x.workspace_id === d.workspace_id)?.modes;
          if (
            permis &&
            !permis.includes(acc?.mode ?? 'link') &&
            !t.demo_versions.some((v) => v.demo_id === d.id)
          )
            return json(route, 400, { message: 'RULE_MODE', code: 'P0001' });
          if (!domain && ws && ws.public_links_enabled === false)
            return json(route, 400, { message: 'PUBLIC_DISABLED', code: 'P0001' });
          if (!domain && (!a.p_ack?.reviewed || !a.p_ack?.fictional))
            return json(route, 400, { message: 'GDPR_ACK_REQUIRED', code: 'P0001' });
          state.lastAck = domain ? { mode: 'domain', domains: acc.domains } : a.p_ack;
          const baBad = allSteps.findIndex(
            (s) =>
              s.options?.hidden !== true &&
              s.kind === 'before_after' &&
              (!s.image_path || !s.before_image_path),
          );
          if (baBad >= 0)
            return json(route, 400, { message: `BEFORE_AFTER_INCOMPLETE:${baBad + 1}`, code: 'P0001' });
          const versionId = crypto.randomUUID();
          const number = t.demo_versions.filter((v) => v.demo_id === d.id).length + 1;
          // Page HTML, comme publish_demo : nom tiré des opérations, copie fixe seule si un contenu est masqué
          const htmlPub = (s) => {
            const ops = (s.html_ops || []).map(({ before: _avant, ...o }) => o);
            const kinds = ['blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart'];
            const baked = ops.filter((o) => kinds.includes(o.op));
            const md5 = (x) => require('crypto').createHash('md5').update(x).digest('hex');
            return {
              url: `assets/${s.id}-h-${md5(s.html_path + (baked.length ? JSON.stringify(baked) : ''))}.html`,
              ops,
              title: s.html_meta?.title || '',
              viewport: s.html_meta?.viewport || null,
              ...(s.html_meta?.scroll ? { scroll: s.html_meta.scroll } : {}),
              links: [],
              live:
                s.html_live_path && !ops.some((o) => kinds.includes(o.op))
                  ? { url: `assets/${s.id}-l-${md5(s.html_live_path)}.json` }
                  : null,
              fixed: ops.some((o) => kinds.includes(o.op)) || s.html_meta?.liveSkip === 'masked',
            };
          };
          // Images ajoutées visibles ; la copie publiée change de nom avec elles (comme publish_demo)
          const visibleImages = (s) => (s.options?.images || []).filter((i) => !i.hidden);
          const pubName = (s) =>
            visibleImages(s).length
              ? `${s.id}-${crypto
                  .createHash('md5')
                  .update(JSON.stringify([visibleImages(s), s.blurs || [], s.options?.crop || null]))
                  .digest('hex')
                  .slice(0, 8)}`
              : s.id;
          const manifest = {
            schemaVersion: 1,
            demoId: d.id,
            versionId,
            workspaceId: d.workspace_id,
            title: d.title,
            locale: 'fr',
            publishedAt: new Date().toISOString(),
            // r108 : vignette choisie, comme le déclencheur demo_versions_cover
            ...(d.cover_path &&
            !allSteps.some((s) => s.options?.hidden === true && d.cover_path.includes(`/cover-${s.id}-`))
              ? { cover: `assets/${d.cover_path.split('/')[2]}` }
              : {}),
            theme: { ...(d.settings.theme || {}) },
            dataset: ((x) =>
              x && {
                columns: x.columns,
                rows: x.rows,
                bindings: x.bindings,
                rowMode: x.row_mode,
                linkColumn: x.link_column,
              })((t.demo_datasets || []).find((x) => x.demo_id === d.id) || null),
            variables: t.variables.map((v) => ({ key: v.key, label: v.label, default: v.default_value })),
            chapters: [],
            forms: t.forms
              .filter((f) => f.demo_id === d.id)
              .map((f) => ({
                id: f.id,
                title: f.title,
                description: f.description,
                submitLabel: f.submit_label,
                fields: f.fields,
                consentText: f.consent_text,
                skippable: f.skippable,
              })),
            allowedEmbedOrigins: d.settings.allowedEmbedOrigins || [],
            trackUrl: null,
            // Comme publish_demo : type de démo et réglages du Sandbox
            kind: d.kind || 'guided',
            sandbox: d.kind === 'sandbox' ? d.sandbox : null,
            steps: steps.map((s) => ({
              id: s.id,
              chapterId: null,
              kind: s.kind,
              image: s.image_path
                ? { url: `assets/${pubName(s)}.webp`, width: s.image_width, height: s.image_height }
                : null,
              html: s.kind === 'html' && s.html_path ? htmlPub(s) : null,
              // Comme publish_demo : recadrage, et images ajoutées réduites à leur place et à leur
              // texte alternatif (elles sont incrustées par l'app, leur chemin n'est jamais publié)
              ...(s.options?.crop || s.options?.fullPage?.path || visibleImages(s).length || s.options?.tab
                ? {
                    options: {
                      ...Object.fromEntries(
                        ['tab', 'tabCaptured', 'showTabs'].flatMap((k) =>
                          s.options?.[k] === undefined ? [] : [[k, s.options[k]]],
                        ),
                      ),
                      ...(s.options?.crop ? { crop: s.options.crop } : {}),
                      ...(s.options?.fullPage?.path
                        ? {
                            fullPage: {
                              ...(({ path: _p, masks: _m, ...rest }) => rest)(s.options.fullPage),
                              url: `assets/${pageName(s)}.webp`,
                              ...(pageMasks(s) ? { masks: pageMasks(s) } : {}),
                            },
                            ...(s.options.animation ? { animation: s.options.animation } : {}),
                          }
                        : {}),
                      ...(visibleImages(s).length
                        ? {
                            images: visibleImages(s)
                              .filter((i) => !i.decorative && (i.alt || '').trim())
                              .map((i) => ({ x: i.x, y: i.y, w: i.w, h: i.h, alt: i.alt })),
                          }
                        : {}),
                    },
                  }
                : {}),
              snapshotUrl: null,
              // Comme publish_demo : vidéo et webcam enregistrée à part (fichiers du bucket videos)
              ...(s.kind === 'video' && s.video_path
                ? {
                    video: {
                      ...(({ frames: _i, webcam: _w, ...rest }) => rest)(s.video || {}),
                      url: `assets/${s.id}-v.${s.video_path.split('.').pop()}`,
                      durationMs: s.video_duration_ms,
                      frames: Object.fromEntries(
                        Object.entries(s.video?.frames || {}).map(([k, f]) => [k, frameName(s, f)]),
                      ),
                      webcam: s.webcam_path
                        ? {
                            show: true,
                            pos: 'br',
                            size: 'm',
                            ...(s.video?.webcam || {}),
                            url: `assets/${s.id}-w.webm`,
                          }
                        : null,
                    },
                  }
                : {}),
              // L17 : comme publish_demo (capture « Avant », sans les sources)
              beforeAfter:
                s.kind === 'before_after' && s.before_image_path
                  ? {
                      ...(({ sources, ...rest }) => rest)(s.options?.beforeAfter || {}),
                      before: {
                        url: `assets/${s.id}-b.webp`,
                        width: s.before_image_width,
                        height: s.before_image_height,
                      },
                      beforeBlurs: s.before_blurs || [],
                    }
                  : null,
              title: s.title,
              body: s.body,
              blurs: s.blurs,
              zoom: s.zoom,
              cta: s.cta,
              gateFormId: s.gate_form_id,
              hotspots: t.hotspots
                .filter((h) => h.step_id === s.id)
                .map((h) => ({
                  id: h.id,
                  x: h.x,
                  y: h.y,
                  w: h.w,
                  h: h.h,
                  title: h.title,
                  body: h.body,
                  placement: h.placement,
                  action: skip(h.action),
                  cta: h.cta,
                  pulse: h.pulse,
                })),
            })),
          };
          // Comme la base (demo_versions_zz_reduced) : variables utilisées seulement, bulle webcam affichée seulement ;
          // la réponse garde le manifeste complet, c'est l'enregistrement qui est réduit
          t.demo_versions.push({
            id: versionId,
            demo_id: d.id,
            number,
            manifest: publishedDataset(quiet(cutVideos(reduced(manifest)))),
            dataset_rows: manifest.dataset?.rows ?? null,
            published_by: state.user.id,
            published_at: new Date().toISOString(),
            access_mode: acc?.mode ?? 'link',
            // F1 : confirmation RGPD (auteur, date) quand la publication est publique
            public_ack: a.p_ack ? { by: state.user.id, at: new Date().toISOString(), reviewed: true } : null,
          });
          (state.drafts ??= {})[versionId] = draftOf(t, d.id);
          return json(route, 200, {
            versionId,
            number,
            manifest,
            copies: [
              ...steps
                .filter((s) => s.image_path)
                .map((s) => ({
                  from: s.image_path,
                  to: `${d.id}/assets/${pubName(s)}.webp`,
                  ...(visibleImages(s).length ? { images: visibleImages(s) } : {}),
                })),
              ...steps
                .filter((s) => s.kind === 'before_after' && s.before_image_path)
                .map((s) => ({ from: s.before_image_path, to: `${d.id}/assets/${s.id}-b.webp` })),
              // L25-01 : page entière (animation de défilement)
              ...steps
                .filter((s) => s.image_path && s.options?.fullPage?.path)
                .map((s) => ({ from: s.options.fullPage.path, to: `${d.id}/assets/${pageName(s)}.webp` })),
              ...steps
                .filter((s) => s.kind === 'video' && s.video_path)
                .flatMap((s) =>
                  Object.values(s.video?.frames || {}).map((f) => ({
                    from: f,
                    to: `${d.id}/${frameName(s, f)}`,
                  })),
                ),
              ...steps
                .filter((s) => s.kind === 'video' && s.video_path)
                .flatMap((s) =>
                  [
                    [s.video_path, 'v'],
                    [s.webcam_path, 'w'],
                  ]
                    .filter(([from]) => from)
                    .map(([from, x]) => ({
                      from,
                      to: `${d.id}/assets/${s.id}-${x}.${from.split('.').pop()}`,
                      bucket: 'videos',
                    })),
                ),
              // A8 et Sandbox v2 : page HTML, et son enregistrement s'il est publié
              ...steps
                .filter((s) => s.kind === 'html' && s.html_path)
                .flatMap((s) => {
                  const h = htmlPub(s);
                  return [
                    { from: s.html_path, to: `${d.id}/${h.url}`, bucket: 'html' },
                    ...(h.live
                      ? [{ from: s.html_live_path, to: `${d.id}/${h.live.url}`, bucket: 'html_live' }]
                      : []),
                  ];
                }),
            ],
          });
        }
        // Dette du 16/12 : comme la base, démos en ligne dont la version garde une étape recadrée (options.crop)
        case 'open_comments': {
          // RE-02 : comme la base, par démo, le nombre et le premier commentaire ouvert (étape, puis date)
          const rang = (c) => (t.steps.find((x) => x.id === c.step_id) || {}).position ?? 0;
          const ouverts = (t.step_comments || [])
            .filter((c) => !c.resolved_at && t.demos.some((d) => d.id === c.demo_id && !d.deleted_at))
            .sort((x, y) => rang(x) - rang(y) || x.created_at.localeCompare(y.created_at));
          const par = new Map();
          for (const c of ouverts) {
            const r = par.get(c.demo_id);
            if (r) r.open += 1;
            else par.set(c.demo_id, { demo_id: c.demo_id, open: 1, step_id: c.step_id, comment_id: c.id });
          }
          return json(route, 200, [...par.values()]);
        }
        case 'demos_crop_to_republish': {
          const rows = t.demos
            .filter((d) => d.workspace_id === a.p_ws && (!a.p_demo || d.id === a.p_demo))
            .filter((d) => d.status === 'published' && !d.deleted_at && d.current_version_id)
            .map((d) => {
              const v = t.demo_versions.find((x) => x.id === d.current_version_id);
              const steps = ((v && v.manifest && v.manifest.steps) || []).filter(
                (st) => st && st.options && st.options.crop && typeof st.options.crop === 'object',
              ).length;
              return { demo_id: d.id, title: d.title, steps };
            })
            .filter((r) => r.steps > 0);
          return json(route, 200, rows);
        }
        // Démos à revoir, comme la base : recadrage, masquage d'avant « -m3 », vidéos de l'extension pas encore vérifiées
        case 'demos_to_review': {
          const vieux = (blurs, url) => !!blurs?.length && !!url && !/-m3\.webp$/.test(url);
          const rows = t.demos
            .filter((d) => d.workspace_id === a.p_ws && (!a.p_demo || d.id === a.p_demo) && !d.deleted_at)
            .map((d) => {
              const v =
                d.status === 'published' && t.demo_versions.find((x) => x.id === d.current_version_id);
              const etapes = (v && v.manifest?.steps) || [];
              return {
                demo_id: d.id,
                title: d.title,
                online: !!v,
                crops: etapes.filter((s) => s?.options?.crop && typeof s.options.crop === 'object').length,
                masks: etapes.some(
                  (s) =>
                    vieux(s?.blurs, s?.image?.url) ||
                    vieux(s?.beforeAfter?.beforeBlurs, s?.beforeAfter?.before?.url),
                ),
                videos: t.steps
                  .filter((s) => s.demo_id === d.id && s.kind === 'video' && s.video_path && !s.deleted_at)
                  // Version de l'extension absente, ou d'avant la 0.4.21
                  .filter((s) => {
                    const n = (s.element_meta?.capture?.ext || '0').split('.').map(Number);
                    return (n[0] || 0) * 1e6 + (n[1] || 0) * 1e3 + (n[2] || 0) < 4021;
                  })
                  .filter((s) => !s.element_meta?.imported && !s.element_meta?.verifiedAt)
                  .map((s) => s.id),
              };
            })
            .filter((r) => r.crops || r.masks || r.videos.length);
          return json(route, 200, rows);
        }
        // Comme la base (manifest_data_outdated) : démos en ligne dont le contenu publié est à mettre à jour
        case 'demos_data_to_update': {
          const rows = t.demos
            .filter((d) => d.workspace_id === a.p_ws && (!a.p_demo || d.id === a.p_demo))
            .filter((d) => d.status === 'published' && !d.deleted_at)
            .filter((d) => {
              const m = t.demo_versions.find((x) => x.id === d.current_version_id)?.manifest;
              return (
                !!m &&
                (dataOutdated(m, t.steps) ||
                  videosOutdated(m, t.steps) ||
                  quietOutdated(m) ||
                  datasetOutdated(m))
              );
            })
            .map((d) => ({ demo_id: d.id, title: d.title }));
          return json(route, 200, rows);
        }
        case 'variable_usage': {
          // Usages de {{clé}} dans les titres et textes des étapes et des bulles des démos actives
          if (!/^[a-z][a-z0-9_]{0,39}$/.test(a.p_key || '')) return json(route, 200, []);
          const re = new RegExp(`\\{\\{\\s*${a.p_key}\\s*(\\|[^}]*)?\\}\\}`, 'g');
          const rows = t.demos
            .filter((d) => d.workspace_id === a.p_ws && !d.deleted_at)
            .map((d) => {
              const texts = [
                ...t.steps.filter((x) => x.demo_id === d.id && !x.deleted_at),
                ...t.hotspots.filter((x) => x.demo_id === d.id),
              ].map((x) => `${x.title || ''} ${x.body || ''}`);
              const uses = texts.reduce((n, x) => n + (x.match(re) || []).length, 0);
              return { demo_id: d.id, title: d.title, uses, hidden: 0, invisible: !!d.invisible };
            })
            .filter((r) => r.uses > 0);
          // Démos marquées `invisible` (dossier restreint) : une ligne sans titre, comme la base
          const unseen = rows.filter((r) => r.invisible);
          const out = rows.filter((r) => !r.invisible).map(({ invisible: _i, ...r }) => r);
          if (unseen.length)
            out.push({
              demo_id: null,
              title: null,
              uses: unseen.reduce((n, r) => n + r.uses, 0),
              hidden: unseen.length,
            });
          return json(route, 200, out);
        }
        // VE-01 : comme la base, une publication interrompue (jamais mise en ligne, sans fichier) n'est pas listée
        case 'demo_versions_list': {
          const d = t.demos.find((x) => x.id === a.p_demo);
          return json(
            route,
            200,
            t.demo_versions
              .filter(
                (v) =>
                  v.demo_id === a.p_demo &&
                  (v.id === d?.current_version_id ||
                    state.storage[`published/${v.demo_id}/v${v.number}.json`]),
              )
              .sort((x, y) => y.number - x.number)
              .map((v) => ({
                id: v.id,
                number: v.number,
                published_at: v.published_at,
                published_by: v.published_by,
                steps: v.manifest?.steps?.length ?? 0,
                access_mode: v.access_mode ?? null,
                online: d.status === 'published' && d.current_version_id === v.id,
                restorable: !!(state.drafts || {})[v.id],
              })),
          );
        }
        case 'demo_versions_same': {
          const now = draftCore(draftOf(t, a.p_demo));
          return json(
            route,
            200,
            t.demo_versions
              .filter((v) => v.demo_id === a.p_demo && state.drafts?.[v.id])
              .filter((v) => draftCore(state.drafts[v.id]) === now)
              .map((v) => v.id),
          );
        }
        // VE-02 : comme la base, le brouillon remplacé est gardé et rendu (kept) ; étapes absentes à la corbeille
        case 'restore_version':
        case 'restore_draft': {
          const wanted = (state.drafts || {})[a.p_version || a.p_kept];
          if (!wanted) return json(route, 400, { message: 'VERSION_UNAVAILABLE', code: 'P0001' });
          if (state.versionFail)
            return json(route, 400, { message: `VERSION_FILES:${state.versionFail}`, code: 'P0001' });
          const kept = crypto.randomUUID();
          state.drafts[kept] = draftOf(t, wanted.demo.id);
          const next = structuredClone(wanted);
          const d = t.demos.find((x) => x.id === next.demo.id);
          for (const k of ['title', 'settings', 'sandbox', 'device', 'viewport', 'cover_path', 'theme_id'])
            d[k] = next.demo[k];
          d.updated_at = new Date().toISOString();
          for (const [table, rows] of Object.entries(next.rows))
            t[table] = [...(t[table] || []).filter((r) => r.demo_id !== d.id), ...rows];
          // Identique à la version en ligne : la date de sa publication, la démo n'est plus « Modifiée »
          const live = t.demo_versions.find((v) => v.id === d.current_version_id);
          if (
            live &&
            state.drafts[live.id] &&
            draftCore(state.drafts[live.id]) === draftCore(draftOf(t, d.id))
          )
            d.updated_at = live.published_at;
          return json(route, 200, { kept, voices: state.versionVoices || 0 });
        }
        case 'finalize_publication': {
          const v = t.demo_versions.find((x) => x.id === a.p_version);
          const d = t.demos.find((x) => x.id === v.demo_id);
          // Dette 1 : comme la base (manifest_bake_crops), le manifeste enregistré suit les captures découpées
          // Puis les images masquées, sous leur nom à jour (manifest_bake_masks)
          const cover = v.manifest.cover?.replace(/\.webp$/, '-m3.webp');
          v.manifest = {
            ...v.manifest,
            ...(cover && state.storage[`published/${d.id}/${cover}`] ? { cover } : {}),
            steps: (v.manifest.steps || []).map((s) =>
              [bakeCrop, bakeMasks, bakePlain, bakeVideos, bakePage].reduce((x, f) => f(state, d.id, x), s),
            ),
          };
          // Logo : sa copie réduite, si l'app l'a déposée (manifest_bake_logo)
          const lg =
            /^(https?:\/\/[^/]+\/storage\/v1\/object\/public\/)(?!published\/)(?:[^?#]+\/)([^/?#]+)\.\w+$/.exec(
              v.manifest.theme?.logoUrl || '',
            );
          const copie = lg && `published/${d.id}/assets/logo-${lg[2]}-c1.webp`;
          if (copie && state.storage[copie])
            v.manifest = { ...v.manifest, theme: { ...v.manifest.theme, logoUrl: lg[1] + copie } };
          d.status = 'published';
          d.current_version_id = v.id;
          return json(route, 200, null);
        }
        case 'unpublish_demo': {
          t.demos.find((x) => x.id === a.p_demo).status = 'draft';
          return json(route, 200, null);
        }
        case 'create_workspace': {
          // Nouvel espace vide (comme en vrai) : aucune démo, aucune vue
          const ws = {
            ...(t.workspaces[0] ?? seed().tables.workspaces[0]),
            id: crypto.randomUUID(),
            name: a.p_name,
            slug: null,
          };
          t.workspaces.push(ws);
          t.members.push({
            workspace_id: ws.id,
            user_id: t.members[0]?.user_id ?? state.user.id,
            role: 'owner',
            created_at: '2026-01-01',
          });
          return json(route, 200, ws);
        }
        case 'track_events':
          state.events.push(...(a.p_batch?.events || []));
          return json(route, 200, (a.p_batch?.events || []).length);
        case 'submit_lead':
          t.leads.push({
            id: crypto.randomUUID(),
            email: a.p_email,
            fields: a.p_fields,
            demo_id: a.p_demo,
            consent: a.p_consent,
            created_at: new Date().toISOString(),
          });
          return json(route, 200, 'lead-id');
        case 'set_demo_password':
        case 'set_demo_access': {
          if (!t.demo_access) t.demo_access = [];
          let row = t.demo_access.find((x) => x.demo_id === a.p_demo);
          if (fn === 'set_demo_access' && a.p_mode === 'password' && !row?.password)
            return json(route, 400, { code: 'P0001', message: 'PASSWORD_REQUIRED' });
          if (
            fn === 'set_demo_access' &&
            a.p_mode === 'invite' &&
            !t.demo_access_invites.some((i) => i.demo_id === a.p_demo)
          )
            return json(route, 400, { code: 'P0001', message: 'INVITES_REQUIRED' });
          if (fn === 'set_demo_access' && a.p_mode === 'domain' && !(row?.domains || []).length)
            return json(route, 400, { code: 'P0001', message: 'DOMAINS_REQUIRED' });
          if (fn === 'set_demo_password' && (a.p_password || '').length < 8)
            return json(route, 400, { code: 'P0001', message: 'PASSWORD_LENGTH' });
          const demo = t.demos.find((d) => d.id === a.p_demo);
          if (!row) {
            row = {
              demo_id: a.p_demo,
              workspace_id: demo?.workspace_id,
              mode: 'link',
              ask_email: false,
              expires_at: null,
            };
            t.demo_access.push(row);
          }
          if (fn === 'set_demo_password') {
            Object.assign(row, {
              mode: 'password',
              password: a.p_password,
              password_changed_at: new Date().toISOString(),
            });
            state.grants = {};
          } else
            Object.assign(row, {
              mode: a.p_mode,
              ask_email: !!a.p_ask_email,
              expires_at: a.p_expires_at ?? null,
            });
          row.updated_at = new Date().toISOString();
          return json(route, 200, null);
        }
        // L39 : invités et domaines d'une démo
        case 'add_demo_invites': {
          const demo = t.demos.find((d) => d.id === a.p_demo);
          const list = [...new Set(a.p_emails.map((e) => e.trim().toLowerCase()))];
          const added = list.filter(
            (e) => !t.demo_access_invites.some((i) => i.demo_id === a.p_demo && i.email === e),
          );
          for (const e of added)
            t.demo_access_invites.push({
              demo_id: a.p_demo,
              workspace_id: demo?.workspace_id,
              email: e,
              invited_at: new Date().toISOString(),
              last_sent_at: null,
              opened_at: null,
            });
          // L11 : message de l'invitant (3e argument), gardé avec les invitations de cet envoi
          if (a.p_message !== undefined) {
            if (a.p_message.length > 500 || a.p_message.split('\n').length > 10)
              return json(route, 400, { code: 'P0001', message: 'INVITE_MESSAGE_TOO_LONG' });
            for (const i of t.demo_access_invites)
              if (i.demo_id === a.p_demo && list.includes(i.email)) i.message = a.p_message.trim() || null;
          }
          return json(route, 200, added.sort());
        }
        case 'remove_demo_invite': {
          t.demo_access_invites = t.demo_access_invites.filter(
            (i) => !(i.demo_id === a.p_demo && i.email === a.p_email),
          );
          return json(route, 200, null);
        }
        case 'set_demo_domains': {
          const v = [...new Set(a.p_domains.map((d) => d.trim().toLowerCase().replace(/^@/, '')))].sort();
          if (v.some((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) || d === 'gmail.com'))
            return json(route, 400, { code: 'P0001', message: 'DOMAIN_INVALID' });
          let row = t.demo_access.find((x) => x.demo_id === a.p_demo);
          if (!row) {
            row = {
              demo_id: a.p_demo,
              workspace_id: t.demos.find((d) => d.id === a.p_demo)?.workspace_id,
              mode: 'link',
              ask_email: false,
              expires_at: null,
            };
            t.demo_access.push(row);
          }
          row.domains = v;
          return json(route, 200, v);
        }
        // L14 : centre de formation (réglages)
        case 'center_slug_available': {
          const taken =
            (state.takenSlugs || []).includes(a.p_slug) ||
            (t.training_centers || []).some((c) => c.slug === a.p_slug && c.workspace_id !== a.p_ws);
          return json(route, 200, /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(a.p_slug) && !taken);
        }
        case 'save_center_draft': {
          if ((state.takenSlugs || []).includes(a.p_slug))
            return json(route, 400, { code: 'P0001', message: 'SLUG_TAKEN' });
          const list = (t.training_centers ||= []);
          let c = list.find((x) => x.workspace_id === a.p_ws);
          if (!c) {
            c = {
              workspace_id: a.p_ws,
              published: null,
              published_at: null,
              access_mode: 'link',
              password_changed_at: null,
            };
            list.push(c);
          }
          Object.assign(c, { slug: a.p_slug, draft: a.p_draft, updated_at: new Date().toISOString() });
          return json(route, 200, null);
        }
        case 'publish_center': {
          const c = (t.training_centers || []).find((x) => x.workspace_id === a.p_ws);
          if (!c) return json(route, 400, { code: 'P0001', message: 'NO_VISIBLE_PATH' });
          c.published = JSON.parse(JSON.stringify(c.draft));
          c.published_at = new Date().toISOString();
          return json(route, 200, c.published_at);
        }
        // r119 : démos montrables dans le Catalogue du Centre (lecture de l'ancienne page publique)
        case 'public_page_info': {
          const ws = t.workspaces.find((w) => w.id === a.p_ws);
          const c = (t.training_centers || []).find((x) => x.workspace_id === a.p_ws);
          const open = (d) => {
            const acc = (t.demo_access || []).find((x) => x.demo_id === d.id);
            return !acc || acc.mode === 'link';
          };
          return json(route, 200, {
            publicLinks: !!ws && ws.public_links_enabled !== false,
            demos: t.demos
              .filter(
                (d) => d.workspace_id === a.p_ws && d.status === 'published' && !d.deleted_at && open(d),
              )
              .map((d) => ({ id: d.id, title: d.title, kind: d.kind || 'guided' })),
            centre:
              c && c.published && (c.published.kind || 'training') !== 'demo'
                ? { title: c.published.title || ws.name }
                : null,
          });
        }
        case 'set_public_page_demo': {
          // r119 : une démo ajoutée ou retirée des démos choisies du Catalogue (brouillon, et version en ligne)
          const demo = t.demos.find((x) => x.id === a.p_demo);
          const c = (t.training_centers || []).find((x) => x.workspace_id === demo?.workspace_id);
          if (!c || c.draft?.kind !== 'demo' || !Array.isArray(c.draft?.demos))
            return json(route, 400, { code: 'P0001', message: 'NOT_CHOSEN' });
          const open = t.demos
            .filter(
              (x) =>
                x.workspace_id === demo.workspace_id &&
                x.status === 'published' &&
                !(t.demo_access || []).some((y) => y.demo_id === x.id && y.mode !== 'link'),
            )
            .map((x) => x.id);
          if (a.p_shown && !open.includes(demo.id))
            return json(route, 400, { code: 'P0001', message: 'DEMO_NOT_PUBLIC' });
          const list = c.draft.demos.filter((x) => x !== demo.id);
          const next = a.p_shown ? [...list, demo.id] : list;
          c.draft = { ...c.draft, demos: next };
          if (c.published?.kind === 'demo' && Array.isArray(c.published.demos))
            c.published = { ...c.published, demos: next };
          return json(route, 200, { enabled: true, chosen: true, shown: !!a.p_shown });
        }
        case 'save_public_page':
          // r119 : réserve en lecture seule, plus exécutable par l'app
          return json(route, 403, {
            code: '42501',
            message: 'permission denied for function save_public_page',
          });
        case 'dismiss_catalog_notice': {
          const c = (t.training_centers || []).find((x) => x.workspace_id === a.p_ws);
          if (c) c.catalog_notice = false;
          (state.catalogNoticeDismissed ||= []).push(a.p_ws);
          return json(route, 200, null);
        }
        // ALERT-01 : webhook entrant Slack de l'espace. state.slack garde l'adresse (jamais renvoyée) et
        // les tests envoyés (par /functions/v1/webhooks-dispatch { slack_test }) ; aucun appel réseau.
        case 'slack_webhook_connected':
          return json(route, 200, !!state.slack?.url);
        // Planche 4 : état (adresse masquée, jamais la partie secrète) et interrupteur des alertes
        case 'slack_webhook_info': {
          if (!state.slack?.url) return json(route, 200, { connected: false });
          const team = state.slack.url.slice('https://hooks.slack.com/services/'.length).split('/')[0];
          return json(route, 200, {
            connected: true,
            alerts: state.slack.alerts !== false,
            masked: `hooks.slack.com/services/${team.slice(0, 4)}…/••••`,
          });
        }
        case 'slack_webhook_alerts':
          if (state.slack) state.slack.alerts = a.p_on;
          return json(route, 200, null);
        case 'slack_webhook_set': {
          if (!/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_/-]{8,200}$/.test(a.p_url || ''))
            return json(route, 400, { code: '22023', message: 'SLACK_URL' });
          state.slack = { url: a.p_url, tests: state.slack?.tests ?? 0, queued: 0 };
          return json(route, 200, null);
        }
        case 'slack_webhook_remove':
          state.slack = null;
          return json(route, 200, null);
        case 'slack_webhook_test': {
          if (!state.slack?.url) return json(route, 200, null);
          state.slack.queued = (state.slack.queued ?? 0) + 1;
          return json(route, 200, 1000 + state.slack.queued);
        }
        case 'set_center_access': {
          const c = (t.training_centers || []).find((x) => x.workspace_id === a.p_ws);
          if (c) c.access_mode = a.p_mode;
          return json(route, 200, null);
        }
        case 'set_center_password': {
          const c = (t.training_centers || []).find((x) => x.workspace_id === a.p_ws);
          if (c) Object.assign(c, { access_mode: 'password', password_changed_at: new Date().toISOString() });
          (state.centerPasswords ||= []).push(a.p_password.length);
          return json(route, 200, null);
        }
        // L13 : suivi des apprenants. state.learners = réponse de learners_progress (paths, structures, learners)
        case 'learners_progress':
          return json(route, 200, state.learners || { paths: [], structures: [], learners: [] });
        case 'learner_detail':
          return json(
            route,
            200,
            (state.learnerDetail || {})[a.p_learner] || { events: [], attempts: [], reminders: [] },
          );
        case 'record_reminders': {
          const now = new Date().toISOString();
          const kept = (state.learners?.learners || []).filter(
            (l) =>
              a.p_learners.includes(l.id) &&
              l.email &&
              (!l.lastReminder || Date.now() - Date.parse(l.lastReminder) >= 72 * 3600e3),
          );
          for (const l of kept) l.lastReminder = now;
          return json(
            route,
            200,
            kept.map((l) => l.id),
          );
        }
        case 'grant_quiz_attempt': {
          const m = state.learners?.learners
            .find((l) => l.id === a.p_learner)
            ?.modules.find((x) => x.demoId === a.p_demo);
          if (m && m.max !== null) {
            m.max += 1;
            if (m.status === 'failed') m.status = 'in_progress';
          }
          return json(route, 200, 1);
        }
        case 'log_learners_export':
          (state.audit ||= []).push({ action: 'learners.export', rows: a.p_rows, columns: a.p_columns });
          return json(route, 200, null);
        case 'erase_learner': {
          const list = state.learners?.learners || [];
          const l = list.find((x) => x.id === a.p_learner);
          if (!l || String(a.p_confirm).trim().toLowerCase() !== (l.email || l.name).toLowerCase())
            return json(route, 400, { code: 'P0001', message: 'CONFIRMATION_MISMATCH' });
          state.learners.learners = list.filter((x) => x.id !== a.p_learner);
          (state.audit ||= []).push({ action: 'learner.erase' });
          return json(route, 200, null);
        }
        case 'mark_notifications_read': {
          // L22-05 : comme la RPC, seulement les notifications de l'utilisateur
          let n = 0;
          for (const x of t.notifications || [])
            if (x.user_id === state.user.id && !x.read_at && (!a.p_ids || a.p_ids.includes(x.id))) {
              x.read_at = new Date().toISOString();
              n++;
            }
          return json(route, 200, n);
        }
        // ===== L18 : médiathèque =====
        // §3.2 : menu d'une carte de la médiathèque
        case 'rename_media_file': {
          const f = (t.media_files || []).find((x) => x.id === a.p_id);
          if (f) f.name = a.p_name;
          return json(route, 200, null);
        }
        case 'set_media_kind': {
          const f = (t.media_files || []).find((x) => x.id === a.p_id);
          if (f && f.kind !== 'font') f.kind = a.p_kind;
          return json(route, 200, null);
        }
        case 'media_file_demos': {
          const f = (t.media_files || []).find((x) => x.id === a.p_id);
          return json(
            route,
            200,
            t.demos
              .filter((d) => f && !d.deleted_at && JSON.stringify(d.settings || {}).includes(f.path))
              .map((d) => ({ id: d.id, title: d.title })),
          );
        }
        case 'media_usage':
          return json(
            route,
            200,
            (t.media_files || []).map((m) => ({
              id: m.id,
              demos: t.demos.filter((d) => !d.deleted_at && JSON.stringify(d.settings || {}).includes(m.path))
                .length,
            })),
          );
        // ===== L18 : test A/B =====
        case 'ab_start': {
          const h = t.hotspots.find((x) => x.id === a.p_hotspot);
          const st = t.steps.find((x) => x.id === h.step_id);
          const list = (t.ab_tests ||= []);
          const run = list.find((x) => x.demo_id === st.demo_id && x.status === 'running');
          if (run) {
            const n =
              t.steps
                .filter((x) => x.demo_id === st.demo_id)
                .sort((x, y) => x.position - y.position)
                .findIndex((x) => x.id === run.step_id) + 1;
            return json(route, 400, { message: `AB_ALREADY_RUNNING:${n}`, code: 'P0001' });
          }
          const row = {
            id: crypto.randomUUID(),
            workspace_id: st.workspace_id,
            demo_id: st.demo_id,
            step_id: st.id,
            hotspot_id: h.id,
            status: 'running',
            split_b: 50,
            goal: 'completion',
            label_b: a.p_label || 'Variante B',
            variant_b: { title: h.title, body: h.body, cta: h.cta },
            history: [],
            kept: null,
            started_at: new Date(Date.now() - 5 * 86400000).toISOString(),
            ended_at: null,
            created_by: state.user.id,
          };
          list.push(row);
          return json(route, 200, row.id);
        }
        case 'ab_update': {
          const x = (t.ab_tests || []).find((y) => y.id === a.p_test);
          if (a.p_b) {
            x.variant_b = { ...x.variant_b, ...a.p_b };
            x.history.push({ at: new Date().toISOString(), fields: Object.keys(a.p_b) });
          }
          if (a.p_split) x.split_b = a.p_split;
          if (a.p_goal) x.goal = a.p_goal;
          if (a.p_label) x.label_b = a.p_label;
          return json(route, 200, null);
        }
        case 'ab_end': {
          const x = (t.ab_tests || []).find((y) => y.id === a.p_test);
          if (a.p_keep === 'B') {
            const h = t.hotspots.find((y) => y.id === x.hotspot_id);
            Object.assign(h, {
              title: x.variant_b.title,
              body: x.variant_b.body,
              cta: x.variant_b.cta ?? null,
            });
          }
          Object.assign(x, {
            status: a.p_keep ? 'ended' : 'stopped',
            kept: a.p_keep || null,
            ended_at: new Date().toISOString(),
          });
          return json(route, 200, null);
        }
        // ===== L26-10 / 11 : télécommande du mode présentateur =====
        case 'present_remote_start': {
          state.remotes = state.remotes || [];
          state.remotes.forEach((r) => r.demo_id === a.p_demo && (r.ended = true));
          const r = {
            id: crypto.randomUUID(),
            demo_id: a.p_demo,
            code: state.remoteCode || String(crypto.randomInt(0, 1e8)).padStart(8, '0'),
            codeExpiresAt: new Date(Date.now() + 300000).toISOString(),
            channel: crypto.randomBytes(16).toString('hex'),
            token: null,
            failures: 0,
            ended: false,
          };
          state.remotes.push(r);
          return json(route, 200, {
            id: r.id,
            code: r.code,
            codeExpiresAt: r.codeExpiresAt,
            channel: r.channel,
          });
        }
        case 'present_remote_new_code': {
          const r = (state.remotes || []).find((x) => x.id === a.p_id);
          r.code = String(crypto.randomInt(0, 1e8)).padStart(8, '0');
          r.failures = 0;
          r.codeExpiresAt = new Date(Date.now() + 300000).toISOString();
          return json(route, 200, { code: r.code, codeExpiresAt: r.codeExpiresAt });
        }
        case 'present_remote_status': {
          const r = (state.remotes || []).find((x) => x.id === a.p_id);
          return json(
            route,
            200,
            r ? { paired: !!r.token, channel: r.channel, active: !r.ended, failures: r.failures } : null,
          );
        }
        case 'present_remote_end': {
          const r = (state.remotes || []).find((x) => x.id === a.p_id);
          if (r) r.ended = true;
          return json(route, 200, null);
        }
        case 'present_remote_pair':
        case 'present_remote_state': {
          const list = state.remotes || [];
          const r =
            fn === 'present_remote_state'
              ? list.find((x) => x.token && x.token === a.p_token)
              : list.find((x) => !x.ended && x.code && x.code === a.p_code && (!a.p_id || x.id === a.p_id));
          if (!r || r.ended) {
            const bad = a.p_id && list.find((x) => x.id === a.p_id);
            if (bad) bad.failures += 1;
            return json(route, 200, { status: fn === 'present_remote_state' ? 'ended' : 'invalid' });
          }
          if (fn === 'present_remote_pair') {
            r.code = null;
            r.token = crypto.randomBytes(32).toString('hex');
            r.channel = crypto.randomBytes(16).toString('hex');
          }
          const d = t.demos.find((x) => x.id === r.demo_id);
          const steps = t.steps
            .filter((s) => s.demo_id === r.demo_id)
            .sort((x, y) => x.position - y.position)
            .map((s) => ({ title: s.title, notes: s.presenter_notes || '' }));
          return json(route, 200, {
            status: 'ok',
            id: r.id,
            token: r.token,
            channel: r.channel,
            title: d.title,
            notes: d.presenter_notes || '',
            steps,
          });
        }
        // ===== L26-06 à 08 : visiteurs récurrents =====
        case 'workspace_returning': {
          const w = t.workspaces.find((x) => x.id === a.p_workspace) || t.workspaces[0];
          if (w.visit_measure === false)
            return json(route, 200, { enabled: false, gapMinutes: w.visit_gap_minutes ?? 30 });
          // Même population que workspace_analytics (visiteurs = 65 % des vues), part de récurrents
          // réglable (state.returningShare, 34 % par défaut) : chiffres cohérents avec la vue d'ensemble
          const pubs = t.demos.filter(
            (d) => d.status === 'published' && !d.deleted_at && (!a.p_demo || d.id === a.p_demo),
          );
          const total = Math.round(267 * pubs.length * 0.65);
          const share = state.returningShare ?? 0.34;
          const visitors = Math.round(total * share);
          return json(route, 200, {
            enabled: true,
            gapMinutes: w.visit_gap_minutes ?? 30,
            total,
            visitors,
            avgVisits: visitors ? 2.4 : null,
            topDemos: pubs.slice(0, 2).map((d, i) => {
              const v = Math.round(total / Math.max(pubs.length, 1));
              return {
                demoId: d.id,
                title: d.title,
                visitors: v,
                returning: Math.round(v * (share + 0.07 - i * 0.04)),
              };
            }),
          });
        }
        case 'session_visits': {
          const w = t.workspaces.find((x) => x.id === a.p_workspace) || t.workspaces[0];
          if (w.visit_measure === false) return json(route, 200, {});
          // Sessions fictives : une sur deux est une visite répétée (n° 2 à 4)
          return json(
            route,
            200,
            Object.fromEntries((a.p_sessions || []).map((s, i) => [s, i % 2 ? 2 + (i % 3) : 1])),
          );
        }
        case 'live_visits':
          return json(route, 200, state.liveVisits || {});
        // §5 : temps réel de l'espace. `state.liveSpace` (forme de live_space) ; à défaut, dérivé de
        // `state.live` (forme de live_demo), sur la démo demandée ou la première de l'espace
        case 'live_space': {
          if (state.liveSpace) {
            const sp = state.liveSpace;
            if (!a.p_demo) return json(route, 200, sp);
            const visitors = sp.visitors.filter((v) => v.demoId === a.p_demo);
            return json(route, 200, {
              ...sp,
              kpis: { ...sp.kpis, live: visitors.length },
              visitors,
              feed: sp.feed.filter((f) => f.demoId === a.p_demo),
            });
          }
          const one = state.live || {
            kpis: { live: 0, views30: 0, ctaToday: 0, leadsToday: 0 },
            stepsTotal: 0,
            more: 0,
            visitors: [],
          };
          const demoId = a.p_demo || (t.demos.find((d) => !d.deleted_at) || {}).id;
          return json(route, 200, {
            kpis: {
              live: one.kpis.live,
              views30: one.kpis.views30,
              endsToday: one.kpis.ctaToday,
              leadsToday: one.kpis.leadsToday,
            },
            more: one.more,
            demos: one.kpis.live ? [{ demoId, live: one.kpis.live }] : [],
            visitors: one.visitors.map((v) => ({
              key: v.key,
              demoId,
              lastAt: v.lastAt,
              since: v.since,
              stepIndex: v.stepIndex,
              stepsTotal: one.stepsTotal,
              device: v.device,
              country: v.country,
              learner: v.learner,
              identity: v.identity,
            })),
            // Comme la base : l'entrée de chaque visiteur présent figure dans le fil de la dernière heure
            feed: one.visitors.map((v) => ({ kind: 'start', demoId, at: v.since })),
          });
        }
        // ===== L19 : analytics avancées =====
        case 'live_demo':
          return json(
            route,
            200,
            state.live || {
              kpis: { live: 0, views30: 0, ctaToday: 0, leadsToday: 0 },
              stepsTotal: 0,
              more: 0,
              visitors: [],
            },
          );
        // Lot 3 (L19 §1) : appels gardés ; `surveysFn` / `choicesFn` répondent selon les filtres reçus
        // SG-01 : démos qui ont des sondages, tests ou menus de choix (mêmes données que les cartes de l'onglet)
        case 'survey_overview': {
          const rows = t.demos
            .filter((d) => d.workspace_id === a.p_workspace && !d.deleted_at)
            .map((d) => {
              const args = { ...a, p_demo: d.id };
              const qs = (state.surveysFn ? state.surveysFn(args) : state.surveys || {})[d.id] || [];
              const cs = (state.choicesFn ? state.choicesFn(args) : state.choices || {})[d.id] || [];
              const ab = (t.ab_tests || []).filter((x) => x.demo_id === d.id).length;
              const votes = cs.flatMap((c) => c.choices).reduce((n, c) => n + c.visitors, 0);
              return {
                demo_id: d.id,
                items: qs.length + cs.length + ab,
                responses: qs.reduce((n, q) => n + q.responses, 0) + votes,
              };
            })
            .filter((r) => r.items > 0);
          return json(route, 200, rows);
        }
        case 'survey_results':
          (state.surveyCalls ||= []).push(a);
          return json(
            route,
            200,
            (state.surveysFn ? state.surveysFn(a) : state.surveys || {})[a.p_demo] || [],
          );
        case 'choice_results':
          (state.choiceCalls ||= []).push(a);
          return json(
            route,
            200,
            (state.choicesFn ? state.choicesFn(a) : state.choices || {})[a.p_demo] || [],
          );
        case 'survey_texts':
          return json(route, 200, state.surveyTexts || []);
        case 'segment_count': {
          // Effectif calculé (retour Lead UX) : population fictive de 1 000 visiteurs aux attributs
          // fixés, chaque condition est réellement évaluée. Les leads sont ceux de la table leads.
          state.segmentCalls = (state.segmentCalls || 0) + 1;
          const seg = a.p_segment || {};
          const def = seg.id ? (t.segments || []).find((x) => x.id === seg.id) : seg;
          const nLeads = (t.leads || []).length;
          // L19 : filtres « Démo » et « Source » du haut de la page (la population fictive n'a pas de démo)
          const all = Array.from({ length: 1000 }, (_, i) => ({
            source: ['direct', 'embed', 'link'][i % 3],
            device: i % 10 < 6 ? 'desktop' : i % 10 < 9 ? 'mobile' : 'tablet',
            browser: ['chrome', 'edge', 'firefox', 'safari'][i % 4],
            os: ['windows', 'macos', 'android', 'ios'][i % 4],
            lang: i % 7 === 0 ? 'en' : 'fr',
            country: i % 9 === 0 ? 'BE' : 'FR',
            steps: i % 6,
            completed: i % 3 === 0,
            cta: i % 8 === 0,
            lead: i < nLeads,
            referrer: i % 2 ? 'intranet.acme.example' : '',
            demo: null,
          }));
          const pop = a.p_source ? all.filter((v) => v.source === a.p_source) : all;
          const test = (v, c) => {
            const x = v[c.field];
            if (c.op === 'is') return x === c.value;
            if (c.op === 'is_not' || c.op === 'not') return x !== c.value;
            if (c.op === 'gte' || c.op === 'at_least') return Number(x) >= Number(c.value);
            if (c.op === 'lte' || c.op === 'at_most') return Number(x) <= Number(c.value);
            if (c.op === 'contains') return String(x ?? '').includes(String(c.value));
            if (c.op === 'not_contains') return !String(x ?? '').includes(String(c.value));
            return true;
          };
          const conds = def?.conditions || [];
          const visitors = pop.filter((v) =>
            !conds.length
              ? true
              : def?.match === 'any'
                ? conds.some((c) => test(v, c))
                : conds.every((c) => test(v, c)),
          ).length;
          return json(route, 200, { visitors, total: pop.length });
        }
        case 'ab_results': {
          const r = state.abResults || { A: { visitors: 0, reached: 0 }, B: { visitors: 0, reached: 0 } };
          const x = (t.ab_tests || []).find((y) => y.id === a.p_test);
          return json(route, 200, { goal: a.p_goal || x.goal, ...(r[a.p_goal || x.goal] || r) });
        }
        // ===== L17 : glossaire =====
        case 'glossary_usage':
          return json(
            route,
            200,
            (t.glossary_terms || [])
              .filter((g) => g.workspace_id === a.p_ws)
              .map((g) => ({ id: g.id, modules: (state.glossaryUsage || {})[g.term] ?? 0 })),
          );
        case 'glossary_set_underline': {
          const w = t.workspaces.find((x) => x.id === a.p_ws);
          w.settings = { ...(w.settings || {}), glossary: { underline: !!a.p_on } };
          return json(route, 200, null);
        }
        case 'glossary_import': {
          (state.glossaryImports ||= []).push(a);
          const list = (t.glossary_terms ||= []);
          const key = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
          let added = 0;
          let updated = 0;
          for (const r of a.p_rows) {
            const cur = list.find((g) => g.workspace_id === a.p_ws && key(g.term) === key(r.term));
            if (cur) {
              Object.assign(cur, r, { updated_at: new Date().toISOString() });
              updated++;
            } else {
              list.push({
                id: crypto.randomUUID(),
                workspace_id: a.p_ws,
                created_by: state.user.id,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                ...r,
              });
              added++;
            }
          }
          return json(route, 200, { added, updated, skipped: 0, errors: [] });
        }
        // ===== L16 : diffusions =====
        // L27 (a) : ticket d'export, comme export_begin : {ok, id} ou {ok: false, code} ; refus de la règle écrit au
        // journal. state.exportRefuse force un code (ex. 'RATE_LIMIT', sans ligne) ; state.exportLog garde les lignes
        case 'export_begin':
          return json(route, 200, exportBegin(state, a.p_demo, a.p_format));
        // ===== L27 (c) : journal des téléchargements (comme export_log_page, export_log_actors, export_log_csv) =====
        case 'export_log_page':
        case 'export_log_actors':
        case 'export_log_csv': {
          const role = (t.members.find((m) => m.workspace_id === a.p_ws && m.user_id === currentUserId) || {})
            .role;
          if (role !== 'owner' && role !== 'admin')
            return json(route, 403, { code: '42501', message: 'FORBIDDEN' });
          const log = (state.exportLog ||= []);
          if (fn === 'export_log_csv') {
            const id = `00000000-0000-4000-8000-${String(log.length + 1).padStart(12, '0')}`;
            log.push({
              id,
              workspace_id: a.p_ws,
              demo_id: null,
              demo_title: null,
              format: 'csv',
              origin: 'client',
              actor_id: currentUserId,
              result: 'ok',
              reason: null,
              created_at: new Date().toISOString(),
            });
            return json(route, 200, id);
          }
          const prof = (id) => (t.profiles || []).find((x) => x.id === id);
          const email = (id) => (id === state.user?.id ? state.user.email : (prof(id)?.email ?? ''));
          const key = (id) => (t.api_keys || []).find((k) => k.id === id);
          const rows = log
            .filter((l) => (l.workspace_id ?? t.workspaces[0].id) === a.p_ws)
            .map((l) => {
              const d = l.demo_id && t.demos.find((x) => x.id === l.demo_id);
              return {
                size_bytes: null,
                version_number: null,
                api_key_id: null,
                ...l,
                actor_name: prof(l.actor_id)?.full_name ?? '',
                actor_email: l.actor_id ? email(l.actor_id) : '',
                key_name: l.api_key_id ? (key(l.api_key_id)?.name ?? null) : null,
                actor_member: t.members.some((m) => m.workspace_id === a.p_ws && m.user_id === l.actor_id),
                demo_live: !!d && !d.deleted_at,
              };
            });
          if (fn === 'export_log_actors') {
            const seen = new Map();
            for (const r of rows) {
              if (r.api_key_id)
                seen.set(`k:${r.api_key_id}`, { id: `k:${r.api_key_id}`, name: r.key_name ?? '', key: true });
              else if (r.actor_id)
                seen.set(`u:${r.actor_id}`, {
                  id: `u:${r.actor_id}`,
                  name: r.actor_name || r.actor_email,
                  key: false,
                });
            }
            return json(
              route,
              200,
              [...seen.values()].sort((x, y) => x.name.localeCompare(y.name)),
            );
          }
          if (state.exportLogFail) return json(route, 500, { code: 'XX000', message: 'boom' });
          const since = Date.now() - a.p_days * 86400000;
          const q = (a.p_search || '').trim().toLowerCase();
          const has = (v) => (v || '').toLowerCase().includes(q);
          const hit = rows
            .filter((r) => new Date(r.created_at).getTime() > since)
            .filter((r) => !a.p_format || r.format === a.p_format)
            .filter((r) => !a.p_result || r.result === a.p_result)
            .filter(
              (r) =>
                !a.p_actor ||
                a.p_actor === `u:${r.actor_id}` ||
                (r.api_key_id && a.p_actor === `k:${r.api_key_id}`),
            )
            .filter(
              (r) => !q || has(r.demo_title) || has(r.actor_name) || has(r.actor_email) || has(r.key_name),
            )
            .sort((x, y) => y.created_at.localeCompare(x.created_at));
          const off = a.p_offset || 0;
          return json(route, 200, {
            total: hit.length,
            refused: hit.filter((r) => r.result === 'refused').length,
            rows: hit.slice(off, off + (a.p_limit || 50)),
          });
        }
        case 'export_failed': {
          const row = (state.exportLog || []).find((x) => x.id === a.p_id && x.result === 'ok');
          if (row) Object.assign(row, { result: 'failed', reason: 'failed' });
          return json(route, 200, !!row);
        }
        case 'record_diffusion': {
          (state.diffusionCalls ||= []).push(a);
          const demo = t.demos.find((x) => x.id === a.p_demo);
          const list = (t.diffusions ||= []);
          const now = new Date().toISOString();
          let row = list.find((x) => x.demo_id === a.p_demo && x.kind === a.p_kind && x.label === a.p_label);
          if (row) Object.assign(row, { settings: a.p_settings || {}, last_at: now, uses: row.uses + 1 });
          else {
            row = {
              id: crypto.randomUUID(),
              workspace_id: demo.workspace_id,
              demo_id: a.p_demo,
              kind: a.p_kind,
              label: a.p_label,
              settings: a.p_settings || {},
              created_by: state.user.id,
              first_at: now,
              last_at: now,
              uses: 1,
            };
            list.push(row);
          }
          row.version_id = demo.current_version_id;
          return json(route, 200, row.id);
        }
        case 'demo_embed_views':
          return json(route, 200, state.embedViews || []);
        // ===== L23 : webhooks =====
        // §6.2 : clés d'accès. La clé factice n'a pas le format d'une vraie clé (aucun secret dans le dépôt).
        case 'create_api_key': {
          const key = 'tc_EXEMPLE-cle-factice-' + String((t.api_keys || []).length + 1).padStart(4, '0');
          const k = {
            id: crypto.randomUUID(),
            workspace_id: a.p_workspace,
            created_by: state.user.id,
            name: a.p_name,
            scopes: ['demos', 'stats', 'leads'].filter((x) => (a.p_scopes || []).includes(x)),
            last4: key.slice(-4),
            created_at: new Date().toISOString(),
            expires_at: a.p_expires_days
              ? new Date(Date.now() + a.p_expires_days * 86400_000).toISOString()
              : null,
            revoked_at: null,
            last_used_at: null,
          };
          (t.api_keys ||= []).push(k);
          return json(route, 200, { id: k.id, key });
        }
        case 'rename_api_key': {
          const k = (t.api_keys || []).find((x) => x.id === a.p_id);
          if (k) k.name = a.p_name;
          return json(route, 200, null);
        }
        case 'revoke_api_key': {
          const k = (t.api_keys || []).find((x) => x.id === a.p_id);
          if (k) k.revoked_at = new Date().toISOString();
          return json(route, 200, null);
        }
        case 'webhook_create': {
          const n = (t.webhooks || []).filter((w) => w.workspace_id === a.p_ws).length;
          if (n >= (state.webhookLimit ?? 3))
            return json(route, 400, { message: 'PLAN_LIMIT', code: 'P0001' });
          const secret = 'tcsec_EXEMPLE-fictif-' + crypto.randomBytes(12).toString('hex');
          const w = {
            id: crypto.randomUUID(),
            workspace_id: a.p_ws,
            url: a.p_url,
            name: a.p_name || '',
            events: a.p_events,
            state: 'active',
            failures: 0,
            secret_hint: secret.slice(-4),
            created_by: state.user.id,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          (t.webhooks ||= []).push(w);
          return json(route, 200, { id: w.id, secret });
        }
        case 'webhook_rotate_secret': {
          const w = t.webhooks.find((x) => x.id === a.p_id);
          const secret = 'tcsec_EXEMPLE-fictif-' + crypto.randomBytes(12).toString('hex');
          w.secret_hint = secret.slice(-4);
          (state.audit ||= []).push({ action: 'webhook.secret_rotated' });
          return json(route, 200, secret);
        }
        case 'webhook_set_state': {
          const w = t.webhooks.find((x) => x.id === a.p_id);
          w.state = a.p_state;
          if (a.p_state === 'active') w.failures = 0;
          return json(route, 200, null);
        }
        case 'webhook_send_test':
        case 'webhook_replay': {
          const src =
            fn === 'webhook_replay' ? t.webhook_deliveries.find((x) => x.id === a.p_delivery) : null;
          const hook = t.webhooks.find((x) => x.id === (src ? src.webhook_id : a.p_id));
          const ev = src ? src.event_id : crypto.randomUUID();
          const d = {
            id: crypto.randomUUID(),
            workspace_id: hook.workspace_id,
            webhook_id: hook.id,
            event_id: ev,
            event_type: src ? src.event_type : 'ping',
            payload: src
              ? src.payload
              : { id: ev, type: 'ping', created_at: new Date().toISOString(), data: {} },
            status: 'pending',
            attempt: 1,
            next_attempt_at: new Date().toISOString(),
            response_status: null,
            response_body: null,
            duration_ms: null,
            error: null,
            replay_of: src ? src.id : null,
            created_at: new Date().toISOString(),
            finished_at: null,
          };
          (t.webhook_deliveries ||= []).push(d);
          return json(route, 200, d.id);
        }
        // ===== E-mails P1 =====
        case 'invite_quota': {
          const sent = t.invitations.filter(
            (i) => i.sent_at && Date.parse(i.sent_at) > Date.now() - 3600_000,
          );
          const first = sent.map((i) => Date.parse(i.sent_at)).sort()[0];
          return json(route, 200, {
            left: Math.max(20 - sent.length, 0),
            next_at: sent.length >= 20 ? new Date(first + 3600_000).toISOString() : null,
          });
        }
        case 'email_budget_today':
          return json(route, 200, { sent: state.emailBudget ?? 0, cap: 150 });
        case 'my_invitations':
          return json(
            route,
            200,
            t.invitations
              .filter((i) => i.email === state.user.email && !i.accepted_at)
              .map((i) => ({
                id: i.id,
                workspace_name: t.workspaces.find((w) => w.id === i.workspace_id)?.name ?? '',
                inviter_name: t.profiles.find((x) => x.id === i.invited_by)?.full_name ?? null,
                expires_at: i.expires_at,
              })),
          );
        case 'set_invitation_role': {
          // Comme la base : admin de l'espace, jamais Propriétaire
          const inv = t.invitations.find((i) => i.id === a.p_invitation);
          const mine = t.members.find(
            (m) => m.workspace_id === inv?.workspace_id && m.user_id === state.user.id,
          );
          if (!inv || !['owner', 'admin'].includes(mine?.role))
            return json(route, 403, { code: '42501', message: 'Accès refusé' });
          if (a.p_role === 'owner' || (inv.role === 'owner' && mine.role !== 'owner'))
            return json(route, 400, { code: 'P0001', message: 'INVITATION_ROLE_FORBIDDEN' });
          inv.role = a.p_role;
          return json(route, 204, null);
        }
        case 'transfer_ownership': {
          // Comme la base : le propriétaire seul, vers un administrateur ; les deux rôles changent ensemble
          const of = (id) => t.members.find((m) => m.workspace_id === a.p_workspace && m.user_id === id);
          const mine = of(state.user.id);
          const theirs = of(a.p_user);
          if (mine?.role !== 'owner') return json(route, 403, { code: '42501', message: 'Accès refusé' });
          if (theirs?.role !== 'admin')
            return json(route, 400, { code: 'P0001', message: 'TRANSFER_TARGET_NOT_ADMIN' });
          theirs.role = 'owner';
          mine.role = 'admin';
          return json(route, 204, null);
        }
        case 'answer_invitation': {
          // Depuis la notification (compte existant) ou la prise en main (invitation en attente)
          const n = (t.notifications || []).find(
            (x) => x.kind === 'invite' && x.data?.invitation === a.p_invitation,
          );
          const inv = t.invitations.find((i) => i.id === a.p_invitation);
          if (!n && !inv) return json(route, 400, { message: 'INVITATION_NOT_FOUND' });
          if (n) {
            n.read_at = n.read_at || new Date().toISOString();
            n.data = { ...n.data, answer: a.p_accept ? 'accepted' : 'declined' };
          }
          if (inv && a.p_accept) inv.accepted_at = new Date().toISOString();
          if (inv && !a.p_accept) t.invitations = t.invitations.filter((i) => i !== inv);
          const wsOf = n?.workspace_id ?? inv?.workspace_id;
          (state.invitationAnswers ||= []).push({ id: a.p_invitation, accept: a.p_accept });
          if (a.p_accept && !t.members.some((m) => m.workspace_id === wsOf && m.user_id === state.user.id))
            t.members.push({
              workspace_id: wsOf,
              user_id: state.user.id,
              role: 'viewer',
              created_at: new Date().toISOString(),
            });
          return json(route, 200, a.p_accept ? wsOf : null);
        }
        case 'resolve_share_link': {
          const l = t.share_links.find((x) => x.token === a.p_token && x.is_active);
          return json(
            route,
            200,
            l
              ? { demoId: l.demo_id, linkId: l.id, variables: l.variables, datasetRow: l.dataset_row ?? null }
              : null,
          );
        }
        // Comme la base : la ligne choisie pour le lien, sinon celle de la valeur, sinon null sans dire pourquoi
        case 'dataset_row': {
          (state.datasetCalls ||= []).push(a);
          const v = t.demo_versions.find(
            (x) => x.id === t.demos.find((d) => d.id === a.p_demo)?.current_version_id,
          );
          const ds = v?.manifest.dataset;
          if (!ds || !v.dataset_rows) return json(route, 200, null);
          const l = t.share_links.find((x) => x.token === a.p_link && x.is_active);
          const c = ds.columns.indexOf(ds.linkColumn);
          const norm = (x) => (x || '').trim().toLowerCase();
          const choisie = v.dataset_rows[l?.dataset_row ?? -1];
          if (choisie) return json(route, 200, choisie);
          // Débit : après 20 valeurs inconnues, plus aucune ligne par valeur
          const essais = (state.datasetMisses ||= {});
          if (ds.rowMode !== 'link' || !norm(a.p_value) || (essais[a.p_demo] || 0) >= 20)
            return json(route, 200, null);
          const ligne = v.dataset_rows.find((r) => norm(r[c]) === norm(a.p_value)) ?? null;
          if (!ligne) essais[a.p_demo] = (essais[a.p_demo] || 0) + 1;
          return json(route, 200, ligne);
        }
        default:
          return json(route, 200, null);
      }
    }

    if (p.startsWith('/rest/v1/')) {
      const table = p.split('/')[3];
      const rows = t[table] || (t[table] = []);
      const filters = [];
      let select = '*';
      let order = null;
      for (const [k, v] of url.searchParams) {
        if (k === 'select') select = v;
        else if (k === 'order') order = v;
        // or=(…) : non interprété (aucun filtre), suffisant pour les écrans testés
        else if (k !== 'limit' && k !== 'offset' && k !== 'columns' && k !== 'or') {
          const i = v.indexOf('.');
          filters.push([k, v.slice(0, i), v.slice(i + 1)]);
        }
      }
      // r093 : tables dont la lecture n'est ouverte que colonne par colonne (grant select (…) des migrations).
      // Comme Postgres, `select=*` ou une colonne fermée refuse toute la requête.
      const open = COLUMN_GRANTS[table];
      if (open && (method === 'GET' || method === 'HEAD')) {
        const cols = select.split(',').map((c) => c.trim().split(/[(:]/)[0]);
        if (cols.some((c) => c === '*' || !open.includes(c)))
          return json(route, 403, {
            code: '42501',
            message: `permission denied for table ${table}`,
            details: null,
            hint: null,
          });
      }
      const filtered = () => rows.filter((r) => filters.every(([k, op, val]) => matches(r, k, op, val)));
      const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
      const embed = (r) => {
        if (table === 'members' && select.includes('workspaces'))
          return { ...r, workspaces: t.workspaces.find((w) => w.id === r.workspace_id) || null };
        if (select.includes('paths(') && r.path_id) {
          const x = (t.paths || []).find((y) => y.id === r.path_id);
          return { ...r, paths: x ? { title: x.title } : null };
        }
        if (select.includes('demos(') && r.demo_id) {
          const d = t.demos.find((x) => x.id === r.demo_id);
          return { ...r, demos: d ? { title: d.title } : null };
        }
        return r;
      };
      const respond = (list) => {
        if (single)
          return list.length === 1
            ? json(route, 200, list[0])
            : json(route, 406, { code: 'PGRST116', message: 'no rows', details: '', hint: null });
        return json(route, 200, list);
      };
      if (method === 'GET' || method === 'HEAD') {
        let list = filtered().map(embed);
        // count=exact (head:true) : nombre total dans Content-Range, comme PostgREST
        if ((req.headers()['prefer'] || '').includes('count=exact'))
          return json(route, 200, method === 'HEAD' ? null : list, {
            'content-range': `0-${Math.max(0, list.length - 1)}/${list.length}`,
            'access-control-expose-headers': 'Content-Range',
          });
        if (order) {
          const [col, dir] = order.split(',')[0].split('.');
          list = list
            .slice()
            .sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === 'desc' ? -1 : 1));
        }
        // range() : limit et offset, comme PostgREST (pages de l'Historique)
        const limit = Number(url.searchParams.get('limit'));
        if (limit > 0) {
          const offset = Number(url.searchParams.get('offset') || 0);
          list = list.slice(offset, offset + limit);
        }
        return respond(list);
      }
      if (method === 'POST') {
        const items = (Array.isArray(body) ? body : [body]).map((r) => ({
          id: r.id ?? crypto.randomUUID(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...defaults(table),
          ...r,
        }));
        // Comme les contraintes de la base : une forme inconnue de demos.sandbox ou de steps.html_meta est refusée
        const refus = items.map((it) => refusDeForme(table, it)).find(Boolean);
        if (refus) return json(route, 400, refus);
        // PLAN-01 §1 : une place = un membre ou une invitation en attente ; envoi refusé en entier si l'espace
        // est complet (trigger invitations_seat_check)
        if (table === 'invitations') {
          const ws = items[0]?.workspace_id;
          const w = t.workspaces.find((x) => x.id === ws);
          const limit = t.plans.find((x) => x.code === w?.plan_code)?.limits?.members;
          const now = Date.now();
          const used =
            t.members.filter((m) => m.workspace_id === ws).length +
            t.invitations.filter(
              (i) =>
                i.workspace_id === ws &&
                !i.accepted_at &&
                (!i.expires_at || new Date(i.expires_at).getTime() > now),
            ).length;
          if (limit != null && used + items.length > limit)
            return json(route, 400, { code: 'P0001', message: 'PLAN_LIMIT:members' });
        }
        // L25-13 : code de page tiré par la base (jamais celui du client)
        if (table === 'share_links')
          for (const it of items) {
            const abc = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
            it.page_code = it.page_enabled
              ? Array.from(crypto.randomBytes(12), (x) => abc[x % 62]).join('')
              : null;
          }
        // step_comments : contexte et auteur posés comme le trigger SQL
        if (table === 'step_comments')
          for (const it of items) {
            const st = t.steps.find((x) => x.id === it.step_id);
            Object.assign(it, {
              author_id: state.user.id,
              demo_id: st?.demo_id,
              workspace_id: st?.workspace_id,
              resolved_at: null,
              resolved_by: null,
            });
          }
        // L19 : nom de segment unique par workspace (casse ignorée)
        if (
          table === 'segments' &&
          items.some((it) =>
            rows.some(
              (r) =>
                r.workspace_id === it.workspace_id &&
                r.name.trim().toLowerCase() === it.name.trim().toLowerCase(),
            ),
          )
        )
          return json(route, 409, { code: '23505', message: 'duplicate key value', details: '', hint: null });
        // L17 : terme unique par workspace (casse et accents ignorés), comme l'index de la base
        if (table === 'glossary_terms') {
          const key = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
          if (
            items.some((it) =>
              rows.some((r) => r.workspace_id === it.workspace_id && key(r.term) === key(it.term)),
            )
          )
            return json(route, 409, {
              code: '23505',
              message: 'duplicate key value',
              details: '',
              hint: null,
            });
        }
        // L26 : upsert sur la clé (personne, espace / module)
        if (table === 'onboarding_prefs' || table === 'learn_progress')
          for (const it of items) {
            it.user_id = it.user_id ?? state.user.id;
            const k = table === 'onboarding_prefs' ? 'workspace_id' : 'module';
            const i = rows.findIndex((r) => r.user_id === it.user_id && r[k] === it[k]);
            if (i >= 0) rows.splice(i, 1);
          }
        rows.push(...items);
        if (table !== 'demos') dateDemo(t, table, items);
        // D20 : comme le trigger demos_first_domain, une démo créée dans un espace qui n'a jamais publié naît en
        // accès par domaine (domaine de l'adresse de l'auteur, hors messagerie grand public, si les règles de
        // partage l'autorisent)
        // PB-03 (20261225130000) : lien interdit par les règles, la démo naît en accès permis, même après une
        // première publication (par domaine, sinon sur invitation)
        if (table === 'demos')
          for (const it of items) {
            const ws = it.workspace_id;
            const published =
              t.demo_versions.some((v) => v.workspace_id === ws) ||
              t.demos.some(
                (d) =>
                  d.workspace_id === ws && d !== it && (d.current_version_id || d.status === 'published'),
              );
            const mail =
              String(state.user.email || '')
                .split('@')[1]
                ?.toLowerCase() || '';
            const dom = PUBLIC_MAILBOXES.includes(mail) ? '' : mail;
            const modes = t.share_rules.find((x) => x.workspace_id === ws)?.modes ?? [
              'link',
              'password',
              'invite',
              'domain',
            ];
            const reserved = !modes.includes('link');
            const mode =
              dom && modes.includes('domain') && (!published || reserved)
                ? 'domain'
                : reserved
                  ? ['invite', 'domain'].find((m) => modes.includes(m))
                  : null;
            if (!mode) continue;
            if (!t.demo_access) t.demo_access = [];
            if (!t.demo_access.some((a) => a.demo_id === it.id))
              t.demo_access.push({
                demo_id: it.id,
                workspace_id: ws,
                mode,
                domains: mode === 'domain' && dom ? [dom] : [],
                ask_email: false,
              });
          }
        return respond(items);
      }
      if (method === 'PATCH') {
        const list = filtered();
        const refus = list.length && refusDeForme(table, body);
        if (refus) return json(route, 400, refus);
        for (const r of list) Object.assign(r, body);
        dateDemo(t, table, list, body);
        return respond(list);
      }
      if (method === 'DELETE') {
        const list = filtered();
        t[table] = rows.filter((r) => !list.includes(r));
        // Comme la base (on delete set null) : les étapes reliées à la ligne en sont détachées
        const lien = { chapters: 'chapter_id', forms: 'gate_form_id' }[table];
        if (lien) for (const x of t.steps) if (list.some((r) => r.id === x[lien])) x[lien] = null;
        dateDemo(t, table, list);
        return respond(list);
      }
    }

    // EXT-02 §4.1 bis : envoi avec reprise (protocole TUS). state.tus garde le fil des appels ;
    // state.tusDown coupe la connexion (reprise) ; state.tusGate retient la réponse (envoi en cours).
    if (p.startsWith('/storage/v1/upload/resumable')) {
      const tus = (state.tus = state.tus || { offset: 0, length: 0, calls: [], meta: {} });
      const h = req.headers();
      tus.calls.push(method);
      if (method === 'OPTIONS')
        return route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-headers': '*',
            'access-control-allow-methods': 'POST, PATCH, HEAD, DELETE, OPTIONS',
          },
        });
      if (state.tusDown) return route.abort('internetdisconnected');
      const head = {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Location, Upload-Offset, Upload-Length, Tus-Resumable',
        'tus-resumable': '1.0.0',
      };
      const size = (req.postDataBuffer() || Buffer.alloc(0)).length;
      if (method === 'POST') {
        tus.length = Number(h['upload-length'] || 0);
        tus.meta = Object.fromEntries(
          String(h['upload-metadata'] || '')
            .split(',')
            .filter(Boolean)
            .map((kv) => {
              const [k, v] = kv.trim().split(' ');
              return [k, v ? Buffer.from(v, 'base64').toString() : ''];
            }),
        );
        tus.auth = !!h.authorization;
        if (state.tusGate) await state.tusGate;
        if (state.tusDown) return route.abort('internetdisconnected');
        // Corps binaire non transmis par Playwright : le fichier entier est compté comme reçu
        tus.offset = size || tus.length;
        state.storage[`${tus.meta.bucketName}/${tus.meta.objectName}`] = {
          type: tus.meta.contentType,
          data: Buffer.alloc(0),
        };
        return route.fulfill({
          status: 201,
          headers: {
            ...head,
            location: `${HOST}/storage/v1/upload/resumable/up1`,
            'upload-offset': String(tus.offset),
          },
        });
      }
      if (method === 'PATCH') {
        tus.offset = Math.min(tus.length, tus.offset + (size || tus.length));
        return route.fulfill({ status: 204, headers: { ...head, 'upload-offset': String(tus.offset) } });
      }
      if (method === 'HEAD')
        return route.fulfill({
          status: 200,
          headers: {
            ...head,
            'upload-offset': String(tus.offset),
            'upload-length': String(tus.length),
            'cache-control': 'no-store',
          },
        });
      if (method === 'DELETE') {
        tus.deleted = true;
        return route.fulfill({ status: 204, headers: head });
      }
    }

    if (p.startsWith('/storage/v1/object/list/')) {
      const bucket = p.split('/')[5];
      const prefix = (body.prefix || '').replace(/\/$/, '');
      const under = Object.keys(state.storage)
        .filter((k) => k.startsWith(`${bucket}/${prefix}/`))
        .map((k) => k.slice(bucket.length + prefix.length + 2));
      const names = under.filter((n) => !n.includes('/'));
      // Sous-dossiers, comme le vrai stockage : un nom sans identifiant
      const dirs = [...new Set(under.filter((n) => n.includes('/')).map((n) => n.split('/')[0]))];
      const wanted = (n) => !body.search || n.includes(body.search);
      return json(route, 200, [
        ...dirs.filter(wanted).map((name) => ({ name, id: null, metadata: null })),
        ...names.filter(wanted).map((name) => ({ name, id: name, metadata: {} })),
      ]);
    }
    if (p.startsWith('/storage/v1/object/public/')) {
      const key = decodeURIComponent(p.slice('/storage/v1/object/public/'.length));
      // L11 : bucket « published » privé, aucune lecture publique
      if (key.startsWith('published/'))
        return json(route, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      const f = state.storage[key];
      // L18 : fichiers de la médiathèque déposés par la fonction media (image fixture)
      if (!f && key.startsWith('media/') && (t.media_files || []).some((m) => key === `media/${m.path}`))
        return route.fulfill({
          status: 200,
          contentType: 'image/png',
          body: png,
          headers: { 'access-control-allow-origin': '*' },
        });
      if (!f) return json(route, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      // Corps multipart non transmis par Playwright : image fixture à la place (logo de la marque…)
      const empty = !f.data?.length && /^image\//.test(f.type || '');
      return route.fulfill({
        status: 200,
        contentType: empty ? 'image/png' : f.type,
        body: empty ? png : f.data,
        headers: { 'access-control-allow-origin': '*' },
      });
    }
    if (p.startsWith('/storage/v1/object/') && method === 'DELETE') {
      for (const k of body.prefixes || []) delete state.storage[`${p.split('/')[4]}/${k}`];
      return json(route, 200, []);
    }
    if (p.startsWith('/storage/v1/object/sign/') && method === 'POST' && !body?.paths) {
      // Signature d'un seul fichier : /object/sign/<bucket>/<chemin>
      const rest = p.slice('/storage/v1/object/sign/'.length);
      return json(route, 200, { signedURL: `/object/sign/${rest}?token=t` });
    }
    if (p.startsWith('/storage/v1/object/sign/') && method === 'POST') {
      const paths = body.paths || [];
      const bucket = p.slice('/storage/v1/object/sign/'.length).split('/')[0] || 'captures';
      return json(
        route,
        200,
        paths.map((x) => ({ path: x, signedURL: `/object/sign/${bucket}/${x}?token=t`, error: null })),
      );
    }
    if (p.startsWith('/storage/v1/object/copy')) {
      (state.copies ||= []).push({ from: body.sourceKey, to: body.destinationKey });
      return json(route, 200, { Key: body.destinationKey });
    }
    if (p.startsWith('/storage/v1/object/') && (method === 'POST' || method === 'PUT')) {
      const key = decodeURIComponent(p.slice('/storage/v1/object/'.length));
      state.storage[key] = parseUpload(
        req.postDataBuffer() || Buffer.alloc(0),
        req.headers()['content-type'] || '',
      );
      return json(route, 200, { Key: key, Id: 'x' });
    }
    // L16 : fichier déposé dans le faux Storage (ex. manifeste publié vN.json), sinon image fixture
    const stored = /^\/storage\/v1\/object\/(?:sign\/|public\/)?(.+)$/.exec(p);
    // Corps binaire non transmis par Playwright (fichier image) : fixture servie à la place
    if (stored && state.storage[decodeURIComponent(stored[1])]?.data?.length) {
      const f = state.storage[decodeURIComponent(stored[1])];
      return route.fulfill({
        status: 200,
        contentType: f.type,
        body: f.data,
        headers: { 'access-control-allow-origin': '*' },
      });
    }
    // Sandbox v2 : enregistrements vivants (bucket html_live) tenus dans state.livePages (chemin → objet)
    if (/^\/storage\/v1\/object\/(sign\/)?html_live\//.test(p)) {
      const key = decodeURIComponent(p.replace(/^\/storage\/v1\/object\/(sign\/)?html_live\//, ''));
      const rec = (state.livePages || {})[key];
      return route.fulfill({
        status: rec ? 200 : 404,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: rec ? JSON.stringify(rec) : '{}',
      });
    }
    // A8 : pages HTML (bucket html, URL signées ; L30-05 : téléchargement direct) : contenu tenu
    // dans state.htmlPages (chemin → HTML)
    if (/^\/storage\/v1\/object\/(sign\/)?html\//.test(p)) {
      const key = decodeURIComponent(p.replace(/^\/storage\/v1\/object\/(sign\/)?html\//, ''));
      const html = (state.htmlPages || {})[key];
      return route.fulfill({
        status: html ? 200 : 404,
        contentType: 'text/html',
        headers: { 'access-control-allow-origin': '*' },
        body: html || 'introuvable',
      });
    }
    // F7 : vidéos (bucket videos, URL signées) : WebM fictif, requêtes partielles comme le stockage
    if (
      /^\/storage\/v1\/object\/sign\/videos\//.test(p) ||
      /^\/storage\/v1\/object\/sign\/published\/.+\.webm$/.test(p)
    ) {
      const webm = require('fs').readFileSync(require('path').join(__dirname, 'fixture-video.webm'));
      const m = /bytes=(\d+)-(\d*)/.exec(req.headers()['range'] || '');
      const cors = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
      if (!m) return route.fulfill({ status: 200, contentType: 'video/webm', headers: cors, body: webm });
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : webm.length - 1;
      return route.fulfill({
        status: 206,
        contentType: 'video/webm',
        headers: { ...cors, 'content-range': `bytes ${a}-${b}/${webm.length}` },
        body: webm.subarray(a, b + 1),
      });
    }
    if (p.startsWith('/storage/v1/object/'))
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: png,
        headers: { 'access-control-allow-origin': '*' },
      });
    return json(route, 404, { message: 'not mocked ' + p });
  });
  return state;
}

/** Le contenu date la démo (private.content_dates_demo) ; publier, non. */
function dateDemo(t, table, rows, patch = {}) {
  const contenu = ['steps', 'hotspots', 'chapters', 'forms', 'quiz_questions'].includes(table);
  if (!contenu && table !== 'demos') return;
  if (contenu && Object.keys(patch).length && Object.keys(patch).every((k) => k === 'presenter_notes'))
    return;
  const ids = new Set(rows.map((r) => (contenu ? r.demo_id : r.id)));
  for (const d of t.demos) if (ids.has(d.id)) d.updated_at = new Date().toISOString();
}
/** VE-02 : contenu comparable d'une copie (private.draft_core). */
function draftCore({ demo, rows }) {
  const { title, settings, sandbox, device, viewport, cover_path, theme_id } = demo;
  return JSON.stringify([title, settings, sandbox, device, viewport, cover_path, theme_id, rows], (k, v) =>
    ['updated_at', 'created_at', 'ignored'].includes(k) ? undefined : v,
  );
}
/** VE-02 : copie du brouillon d'une démo (private.draft_of). */
function draftOf(t, demoId) {
  const rows = {};
  for (const k of ['chapters', 'forms', 'steps', 'hotspots', 'quiz_questions'])
    rows[k] = (t[k] || []).filter((r) => r.demo_id === demoId);
  return structuredClone({ demo: t.demos.find((x) => x.id === demoId), rows });
}

/**
 * Dette 1 : étape du manifeste enregistré après mise en ligne (règle de manifest_bake_crops) : si la copie
 * découpée « …-r.webp » a été publiée, l'image pointe vers elle à la taille du cadre, sans recadrage.
 */
function bakeCrop(state, demoId, s) {
  const c = s.options?.crop;
  const url = s.image?.url;
  if (!c || !url || !/\.webp$/.test(url) || [c.x, c.y, c.w, c.h].some((n) => typeof n !== 'number')) return s;
  const cut = url.replace(/\.webp$/, '-r.webp');
  if (!state.storage[`published/${demoId}/${cut}`]) return s;
  const x = Math.min(1, Math.max(0, c.x));
  const y = Math.min(1, Math.max(0, c.y));
  const { crop: _c, fullPage: _f, ...options } = s.options;
  return {
    ...s,
    image: {
      ...s.image,
      url: cut,
      width: Math.max(1, Math.round(s.image.width * Math.min(1 - x, c.w))),
      height: Math.max(1, Math.round(s.image.height * Math.min(1 - y, c.h))),
    },
    options,
  };
}

/** storage-js envoie les Blob en multipart/form-data : on extrait la partie fichier. */
function parseUpload(buf, contentType) {
  const m = /boundary=(.+)$/.exec(contentType);
  if (!m) return { data: buf, type: contentType || 'application/octet-stream' };
  const boundary = Buffer.from(`--${m[1]}`);
  let start = 0;
  while ((start = buf.indexOf(boundary, start)) !== -1) {
    const headerEnd = buf.indexOf('\r\n\r\n', start);
    if (headerEnd === -1) break;
    const headers = buf.slice(start, headerEnd).toString();
    const next = buf.indexOf(boundary, headerEnd);
    const ct = /content-type:\s*([^\r\n]+)/i.exec(headers);
    if ((ct && /filename=|name=""/i.test(headers)) || (ct && !/cacheControl/.test(headers))) {
      return { data: buf.slice(headerEnd + 4, next - 2), type: ct[1].trim() };
    }
    start = next;
  }
  return { data: buf, type: contentType };
}

let agentLogSeq = 1000;
function defaults(table) {
  // Journal de l'assistant : identifiant entier (bigint) et heure de l'action, comme la base
  if (table === 'demo_agent_log')
    return {
      id: ++agentLogSeq,
      at: new Date().toISOString(),
      restore_ref: null,
      restored_at: null,
      restored_by: null,
    };
  if (table === 'invitations') return { token: crypto.randomUUID(), sent_at: null, accepted_at: null };
  if (table === 'themes')
    return { is_default: false, builtin_key: null, created_by: currentUserId, tokens: {} };
  if (table === 'demos')
    return {
      status: 'draft',
      settings: {},
      folder_id: null,
      deleted_at: null,
      current_version_id: null,
      device: 'desktop',
      viewport: null,
      kind: 'guided',
      sandbox: null,
    };
  if (table === 'hotspots')
    return { body: '', placement: 'auto', action: { type: 'next' }, cta: null, pulse: true };
  if (table === 'steps')
    return {
      blurs: [],
      zoom: null,
      cta: null,
      chapter_id: null,
      gate_form_id: null,
      body: '',
      title: '',
      element_meta: {},
      options: {},
      before_image_path: null,
      before_image_width: null,
      before_image_height: null,
      before_blurs: [],
      video_path: null,
      video_duration_ms: null,
      video: {},
      html_path: null,
      html_ops: [],
      html_meta: {},
    };
  if (table === 'alerts')
    return {
      threshold: null,
      demo_id: null,
      path_id: null,
      segment_id: null,
      channels: ['app'],
      frequency: 'immediate',
      active: true,
      pending: 0,
      last_state: false,
      digest_at: null,
      last_fired_at: null,
      created_by: 'u-alice',
    };
  if (table === 'segments') return { match: 'all', created_by: 'u-alice' };
  if (table === 'demo_pages')
    return {
      workspace_id: 'ws-1',
      enabled: false,
      title: '',
      description: '',
      cta_label: null,
      cta_url: null,
      style: 'demo',
      related: false,
      indexable: false,
    };
  if (table === 'forms')
    return {
      title: 'Accédez à la démo',
      description: '',
      submit_label: 'Continuer',
      fields: [{ key: 'email', label: 'Email professionnel', type: 'email', required: true }],
      consent_text: '',
      skippable: false,
    };
  if (table === 'share_links')
    return {
      token: crypto.randomBytes(12).toString('hex'),
      name: '',
      variables: {},
      expires_at: null,
      is_active: true,
      cohort: '',
    };
  if (table === 'chapters') return { title: '' };
  return {};
}

/** L41 étape 4 : liste de l'assistant simulée (mêmes valeurs de départ que la migration). */
const ASSISTANT_CATALOGUE = {
  'claude-sonnet-5-5': { label: 'Claude Sonnet', speed: 2, cost: 2 },
  'claude-opus-5-5': { label: 'Claude Opus', speed: 3, cost: 3 },
  'claude-haiku-5-5': { label: 'Claude Haiku', speed: 1, cost: 1, levels: ['fast'] },
};
// AGENT-01 §4.3 : niveaux pris par un modèle (Haiku : Rapide seulement, comme le catalogue du serveur)
const LEVELS_ALL = ['fast', 'balanced', 'deep'];
const levelsOfModel = (id) => ASSISTANT_CATALOGUE[id]?.levels ?? LEVELS_ALL;
function assistantRows(state) {
  return (state.aiAssistant ??= [
    { model: 'claude-sonnet-5-5', position: 1, proposed: true, tag: 'recommended' },
    { model: 'claude-opus-5-5', position: 2, proposed: true, tag: 'recommended' },
    { model: 'claude-haiku-5-5', position: 3, proposed: false, tag: 'none' },
  ]);
}
// Liste de l'espace ; jamais réglée : les modèles proposés avant la création de l'espace (proposedAt
// absent = proposé de longue date), comme defaultChosen de l'Edge Function
function wsChosen(state) {
  if (Array.isArray(state.aiWsModels)) return state.aiWsModels;
  const created = state.tables?.workspaces?.[0]?.created_at ?? new Date().toISOString();
  return [...assistantRows(state)]
    .sort((a, b) => a.position - b.position)
    .filter((r) => r.proposed && (!r.proposedAt || r.proposedAt < created))
    .map((r) => r.model);
}
/**
 * Script par défaut de la fausse tâche « agent » (AGENT-01 A2b). Premier tour : début, recherche dans l'aide, réponse
 * en étapes ; « étape » : lecture d'une étape (carte, entrée, fin avec jeton), puis réponse au tour suivant ;
 * « laquelle » : question de précision ; « long » : 20 morceaux de texte.
 */
function agentScript(body) {
  const last = body.messages[body.messages.length - 1];
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  const answered = last.content.some((b) => b.type === 'tool_result');
  const usage = { input: 10, output: 5 };
  const start = body.run
    ? []
    : [
        [
          'start',
          {
            runId: 'run-e2e',
            mode: body.mode === 'read' ? 'read' : body.mode,
            level: body.effort || 'balanced',
          },
        ],
      ];
  if (answered && last.content.some((b) => b.type === 'tool_result' && b.tool_use_id === 'tu_step'))
    return [
      ['delta', { text: 'L’étape 1 s’appelle **Écran 1**.' }],
      [
        'done',
        {
          stopReason: 'end_turn',
          usage,
          content: [{ type: 'text', text: 'L’étape 1 s’appelle **Écran 1**.' }],
        },
      ],
    ];
  if (/étape/i.test(text) && !answered)
    return [
      ...start,
      ['card', { cardId: 'tu_step', tool: 'get_step' }],
      ['tool_input', { cardId: 'tu_step', input: { step: '1' } }],
      [
        'done',
        {
          stopReason: 'tool_use',
          usage,
          content: [{ type: 'tool_use', id: 'tu_step', name: 'get_step', input: { step: '1' } }],
          run: 'jeton-fictif-e2e',
        },
      ],
    ];
  if (/laquelle/i.test(text) && !answered)
    return [
      ...start,
      ['question', { text: 'Quelle étape voulez-vous ?', choices: ['Étape 1', 'Étape 2'] }],
      [
        'done',
        {
          stopReason: 'tool_use',
          usage,
          content: [
            {
              type: 'tool_use',
              id: 'tu_q',
              name: 'ask_user',
              input: { question: 'Quelle étape voulez-vous ?' },
            },
          ],
          run: 'jeton-fictif-e2e',
        },
      ],
    ];
  if (/long/i.test(text))
    return [
      ...start,
      ...Array.from({ length: 20 }, (_, i) => ['delta', { text: `mot${i} ` }]),
      ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text: 'long' }] }],
    ];
  const reply =
    'Pour publier cette démo avec un mot de passe :\n1. En haut de l’éditeur, cliquez sur **Partager**.\n2. Dans l’onglet **Accès**, choisissez **Avec un mot de passe**.\n3. Tapez le mot de passe, puis cliquez sur **Enregistrer**.';
  return [
    ...start,
    ['search_start', {}],
    ['search_end', { articles: ['Partager une démo'] }],
    ...reply.match(/\S+\s*/g).map((w) => ['delta', { text: w }]),
    ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text: reply }] }],
  ];
}

function wsMenu(state) {
  const chosen = wsChosen(state);
  return assistantMenu(state).filter((m) => chosen.includes(m.id));
}
function assistantMenu(state) {
  // Sans clé Anthropic simulée (state.aiNoAnthropic), aucun modèle n'est utilisable
  if (state.aiNoAnthropic) return [];
  return [...assistantRows(state)]
    .sort((a, b) => a.position - b.position)
    .filter((r) => r.proposed && ASSISTANT_CATALOGUE[r.model])
    .map((r) => ({
      id: r.model,
      tag: r.tag,
      ...ASSISTANT_CATALOGUE[r.model],
      levels: levelsOfModel(r.model),
    }));
}

/**
 * L41 étape 2 : actions de la Console sur les fournisseurs IA (Edge Function `ai`, actions console_*).
 * state.aiKeys garde les clés « enregistrées » côté serveur simulé, jamais renvoyées ; state.aiEnvKeys :
 * fournisseurs dont la clé est définie au déploiement. Test simulé : une clé qui contient « bonne » est
 * acceptée, sinon refusée (401). Aucun appel réseau.
 */
function aiConsole(state, body, route, json) {
  const role = state.platformRole ?? null;
  if (!role) return json(route, 404, { error: 'NOT_FOUND' });
  const keys = (state.aiKeys ??= {});
  const rows = (state.aiProviderRows ??= {});
  const env = state.aiEnvKeys ?? [];
  const labels = { anthropic: 'Anthropic', openai: 'OpenAI', elevenlabs: 'ElevenLabs' };
  // Journal : liste à part, fusionnée par console_audit_list (sans toucher aux données de la Console)
  // L41 étape 6 : objet, ancienne et nouvelle valeur (comme console_audit_list)
  const log = (action, label, old = null, next = null) =>
    (state.aiAudit ??= []).unshift({
      id: Date.now() + Math.random(),
      at: new Date().toISOString(),
      actor: 'Camille (TutoClick)',
      actorId: null,
      action,
      objectType: 'ai',
      label,
      old,
      new: next,
    });
  const testState = (r) =>
    !r?.last_test_at ? 'Jamais testée' : r.last_test_ok ? 'Test réussi' : `Échec : ${r.last_test_error}`;
  if (body.action === 'console_catalog') return json(route, 200, { result: { providers: [], models: [] } });
  // L41 étape 3 : modèle par fonction (même résolution que _shared/ai/functions.ts, catalogue réduit)
  const CAT = [
    { id: 'claude-haiku-5-5', label: 'Claude Haiku', provider: 'anthropic', cap: 'text', speed: 1, cost: 1 },
    {
      id: 'claude-sonnet-5-5',
      label: 'Claude Sonnet',
      provider: 'anthropic',
      cap: 'text',
      speed: 2,
      cost: 2,
    },
    { id: 'claude-opus-5-5', label: 'Claude Opus', provider: 'anthropic', cap: 'text', speed: 3, cost: 3 },
    {
      id: 'eleven_multilingual_v2',
      label: 'ElevenLabs · voix multilingue',
      provider: 'elevenlabs',
      cap: 'tts',
      speed: 2,
      cost: 2,
    },
    {
      id: 'scribe_v1',
      label: 'ElevenLabs · transcription',
      provider: 'elevenlabs',
      cap: 'stt',
      speed: 2,
      cost: 2,
    },
  ];
  const FNS = [
    { fn: 'assistant', cap: 'text', def: 'auto', provider: 'anthropic', features: ['assistant'] },
    {
      fn: 'write',
      cap: 'text',
      def: 'claude-haiku-5-5',
      provider: 'anthropic',
      features: ['write', 'generate', 'dataset', 'chart'],
    },
    { fn: 'suggest', cap: 'text', def: 'claude-sonnet-5-5', provider: 'anthropic', features: ['suggest'] },
    {
      fn: 'translate',
      cap: 'text',
      def: 'claude-sonnet-5-5',
      provider: 'anthropic',
      features: ['translate'],
    },
    { fn: 'voice', cap: 'tts', def: 'eleven_multilingual_v2', provider: 'elevenlabs', features: ['voice'] },
    { fn: 'captions', cap: 'stt', def: 'scribe_v1', provider: 'elevenlabs', features: ['captions'] },
  ];
  const chosenOf = (state.aiFnModels ??= {});
  // r103 P3 : modèles des fournisseurs compatibles (« custom-… »), pour les fonctions de texte sauf l'assistant
  const customs = () =>
    (state.aiCustom ?? []).flatMap((p) =>
      p.models.map((m) => ({ id: `custom-${m.id}`, label: m.upstream, via: p.name })),
    );
  const customOk = (d) => d.cap === 'text' && d.fn !== 'assistant';
  const functions = () => {
    const keyed = new Set(Object.keys(labels).filter((id) => keys[id] || env.includes(id)));
    const out = FNS.map((d) => {
      const pick = chosenOf[d.fn] || d.def;
      const base = { fn: d.fn, chosen: pick, explicit: !!chosenOf[d.fn] };
      const choices = CAT.filter((m) => m.cap === d.cap).map((m) => ({
        id: m.id,
        label: m.label,
        provider: m.provider,
        speed: m.speed,
        cost: m.cost,
        available: keyed.has(m.provider),
      }));
      if (customOk(d))
        choices.push(
          ...customs().map((c) => ({ ...c, provider: 'custom', speed: 0, cost: 0, available: true })),
        );
      if (pick.startsWith('custom-') && customOk(d) && customs().some((c) => c.id === pick))
        return { ...base, choices, status: 'active', model: pick, provider: null };
      if (pick === 'auto')
        return {
          ...base,
          choices,
          status: keyed.has(d.provider) ? 'active' : 'cut',
          model: keyed.has(d.provider) ? 'auto' : null,
          provider: d.provider,
        };
      const e = CAT.find((m) => m.id === pick);
      const provider = e?.provider ?? d.provider;
      if (!keyed.has(provider)) return { ...base, choices, status: 'cut', model: null, provider };
      if (e && e.cap === d.cap) return { ...base, choices, status: 'active', model: e.id, provider };
      // Décision du chef : repli sur le défaut de la fonction, sinon le premier du fournisseur
      const dflt = CAT.find((m) => m.id === d.def);
      const fb =
        dflt && keyed.has(dflt.provider) && dflt.cap === d.cap
          ? dflt
          : CAT.find((m) => m.provider === provider && m.cap === d.cap);
      return { ...base, choices, status: fb ? 'fallback' : 'off', model: fb?.id ?? null, provider };
    });
    state.aiCut = [
      ...new Set(
        out
          .filter((r) => r.status === 'cut' || r.status === 'off')
          .flatMap((r) => FNS.find((d) => d.fn === r.fn).features),
      ),
    ].sort();
    return out;
  };
  if (body.action === 'console_functions') return json(route, 200, { result: functions() });
  // L41 étape 4 : liste de l'assistant et règles d'Auto
  // Comme DEFAULT_RULES du serveur : règles par niveau (agent A0, L41 §4) à côté des anciennes
  const rules = (state.aiAutoRules ??= {
    short: 'claude-sonnet-5-5',
    whole_demo: 'claude-sonnet-5-5',
    fallback: 'next',
    fast: 'claude-haiku-5-5',
    balanced: 'claude-sonnet-5-5',
    deep: 'claude-opus-5-5',
  });
  const asstState = () => {
    const keyed = new Set(Object.keys(labels).filter((id) => keys[id] || env.includes(id)));
    const models = [...assistantRows(state)]
      .sort((a, b) => a.position - b.position)
      .map((r) => ({
        ...r,
        label: ASSISTANT_CATALOGUE[r.model].label,
        provider: 'anthropic',
        available: keyed.has('anthropic'),
      }));
    return { models, rules: { ...rules }, customs: customs() };
  };
  if (body.action === 'console_assistant') return json(route, 200, { result: asstState() });
  const RULE = {
    short: 'demandes courtes',
    whole_demo: 'analyse de toute la démo',
    fallback: 'modèle indisponible',
    fast: 'Rapide',
    balanced: 'Équilibré',
    deep: 'Approfondi',
  };
  const nameOf = (m) => (m === 'next' ? 'le suivant de la liste' : (ASSISTANT_CATALOGUE[m]?.label ?? m));
  if (body.action === 'console_assistant_set') {
    if (role !== 'admin') return json(route, 403, { error: 'READ_ONLY' });
    const list = Array.isArray(body.models) ? body.models : [];
    if (!list.length || !list.every((r) => ASSISTANT_CATALOGUE[r.model]))
      return json(route, 400, { error: 'BAD_LIST' });
    if (!list.some((r) => r.proposed)) return json(route, 409, { error: 'LAST_MODEL' });
    // Même libellé que l'Edge Function (assistantChange) : ce qui change, ordre et étiquette distingués
    const before = assistantRows(state);
    const TAG = { none: 'sans étiquette', recommended: 'étiquette Recommandé', beta: 'étiquette Bêta' };
    const lab = (m) => ASSISTANT_CATALOGUE[m].label;
    const parts = [];
    list.forEach((r) => {
      const o = before.find((x) => x.model === r.model);
      if (r.proposed !== (o?.proposed ?? false))
        parts.push(`${lab(r.model)} : ${r.proposed ? 'proposé' : 'retiré'}`);
      if (r.tag !== (o?.tag ?? 'none')) parts.push(`${lab(r.model)} : ${TAG[r.tag]}`);
    });
    const ord = (xs) =>
      [...xs]
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .filter((r) => r.proposed)
        .map((r) => r.model);
    const after = list.map((r, i) => ({ ...r, position: i + 1 }));
    const kept = ord(before).filter((m) => ord(after).includes(m));
    if (
      kept.join() !==
      ord(after)
        .filter((m) => kept.includes(m))
        .join()
    )
      parts.push(`Ordre : ${ord(after).map(lab).join(', ')}`);
    state.aiAssistant = list.map((r, i) => ({
      model: r.model,
      position: i + 1,
      proposed: r.proposed,
      tag: r.tag,
    }));
    const listText = (xs) =>
      [...xs]
        .sort((x, y) => x.position - y.position)
        .filter((r) => r.proposed)
        .map((r) => `${lab(r.model)}${{ none: '', recommended: ' (Recommandé)', beta: ' (Bêta)' }[r.tag]}`)
        .join(', ');
    log(
      'ai.assistant_list',
      parts.length ? parts.join(' ; ') : 'Aucun changement',
      listText(before),
      listText(after),
    );
    return json(route, 200, { result: asstState() });
  }
  if (body.action === 'console_auto_rule_set') {
    if (role !== 'admin') return json(route, 403, { error: 'READ_ONLY' });
    if (!RULE[body.rule]) return json(route, 400, { error: 'BAD_RULE' });
    // « Le suivant de la liste » : seulement pour le repli (comme console_auto_rule_set)
    if (body.model === 'next' && body.rule !== 'fallback') return json(route, 400, { error: 'BAD_MODEL' });
    const old = rules[body.rule];
    rules[body.rule] = body.model;
    log('ai.auto_rule', `Auto · ${RULE[body.rule]}`, nameOf(old), nameOf(body.model));
    return json(route, 200, { result: { old, ...asstState() } });
  }
  if (body.action === 'console_set_model') {
    if (role !== 'admin') return json(route, 403, { error: 'READ_ONLY' });
    const d = FNS.find((x) => x.fn === body.fn);
    if (!d) return json(route, 400, { error: 'BAD_FUNCTION' });
    const model = body.model === null || body.model === d.def ? null : body.model;
    const isCustomOk = customOk(d) && customs().some((c) => c.id === model);
    if (model !== null && !isCustomOk && !CAT.some((m) => m.id === model && m.cap === d.cap))
      return json(route, 400, { error: 'BAD_MODEL' });
    const old = chosenOf[d.fn] ?? null;
    if (model === null) delete chosenOf[d.fn];
    else chosenOf[d.fn] = model;
    const FN_LABEL = {
      assistant: 'Assistant IA de l’éditeur',
      write: 'Rédaction automatique',
      suggest: 'Vérification de cohérence',
      translate: 'Traduction',
      voice: 'Voix',
      captions: 'Transcription',
    };
    const name = (id) => {
      const m = id ?? d.def;
      const c = customs().find((x) => x.id === m);
      const l =
        m === 'auto'
          ? 'Auto'
          : c
            ? `${c.label} (${c.via})`
            : (CAT.find((x) => x.id === m)?.label ?? 'Ancien modèle (retiré)');
      return id === null ? `${l} (défaut)` : l;
    };
    log('ai.model_changed', FN_LABEL[d.fn], name(old), name(model));
    return json(route, 200, { result: { old, functions: functions() } });
  }
  if (body.action === 'console_providers') {
    const result = Object.keys(labels).map((id) => {
      const source = keys[id] ? 'vault' : env.includes(id) ? 'env' : null;
      const r = rows[id] ?? null;
      const lastTest = r?.last_test_at
        ? { at: r.last_test_at, ok: r.last_test_ok, cause: r.last_test_error, ms: r.last_test_ms }
        : null;
      return {
        provider: id,
        label: labels[id],
        state: !source ? 'missing' : lastTest && !lastTest.ok ? 'refused' : 'connected',
        source,
        addedAt: source === 'vault' ? (r?.added_at ?? null) : null,
        lastTest,
      };
    });
    return json(route, 200, { result });
  }
  if (role !== 'admin') return json(route, 403, { error: 'READ_ONLY' });
  // r103 : fournisseurs compatibles OpenAI (comme _shared/ai/custom.ts, admins seulement, lecture comprise).
  // Faux fournisseur : adresse https publique ; clé « bonne » acceptée ; « injoignable » dans le nom : NETWORK.
  if (String(body.action).startsWith('console_custom_')) {
    const list = (state.aiCustom ??= []);
    const view = (r) => ({ ...r, key: undefined });
    if (body.action === 'console_custom_list') return json(route, 200, { result: list.map(view) });
    const known = body.id ? list.find((r) => r.id === body.id) : null;
    if (body.id && !known) return json(route, 404, { error: 'NOT_FOUND' });
    let url = known && body.url === undefined ? known.url : null;
    if (!url) {
      try {
        const u = new URL(String(body.url ?? '').trim());
        const internal = /^(localhost|127\.|10\.|192\.168\.|169\.254\.)|\.(local|internal)$|^[^.]+$/;
        if (u.protocol === 'https:' && !u.search && !internal.test(u.hostname))
          url = (u.origin + u.pathname).replace(/\/+$/, '');
      } catch {
        /* adresse illisible */
      }
    }
    if (!url) return json(route, 400, { error: 'BAD_URL' });
    const key = body.key || known?.key;
    if (typeof key !== 'string' || key.length < 10 || /\s/.test(key))
      return json(route, 400, { error: 'BAD_KEY' });
    const listed = ['codestral', 'mistral-large', 'mistral-small'];
    const probe = /injoignable/.test(url)
      ? { ok: false, ms: 10000, cause: 'NETWORK' }
      : /sans-liste/.test(url)
        ? { ok: false, ms: 120, cause: 'NO_LIST' }
        : /bonne/.test(key)
          ? { ok: true, ms: 240, models: listed }
          : { ok: false, ms: 180, cause: 'KEY_REFUSED' };
    if (body.action === 'console_custom_probe') return json(route, 200, { result: probe });
    if (body.action !== 'console_custom_save') return json(route, 400, { error: 'BAD_REQUEST' });
    const name = String(body.name ?? '').trim();
    if (!name || name.length > 40) return json(route, 400, { error: 'BAD_NAME' });
    const models = Array.isArray(body.models) ? [...new Set(body.models)] : [];
    if (!models.length) return json(route, 400, { error: 'BAD_MODELS' });
    if (probe.cause === 'NO_LIST') {
      // Recette UX (20/12) : sans liste, chaque modèle saisi est vérifié (faux ping : « inconnu… » refusé)
      if (models.length > 10) return json(route, 400, { error: 'BAD_MODELS' });
      if (!/bonne/.test(key))
        return json(route, 422, { error: 'MODEL_REFUSED', model: models[0], cause: 'KEY_REFUSED' });
      const bad = models.find((m) => m.startsWith('inconnu'));
      if (bad) return json(route, 422, { error: 'MODEL_REFUSED', model: bad, cause: 'MODEL_UNKNOWN' });
    } else if (!probe.ok) return json(route, 422, { error: 'TEST_FAILED', cause: probe.cause });
    else if (!models.every((m) => listed.includes(m))) return json(route, 400, { error: 'BAD_MODELS' });
    const now = new Date().toISOString();
    const row = {
      id: known?.id ?? `00000000-0000-4000-8000-${String(list.length + 1).padStart(12, '0')}`,
      name,
      url,
      key,
      keyLast4: key.slice(-4),
      addedAt: known?.addedAt ?? now,
      state: 'connected',
      lastTest: { at: now, ok: true, cause: null, ms: probe.ms },
      models: models.sort().map((m, i) => ({ id: `cm-${i}-${m}`, upstream: m })),
    };
    if (known) Object.assign(known, row);
    else list.push(row);
    log(known ? 'ai.custom_key_replaced' : 'ai.custom_added', name);
    return json(route, 200, { result: { id: row.id, models: row.models } });
  }
  const provider = body.provider;
  if (!labels[provider]) return json(route, 400, { error: 'BAD_PROVIDER' });
  const testOf = (k) =>
    /bonne/.test(k) ? { ok: true, ms: 320 } : { ok: false, ms: 210, cause: 'KEY_REFUSED', status: 401 };
  if (body.action === 'console_key_test') {
    const k =
      keys[provider] ?? (env.includes(provider) ? (state.aiEnvKeyValue ?? 'cle-de-deploiement-bonne') : null);
    if (!k) return json(route, 409, { error: 'MISSING' });
    const r = testOf(k);
    const was = testState(rows[provider]);
    rows[provider] = {
      ...(rows[provider] ?? {}),
      last_test_at: new Date().toISOString(),
      last_test_ok: r.ok,
      last_test_error: r.ok ? null : r.cause,
      last_test_ms: r.ms,
    };
    log('ai.key_tested', labels[provider], was, testState(rows[provider]));
    return json(route, 200, { result: r });
  }
  if (body.action === 'console_key_save') {
    const k = body.key;
    if (typeof k !== 'string' || k.length < 10 || k.length > 500 || /\s/.test(k))
      return json(route, 400, { error: 'BAD_KEY' });
    const r = testOf(k);
    if (!r.ok) return json(route, 422, { error: 'KEY_TEST', cause: r.cause, status: r.status, ms: r.ms });
    const replaced = !!keys[provider];
    keys[provider] = k;
    const now = new Date().toISOString();
    rows[provider] = {
      added_at: now,
      last_test_at: now,
      last_test_ok: true,
      last_test_error: null,
      last_test_ms: r.ms,
    };
    log(
      replaced ? 'ai.key_replaced' : 'ai.key_added',
      labels[provider],
      replaced ? 'Clé enregistrée' : 'Aucune clé',
      replaced ? 'Clé remplacée, test réussi' : 'Clé enregistrée, test réussi',
    );
    return json(route, 200, { result: { ok: true, ms: r.ms, replaced } });
  }
  return json(route, 400, { error: 'BAD_REQUEST' });
}

/**
 * L41 : Console propriétaire simulée. Données fictives de 2 espaces (Acme, Globex) ; aucun auteur n'est
 * jamais renvoyé. Lecture : state.platformRole non nul ; écriture : 'admin'.
 */
function consoleRpc(state, fn, a, route, json) {
  const role = state.platformRole ?? null;
  const denied = () => json(route, 403, { message: 'NOT_FOUND', code: '42501' });
  if (!role) return denied();
  const writes = /^console_(create|update|link|set|delete|save|withdraw|add|remove)/.test(fn);
  if (writes && role !== 'admin') return denied();
  const c = (state.console ??= {
    comments: [
      {
        id: 'cm1',
        article: 'membres-roles',
        page: 'settings',
        workspace: 'Acme',
        at: new Date().toISOString(),
        text: 'Je ne trouve pas comment changer le rôle d’un membre.',
        status: 'new',
        itemId: null,
        itemTitle: null,
      },
      {
        id: 'cm2',
        article: 'membres-roles',
        page: 'settings',
        workspace: 'Globex',
        at: new Date().toISOString(),
        text: 'La différence entre éditeur et lecteur n’est pas claire.',
        status: 'new',
        itemId: null,
        itemTitle: null,
      },
      {
        id: 'cm3',
        article: 'exporter-scorm',
        page: 'distribute',
        workspace: 'Acme',
        at: new Date().toISOString(),
        text: 'Quelle version de SCORM choisir ?',
        status: 'new',
        itemId: null,
        itemTitle: null,
      },
    ],
    articles: [
      { article: 'membres-roles', yes: 3, no: 7, comments: 2, items: 0 },
      { article: 'exporter-scorm', yes: 9, no: 3, comments: 1, items: 0 },
      { article: 'partager-lien', yes: 0, no: 1, comments: 0, items: 0 },
    ],
    items: [],
    audit: [],
    team: [
      {
        userId: 'u-owner',
        email: 'alice@tutoclick.example',
        name: 'Alice',
        role: 'admin',
        me: true,
        lastActivity: null,
      },
      {
        userId: 'u-ro',
        email: 'bruno@tutoclick.example',
        name: 'Bruno',
        role: 'read_only',
        me: false,
        lastActivity: null,
      },
    ],
  });
  state.news ??= [];
  const log = (action, label) =>
    c.audit.unshift({
      id: c.audit.length + 1,
      at: new Date().toISOString(),
      actor: 'Alice',
      actorId: 'u-owner',
      action,
      objectType: '',
      label,
    });
  const ok = (body = null) => json(route, 200, body);
  const itemOut = (i) => ({
    ...i,
    feedback: c.comments.filter((x) => x.itemId === i.id).length,
    announced: state.news.some((n) => n.itemId === i.id && n.state === 'published'),
  });
  switch (fn) {
    case 'console_overview': {
      const yes = c.articles.reduce((n, x) => n + x.yes, 0);
      const no = c.articles.reduce((n, x) => n + x.no, 0);
      return ok({
        yes,
        no,
        articles: c.articles.length,
        newComments: c.comments.filter((x) => x.status === 'new').length,
        triage: c.items.filter((i) => i.status === 'triage').length,
        activity: c.audit.slice(0, 4).map((x) => ({ ...x, actorEmail: '' })),
      });
    }
    case 'console_workspaces':
      return ok([
        { id: 'w-acme', name: 'Acme' },
        { id: 'w-globex', name: 'Globex' },
      ]);
    case 'console_articles':
      return ok(c.articles);
    case 'console_comments':
      return ok(c.comments.filter((x) => !a.p_article || x.article === a.p_article));
    case 'console_items':
      return ok(c.items.map(itemOut));
    case 'console_item': {
      const i = c.items.find((x) => x.id === a.p_id);
      return ok(
        i
          ? {
              ...itemOut(i),
              announcedAt: null,
              feedback: c.comments.filter((x) => x.itemId === i.id),
              history: i.history,
            }
          : null,
      );
    }
    case 'console_news':
      return ok(
        state.news.map((n) => ({ ...n, itemTitle: c.items.find((i) => i.id === n.itemId)?.title ?? null })),
      );
    case 'console_team':
      return ok(c.team);
    case 'console_audit_list':
      return ok([...(state.aiAudit ?? []), ...c.audit]);
    case 'console_log_event':
      log(a.p_action, a.p_label || '');
      return ok();
    case 'console_create_item': {
      const id = `it-${c.items.length + 1}`;
      const now = new Date().toISOString();
      c.items.push({
        id,
        title: a.p_title,
        status: 'triage',
        priority: a.p_priority,
        article: a.p_article,
        githubUrl: a.p_github_url,
        rejectReason: null,
        note: '',
        createdAt: now,
        updatedAt: now,
        history: [{ status: 'triage', at: now, actor: 'Alice' }],
      });
      for (const cm of c.comments)
        if ((a.p_comments || []).includes(cm.id))
          Object.assign(cm, { status: 'linked', itemId: id, itemTitle: a.p_title });
      log('item.create', a.p_title);
      return ok(id);
    }
    case 'console_update_item': {
      const i = c.items.find((x) => x.id === a.p_id);
      const p = a.p_patch || {};
      if (p.status === 'rejected' && !(p.rejectReason || i.rejectReason))
        return json(route, 400, { message: 'REJECT_REASON', code: 'P0001' });
      if (p.status && p.status !== i.status) {
        i.history.push({ status: p.status, at: new Date().toISOString(), actor: 'Alice' });
        log(`item.status.${p.status}`, i.title);
      }
      Object.assign(i, p, { updatedAt: new Date().toISOString() });
      return ok();
    }
    case 'console_link_comments': {
      const i = c.items.find((x) => x.id === a.p_item);
      for (const cm of c.comments)
        if (a.p_comments.includes(cm.id))
          Object.assign(cm, { status: 'linked', itemId: i.id, itemTitle: i.title });
      log('feedback.link', i.title);
      return ok(c.comments.filter((x) => x.itemId === i.id).length);
    }
    case 'console_set_comments':
      for (const cm of c.comments)
        if (a.p_comments.includes(cm.id))
          Object.assign(cm, { status: a.p_status, itemId: null, itemTitle: null });
      log(a.p_status === 'new' ? 'feedback.reopen' : 'feedback.archive', `${a.p_comments.length}`);
      return ok();
    case 'console_delete_comment':
      c.comments = c.comments.filter((x) => x.id !== a.p_comment);
      log('feedback.delete', '');
      return ok();
    case 'console_save_news': {
      const now = new Date().toISOString();
      let n = state.news.find((x) => x.id === a.p_id);
      if (!n) state.news.push((n = { id: `nw-${state.news.length + 1}`, state: 'draft', publishedAt: null }));
      Object.assign(n, {
        title: a.p_title,
        body: a.p_body,
        article: a.p_article,
        itemId: a.p_item,
        updatedAt: now,
      });
      if (a.p_publish) Object.assign(n, { state: 'published', publishedAt: now });
      log(a.p_publish ? 'news.publish' : 'news.draft', a.p_title);
      return ok(n.id);
    }
    case 'console_withdraw_news': {
      const n = state.news.find((x) => x.id === a.p_id);
      n.state = 'withdrawn';
      log('news.withdraw', n.title);
      return ok();
    }
    case 'console_add_owner':
      if (!/@tutoclick\.example$/.test(a.p_email)) return ok('introuvable');
      c.team.push({
        userId: `u-${c.team.length + 1}`,
        email: a.p_email,
        name: '',
        role: a.p_role,
        me: false,
        lastActivity: null,
      });
      log('owner.add', a.p_email);
      return ok('ok');
    case 'console_set_owner_role': {
      const o = c.team.find((x) => x.userId === a.p_user);
      if (o.me) return json(route, 403, { message: 'OWN_ROLE', code: '42501' });
      o.role = a.p_role;
      log('owner.role', o.email);
      return ok();
    }
    case 'console_remove_owner':
      c.team = c.team.filter((x) => x.userId !== a.p_user);
      log('owner.remove', a.p_user);
      return ok();
    default:
      return json(route, 404, { message: `RPC inconnue : ${fn}` });
  }
}

module.exports = { install, seed, HOST, PUBLIC_PLAYER };

/** Images masquées d'une étape sous leur nom à jour, si la copie est publiée (règle de manifest_bake_masks). */
/** Clés de variables citées par le manifeste (private.manifest_variable_keys). */
function variableKeys(m) {
  const { variables: _v, ...rest } = m;
  const keys = new Set(
    [...JSON.stringify(rest).matchAll(/\{\{[^a-zA-Z0-9_{}|]*([a-z][a-z0-9_]{0,39})/g)].map((x) => x[1]),
  );
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (o.source === 'var') keys.add(o.key);
    Object.values(o).forEach(walk);
  };
  walk(m.steps);
  for (const b of m.dataset?.bindings || []) keys.add(b.key);
  return keys;
}
/** private.manifest_reduced. */
function reduced(m) {
  const keys = variableKeys(m);
  return {
    ...m,
    variables: (m.variables || []).filter((v) => keys.has(v.key)),
    steps: (m.steps || []).map((s) =>
      s.video?.webcam?.show === false ? { ...s, video: { ...s.video, webcam: null } } : s,
    ),
  };
}
/** private.manifest_data_outdated. */
function dataOutdated(m, steps) {
  const keys = variableKeys(m);
  return (
    (m.variables || []).some((v) => v.default && !keys.has(v.key)) ||
    (m.steps || []).some((st) => {
      const s = steps.find((x) => x.id === st.id);
      return (
        st.video?.webcam?.show === false ||
        (s?.element_meta?.imported === true &&
          !!st.image &&
          !/-(c1|r|m\d+)\.webp$/.test(st.image.url) &&
          !st.blurs?.length &&
          !(s.options?.images || []).some((i) => !i.hidden))
      );
    })
  );
}
const md5 = (x) => require('crypto').createHash('md5').update(x).digest('hex');
/** Image d'une pause, nommée comme publish_demo. */
const frameName = (s, f) => `assets/${s.id}-f-${md5(f)}.webp`;
/** private.manifest_cut_videos : fin réelle des coupes, sans les pauses, sous-titres et images qui y sont. */
function cutVideos(m) {
  const step = (s) => {
    if (!s.video?.cuts?.length) return s;
    const cuts = s.video.cuts.map((c) => ({ from: c.from, to: c.end ?? c.to }));
    const pauses = (s.video.pauses || []).filter((p) => !cuts.some((c) => p.t >= c.from && p.t < c.to));
    return {
      ...s,
      video: {
        ...s.video,
        cuts,
        pauses,
        captions: (s.video.captions || []).filter((x) => !cuts.some((c) => x.from >= c.from && x.to <= c.to)),
        frames: Object.fromEntries(
          Object.entries(s.video.frames || {}).filter(([k]) => pauses.some((p) => p.id === k)),
        ),
      },
    };
  };
  return { ...m, steps: (m.steps || []).map(step) };
}
/** private.manifest_videos_outdated. */
const videosOutdated = (m, steps) =>
  (m.steps || []).some(
    (st) =>
      !!st.video?.url &&
      !/-c1(-[0-9a-f]{12})?\.(webm|mp4)$/.test(st.video.url) &&
      (!!st.video.cuts?.length || steps.find((x) => x.id === st.id)?.element_meta?.imported === true),
  );
/** private.manifest_bake_videos : vidéo et webcam sous leur nom à jour. */
function bakeVideos(state, demoId, s) {
  if (!s.video) return s;
  const list = (s.video.cuts || []).map((c) => `${c.from}-${c.to}`).join(',');
  const hash = (x) => `-${require('crypto').createHash('sha256').update(x).digest('hex').slice(0, 12)}`;
  // Règle de coupe en cours, sinon les précédentes (private.video_published_name)
  const nom = (url) =>
    (list ? [hash(`r3:${list}`), hash(`r2:${list}`), hash(list)] : [''])
      .map((h) => url.replace(/\.(webm|mp4)$/, `-c1${h}.$1`))
      .find((n) => state.storage[`published/${demoId}/${n}`]) ?? url;
  const cam = s.video.webcam;
  return {
    ...s,
    video: { ...s.video, url: nom(s.video.url), ...(cam ? { webcam: { ...cam, url: nom(cam.url) } } : {}) },
  };
}
/** private.manifest_bake_pages. */
function bakePage(state, demoId, s) {
  const url = s.html?.url?.replace(/\.html$/, '-c1.html');
  return url && state.storage[`published/${demoId}/${url}`] ? { ...s, html: { ...s.html, url } } : s;
}
/** private.dataset_published : ce que tout visiteur voit du jeu de données. */
function publishedDataset(m) {
  const ds = m.dataset;
  if (!ds || ds.remote) return m;
  const vues = new Set(
    ds.bindings
      .filter((b) => b.kind === 'chart')
      .flatMap((b) => [
        b.column,
        ds.linkColumn && ds.linkColumn !== b.column ? ds.linkColumn : ds.columns.find((c) => c !== b.column),
      ]),
  );
  const rows = ds.rows
    .map((r, i) =>
      i === 0 && ds.rowMode !== 'link'
        ? r
        : vues.size
          ? r.map((x, j) => (vues.has(ds.columns[j]) ? x : ''))
          : null,
    )
    .filter(Boolean);
  return { ...m, dataset: { ...ds, remote: true, rows } };
}
const datasetOutdated = (m) =>
  JSON.stringify(publishedDataset(m).dataset?.rows) !== JSON.stringify(m.dataset?.rows);
/** Démo en ligne dont le manifeste porte encore l'un des champs que `quiet` retire. */
const quietOutdated = (m) => {
  const q = quiet(m);
  return (
    JSON.stringify([q.steps, q.allowedEmbedOrigins]) !==
    JSON.stringify([m.steps || [], m.allowedEmbedOrigins || []])
  );
};
/** private.manifest_quiet : onglets jamais montrés, titre d'origine d'une page, sites autorisés en empreintes. */
function quiet(m) {
  const steps = (m.steps || []).map((s, i, all) => {
    const out = { ...s };
    if (s.options) {
      const { tabCaptured: _c, ...options } = s.options;
      const vu = all
        .slice(i)
        .some((x) => x.kind === 'image' && x.options?.tab && x.options.showTabs !== false);
      out.options = options.tab && !vu ? { ...options, tab: { ...options.tab, title: '' } } : options;
    }
    if (s.html && 'title' in s.html) out.html = { ...s.html, title: '' };
    return out;
  });
  const cle = (site) => {
    const h = site
      .trim()
      .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
      .replace(/[:/?#].*$/, '')
      .toLowerCase();
    return !site.startsWith('sha256:') && /^(\*\.)?[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(h)
      ? `sha256:${require('crypto').createHash('sha256').update(`${m.demoId}|${h}`).digest('hex')}`
      : site;
  };
  return { ...m, steps, allowedEmbedOrigins: (m.allowedEmbedOrigins || []).map(cle) };
}
/** private.page_masks : zones de la page entière, si le visiteur la voit. */
const pageMasks = (s) =>
  s.options?.fullPage?.masks?.length && s.options.animation?.type === 'scroll' && !s.options.crop
    ? s.options.fullPage.masks
    : null;
/** Nom publié de la page entière : il change avec ses zones. */
const pageName = (s) =>
  `${s.id}-p${
    pageMasks(s)
      ? `-${require('crypto')
          .createHash('md5')
          .update(JSON.stringify([pageMasks(s), s.blurs || []]))
          .digest('hex')
          .slice(0, 8)}`
      : ''
  }`;
/** private.manifest_bake_plain. */
function bakePlain(state, demoId, s) {
  const has = (url) => !!state.storage[`published/${demoId}/${url}`];
  const out = { ...s };
  const image = !s.blurs?.length && s.image?.url.replace(/(-c\d+)?\.webp$/, '-c1.webp');
  if (image && has(image)) out.image = { ...s.image, url: image };
  const before =
    !s.beforeAfter?.beforeBlurs?.length && s.beforeAfter?.before?.url.replace(/(-c\d+)?\.webp$/, '-c1.webp');
  if (before && has(before))
    out.beforeAfter = { ...s.beforeAfter, before: { ...s.beforeAfter.before, url: before } };
  return out;
}
function bakeMasks(state, demoId, s) {
  const has = (url) => !!state.storage[`published/${demoId}/${url}`];
  const out = { ...s };
  // Page entière d'une étape sans défilement : retirée
  if (s.options?.fullPage && s.options.animation?.type !== 'scroll') {
    const { fullPage: _f, ...options } = s.options;
    out.options = options;
  }
  const base = s.blurs?.length ? s.image?.url.replace(/(-m\d)?\.webp$/, '') : null;
  const page = s.options?.fullPage?.masks?.length
    ? s.options.fullPage.url.replace(/(-m\dp)?\.webp$/, '')
    : null;
  if (base && has(`${base}-m3.webp`)) out.image = { ...s.image, url: `${base}-m3.webp` };
  if ((page || base) && out.options?.fullPage?.url && has(`${page || base}-m3p.webp`))
    out.options = { ...s.options, fullPage: { ...s.options.fullPage, url: `${page || base}-m3p.webp` } };
  else if (page && out.options?.fullPage) {
    const { fullPage: _f, ...options } = out.options;
    out.options = options;
  }
  const before = s.beforeAfter?.beforeBlurs?.length
    ? s.beforeAfter.before.url.replace(/\.webp$/, '-m3.webp')
    : null;
  if (before && has(before))
    out.beforeAfter = { ...s.beforeAfter, before: { ...s.beforeAfter.before, url: before } };
  return out;
}
