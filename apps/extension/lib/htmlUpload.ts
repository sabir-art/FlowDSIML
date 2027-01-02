import { NEUTRAL_RECT, anchorOptions } from './anchor';
import { safePageUrl } from './safeUrl';
import type { Json } from '@flowdsiml/supabase-types';
import { displayAddress, type HtmlOp } from '@flowdsiml/core';
import { supabase } from './supabase';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import type { PendingHtmlPage } from './htmlStore';
import { defaultHotspotTitle } from './geometry';
import { distinctNames } from './stepNames';
import { normUrl } from './linkedPages';
import { assertDemoAlive } from './demoAlive';
import { clearHtmlPlan, contentSig, loadHtmlPlan, rowExists, saveHtmlPlan } from './sendPlan';
import { markRefused } from './liveMasked';
import { hasEmailLink, metaLinks, sandboxRefused } from './htmlSendContract';

/**
 * A8 : envoi des pages HTML. Chaque page passe par la fonction html-ingest, qui l'assainit une
 * seconde fois côté serveur et la range dans le bucket html (aucune écriture directe du client).
 * Sandbox : le clic capturé entre deux pages devient une opération « lien » vers l'étape suivante.
 * Démo guidée (recette du lot B) : il devient une bulle posée sur l'élément cliqué (sélecteur, place de
 * secours), « Cliquez sur « libellé » » ; dans le lecteur, un clic sur l'élément mène à l'étape suivante.
 */
export type HtmlDemoKind = 'guided' | 'sandbox';

/** Enregistrement vivant prêt à l'envoi (données personnelles déjà remplacées, choix Garder / Bloquer faits). */
export interface LiveSend {
  url: string;
  html: string;
  scripts: Array<{
    id: string;
    code: string;
    keep: boolean;
    module?: boolean;
    /** Script différé (defer, async) : exécuté après le document à la lecture. */
    defer?: boolean;
    source: string;
    category: string;
  }>;
  /** D16 : modules importés par les modules de la page. */
  modules?: Array<{ url: string; code: string }>;
  /** L23 : scripts classiques chargés à la demande. */
  chunks?: Array<{ url: string; code: string }>;
  /** L20 : cadres du même site (enregistrement vivant du cadre, copie fixe en repli). */
  frames?: Array<{
    id: string;
    url?: string;
    el?: string;
    live?: Pick<LiveSend, 'html' | 'scripts' | 'modules' | 'chunks' | 'responses'>;
    fixed?: string;
  }>;
  responses: Array<{ method: 'GET'; url: string; status: number; type: string; body: string }>;
}
/** Page à envoyer, avec les liens externes que la personne garde (EXT-02 §2.3). */
export type SendPage = PendingHtmlPage & {
  keepLinks?: Array<{ sel: string; href: string; label: string }>;
  /** Sandbox v2 : enregistrement vivant de la page. */
  liveSend?: LiveSend;
  /** L'enregistrement vivant n'est pas envoyé : une valeur masquée y resterait lisible (lib/liveMasked.ts). */
  liveSkip?: 'masked';
  /** Pour l'écran de vérification seulement (jamais envoyé) : la cause est une image floutée. */
  liveSkipImage?: boolean;
};
/** Lien gardé que le serveur a refusé (adresse signalée) : dit sur l'écran de fin d'envoi (§2.4). */
export interface DroppedLink {
  label: string;
  host: string;
}

async function ingest(
  token: string,
  workspaceId: string,
  demoId: string,
  html: string,
  url: string,
  security: unknown,
  stepId: string,
): Promise<{ path: string; blocked: string[] } | 'exists'> {
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/html-ingest`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
      'content-type': 'application/json',
    },
    // L49 : l'adresse de la page (celle de html_meta.url) sert au réglage « Captures HTML » de l'espace ;
    // les compteurs de la page d'origine complètent ceux que le serveur recalcule (rapport, L49 §3)
    // `stepId` : le fichier porte le nom de l'étape, un second dépôt le remplace tant que l'étape n'existe pas.
    // Un serveur plus ancien l'ignore et choisit le nom : on utilise toujours le chemin qu'il rend.
    body: JSON.stringify({ workspaceId, demoId, html, url, security, stepId }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    path?: string;
    error?: string;
    security?: { blocked?: unknown };
  };
  // L'étape est déjà dans la base : la page est finie, rien n'a été touché
  if (res.status === 409 && body.error === 'STEP_EXISTS') return 'exists';
  if (!res.ok || !body.path) throw new Error(body.error ?? `HTTP ${res.status}`);
  const blocked = Array.isArray(body.security?.blocked) ? body.security.blocked.map(String) : [];
  return { path: body.path, blocked };
}

/**
 * Sandbox v2 : enregistrement vivant d'une page déjà déposée (même nom, .json). Rend null si le serveur le
 * refuse (espace qui l'interdit, taille) : la copie inerte reste, la page n'est simplement pas vivante.
 */
async function ingestLive(
  token: string,
  workspaceId: string,
  demoId: string,
  path: string,
  live: LiveSend,
): Promise<{ livePath: string; live: Json } | null> {
  try {
    const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/html-ingest`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ workspaceId, demoId, path, live }),
    });
    const body = (await res.json().catch(() => ({}))) as { livePath?: string; live?: Json };
    return res.ok && body.livePath && body.live ? { livePath: body.livePath, live: body.live } : null;
  } catch {
    return null;
  }
}

export async function sendHtml(
  pages: SendPage[],
  target: {
    workspaceId: string;
    title: string;
    kind: HtmlDemoKind;
    appendTo?: string;
    /** L64 §2 : dossier de la nouvelle démo. */
    folderId?: string | null;
    /** r013 : identifiant de la nouvelle démo, fixé au démarrage de la capture. */
    demoId?: string | null;
    /** Pages liées B : pages du site non ajoutées (décochées, en échec), pour le plan du Sandbox. */
    skipped?: Array<{ url: string; title: string; reason: 'unchecked' | '404' | 'timeout' }>;
  },
  onProgress: (done: number) => void,
): Promise<{ demoId: string; dropped: DroppedLink[]; stepIds: string[] }> {
  const { data: s } = await supabase.auth.getSession();
  const user = s.session?.user;
  if (!user || !s.session) throw new Error('Non connecté');
  const ordered = [...pages].sort((a, b) => a.order - b.order).filter((p) => !p.tooBig);
  // Envoi rejouable (lib/sendPlan.ts) : démo, étapes et rang fixés au premier essai, pages déjà arrivées sautées
  const orders = ordered.map((p) => p.order);
  let plan = await loadHtmlPlan(orders);
  const resumed = !!plan;
  if (!plan)
    plan = {
      pages: orders,
      demoId: target.appendTo ?? target.demoId ?? crypto.randomUUID(),
      newDemo: !target.appendTo,
      first: 0,
      // Identifiant fixé à la capture (r013), sinon tiré ici
      stepIds: Object.fromEntries(ordered.map((p) => [p.order, p.stepId ?? crypto.randomUUID()])),
      hotspots: Object.fromEntries(orders.map((o) => [o, crypto.randomUUID()])),
      files: {},
      done: [],
    };
  const stepIds = ordered.map((p) => plan.stepIds[p.order]!);
  // L60 : le nom de l'écran copié (son titre, son onglet), pas le libellé du clic qui le quitte ; jamais
  // deux étapes du même nom (lot B)
  const names = distinctNames(
    ordered.map((p, i) => ({
      name: p.heading || p.title || `Page ${i + 1}`,
      clickLabel: p.clickLabel,
      url: p.url,
    })),
  );
  const dropped: DroppedLink[] = [];
  let first = plan.first;
  // Ajout à une démo : elle doit encore exister, hors corbeille, avant tout dépôt de page
  if (target.appendTo) await assertDemoAlive(plan.demoId);
  if (target.appendTo && !resumed) {
    // EXT-CONNECT : pages ajoutées à la fin d'un Sandbox existant ; la base (RLS) vérifie le droit de le
    // modifier. Les liens restés sans page se relient d'eux-mêmes par l'adresse (réglage autoLink).
    const last = await supabase
      .from('steps')
      .select('position')
      .eq('demo_id', plan.demoId)
      .order('position', { ascending: false })
      .limit(1);
    if (last.error) throw last.error;
    first = (last.data?.[0]?.position ?? -1) + 1;
    plan.first = first;
  }
  await saveHtmlPlan(plan);
  if (plan.newDemo) {
    const insertDemo = (skipped: typeof target.skipped) =>
      supabase
        .from('demos')
        .insert({
          // Identifiant fixé au premier essai : un second essai retrouve la même démo
          id: plan.demoId,
          workspace_id: target.workspaceId,
          folder_id: target.folderId ?? null,
          title: target.title.slice(0, 160),
          created_by: user.id,
          kind: target.kind,
          sandbox:
            target.kind === 'sandbox'
              ? ({
                  start: stepIds[0],
                  autoLink: true,
                  unlinked: 'toast',
                  guide: false,
                  keyPages: [],
                  ...(skipped?.length ? { skipped: skipped.slice(0, 200) } : {}),
                  // Sandbox v2 (décision du chef) : autorisé par défaut, dès qu'une page vivante est envoyée
                  ...(ordered.some((p) => p.liveSend) ? { live: true } : {}),
                } as Json)
              : null,
        })
        .select('id')
        .single();
    let demo = await insertDemo(target.skipped);
    // Base pas encore à jour (elle refuse la liste des pages non ajoutées) : la démo part quand même, sans la liste
    if (target.skipped?.length && sandboxRefused(demo.error)) demo = await insertDemo(undefined);
    if (demo.error && !rowExists(demo.error)) throw demo.error;
    // La base fait foi sur l'identifiant de la démo créée
    if (demo.data?.id) plan.demoId = demo.data.id;
    plan.newDemo = false;
    await saveHtmlPlan(plan);
  }
  const demoId = plan.demoId;
  const dropLinks = (p: SendPage, blocked: string[]) => {
    for (const l of p.keepLinks ?? []) {
      if (!blocked.includes(l.href)) continue;
      let host = '';
      try {
        host = new URL(l.href).host;
      } catch {
        /* adresse illisible */
      }
      dropped.push({ label: l.label, host });
    }
  };
  // Étapes déjà dans la base (essai précédent). On LIT avant d'insérer : sur un espace à sa limite d'étapes,
  // renvoyer une étape déjà présente serait refusé pour la limite, pas reconnu comme un doublon.
  const present = new Set<string>();
  {
    const got = await supabase.from('steps').select('id').eq('demo_id', demoId).in('id', stepIds);
    if (got.error) throw got.error;
    // Reconnue à son identifiant : seules les étapes de cet envoi comptent
    for (const r of got.data ?? []) if (stepIds.includes(r.id)) present.add(r.id);
  }
  /** Bulle de la page (démo guidée), à identifiant fixe : aucun essai ne peut en créer une seconde. */
  const putHotspot = async (i: number, p: SendPage) => {
    if (!p.clickSel || target.kind !== 'guided') return;
    const hot = await supabase.from('hotspots').insert({
      id: (plan.hotspots[p.order] ??= crypto.randomUUID()),
      step_id: stepIds[i]!,
      demo_id: demoId,
      workspace_id: target.workspaceId,
      // 0.4.30 (spec bulle-a-placer-0430) : cible cachée sur l'écran copié : le texte de la bulle est gardé, sans
      // sélecteur (elle se recollerait à l'élément caché) ni position ; l'étape porte le marqueur
      ...(p.clickAnchor ? NEUTRAL_RECT : { sel: p.clickSel.slice(0, 500), ...(p.clickRect ?? NEUTRAL_RECT) }),
      title: defaultHotspotTitle(p.clickLabel ?? '', 'fr', p.clickTyped, p.clickTypedKind, p.clickKind),
    });
    if (hot.error && !rowExists(hot.error)) throw hot.error;
  };
  const finish = async (i: number, p: SendPage) => {
    plan.done.push(p.order);
    await saveHtmlPlan(plan);
    onProgress(i + 1);
  };
  // La préparation est finie : l'envoi de la première page commence (0 page arrivée)
  onProgress(0);
  for (const [i, p] of ordered.entries()) {
    // Page déjà arrivée à un essai précédent : rien à refaire (ses liens refusés restent dits à la fin)
    if (plan.done.includes(p.order)) {
      dropLinks(p, plan.files[p.order]?.blocked ?? []);
      onProgress(i + 1);
      continue;
    }
    // Étape déjà dans la base : la page est finie, il ne reste au plus que sa bulle
    if (present.has(stepIds[i]!)) {
      dropLinks(p, plan.files[p.order]?.blocked ?? []);
      await putHotspot(i, p);
      await finish(i, p);
      continue;
    }
    // Fichier déjà déposé à un essai précédent : on le reprend, la page n'est pas déposée deux fois
    // (sauf si son contenu a changé entre-temps : une donnée masquée depuis doit l'être dans le fichier)
    const sig = contentSig(p.html + JSON.stringify(p.liveSend ?? null));
    let file = plan.files[p.order];
    if (!file || file.sig !== sig) {
      const sent = await ingest(
        s.session.access_token,
        target.workspaceId,
        demoId,
        p.html,
        safePageUrl(p.url),
        p.security,
        stepIds[i]!,
      );
      // Le serveur dit que l'étape existe déjà (insérée entre la lecture et maintenant) : page finie
      if (sent === 'exists') {
        await putHotspot(i, p);
        await finish(i, p);
        continue;
      }
      const { path, blocked } = sent;
      // D16 : enregistrement vivant pour toute capture HTML, démo guidée comprise
      const live = p.liveSend
        ? await ingestLive(s.session.access_token, target.workspaceId, demoId, path, {
            ...p.liveSend,
            url: safePageUrl(p.liveSend.url),
          })
        : null;
      file = { sig, path, blocked, live };
      plan.files[p.order] = file;
      await saveHtmlPlan(plan);
    }
    const { path, blocked } = file;
    const live = file.live as { livePath: string; live: Json } | null;
    const ops: HtmlOp[] = [];
    const next = stepIds[i + 1];
    // Page vivante : ses vrais liens mènent aux pages capturées (par leur adresse), le clic capturé ne devient
    // pas un lien. Sauf si la page suivante a la même adresse (onglet ou menu ouvert sans navigation) : le
    // lecteur ne la trouverait pas par son adresse, le clic capturé reste le seul chemin vers elle (D16)
    const sameAddress = !!ordered[i + 1] && normUrl(ordered[i + 1]!.url) === normUrl(p.url);
    if (p.clickSel && next && target.kind === 'sandbox' && (!live || sameAddress))
      ops.push({ id: `l${i + 1}`, sel: p.clickSel, op: 'link', value: next, scope: 'step' });
    // Liens externes gardés : réactivés par une opération « extlink » (le lecteur affiche d'abord
    // « Vous quittez la démo »). Une adresse que le serveur a signalée reste désactivée.
    dropLinks(p, blocked);
    for (const [k, l] of (p.keepLinks ?? []).entries())
      if (!blocked.includes(l.href))
        ops.push({ id: `x${i + 1}-${k + 1}`, sel: l.sel, op: 'extlink', value: l.href, scope: 'step' });
    const insert = (skip: SendPage['liveSkip'], email: boolean) =>
      supabase.from('steps').insert({
        id: stepIds[i],
        demo_id: demoId,
        workspace_id: target.workspaceId,
        position: first + i,
        kind: 'html',
        title: names[i]!.slice(0, 200),
        page_url: safePageUrl(p.url).slice(0, 2000),
        // Lot B (recette UX §3.4) : adresse du cadre préremplie (domaine et chemin), modifiable dans l'éditeur
        options: {
          address: displayAddress(p.url),
          ...(target.kind === 'guided' && p.clickSel ? anchorOptions(p.clickAnchor) : {}),
        } as NonNullable<Json>,
        html_path: path,
        html_live_path: live?.livePath ?? null,
        html_ops: ops as unknown as NonNullable<Json>,
        html_meta: {
          title: p.title.slice(0, 200),
          url: safePageUrl(p.url).slice(0, 2000),
          bytes: p.bytes,
          viewport: p.viewport,
          // 0.4.31 : hauteur de défilement de la page à la copie, seulement si elle n'était pas en haut
          ...(p.scroll ? { scroll: p.scroll } : {}),
          // Seulement les liens à la forme de la base (lib/htmlSendContract.ts) : un lien hors forme refusait l'étape
          links: metaLinks(p.links, email),
          blurred: p.blurred,
          canvases: p.canvases,
          ...(live ? { live: live.live } : {}),
          // Dit seulement que la page n'a pas d'enregistrement vivant, et pourquoi : jamais la valeur ni son fichier
          ...(skip ? { liveSkip: skip } : {}),
        } as unknown as NonNullable<Json>,
      });
    // Les liens e-mail partent avec l'étape (le plan les compte parmi les liens ignorés)
    const email = hasEmailLink(p.links);
    let ins = await insert(p.liveSkip, email);
    // Base qui ne connaît pas les liens e-mail (elle refuse l'étape) : la page part quand même, sans eux
    if (email && markRefused(ins.error)) ins = await insert(p.liveSkip, false);
    // Base pas encore à jour (elle refuse la marque) : la page part quand même, en copie fixe, sans la marque
    if (p.liveSkip && markRefused(ins.error)) ins = await insert(undefined, false);
    // Second filet : étape insérée entre la lecture et maintenant (doublon reconnu par la base)
    if (ins.error && !rowExists(ins.error)) throw ins.error;
    await putHotspot(i, p);
    await finish(i, p);
  }
  await clearHtmlPlan();
  return { demoId, dropped, stepIds };
}
