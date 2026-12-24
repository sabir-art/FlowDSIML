import { safePageUrl } from './safeUrl';
import type { Json } from '@flowdsiml/supabase-types';
import { displayAddress, type HtmlOp } from '@flowdsiml/core';
import { supabase } from './supabase';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import type { PendingHtmlPage } from './htmlStore';
import { defaultHotspotTitle } from './geometry';
import { distinctNames } from './stepNames';
import { normUrl } from './linkedPages';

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
  responses: Array<{ method: 'GET'; url: string; status: number; type: string; body: string }>;
}
/** Page à envoyer, avec les liens externes que la personne garde (EXT-02 §2.3). */
export type SendPage = PendingHtmlPage & {
  keepLinks?: Array<{ sel: string; href: string; label: string }>;
  /** Sandbox v2 : enregistrement vivant de la page. */
  liveSend?: LiveSend;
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
): Promise<{ path: string; blocked: string[] }> {
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/html-ingest`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
      'content-type': 'application/json',
    },
    // L49 : l'adresse de la page (celle de html_meta.url) sert au réglage « Captures HTML » de l'espace ;
    // les compteurs de la page d'origine complètent ceux que le serveur recalcule (rapport, L49 §3)
    body: JSON.stringify({ workspaceId, demoId, html, url, security }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    path?: string;
    error?: string;
    security?: { blocked?: unknown };
  };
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
    /** Pages liées B : pages du site non ajoutées (décochées, en échec), pour le plan du Sandbox. */
    skipped?: Array<{ url: string; title: string; reason: 'unchecked' | '404' | 'timeout' }>;
  },
  onProgress: (done: number) => void,
): Promise<{ demoId: string; dropped: DroppedLink[]; stepIds: string[] }> {
  const { data: s } = await supabase.auth.getSession();
  const user = s.session?.user;
  if (!user || !s.session) throw new Error('Non connecté');
  const ordered = [...pages].sort((a, b) => a.order - b.order).filter((p) => !p.tooBig);
  const stepIds = ordered.map(() => crypto.randomUUID());
  // L60 : le nom de l'écran copié (son titre, son onglet), pas le libellé du clic qui le quitte ; jamais
  // deux étapes du même nom (lot B)
  const names = distinctNames(
    ordered.map((p, i) => ({ name: p.heading || p.title || `Page ${i + 1}`, clickLabel: p.clickLabel })),
  );
  const dropped: DroppedLink[] = [];
  let demoId: string;
  let first = 0;
  if (target.appendTo) {
    // EXT-CONNECT : pages ajoutées à la fin d'un Sandbox existant ; la base (RLS) vérifie le droit de le
    // modifier. Les liens restés sans page se relient d'eux-mêmes par l'adresse (réglage autoLink).
    demoId = target.appendTo;
    const last = await supabase
      .from('steps')
      .select('position')
      .eq('demo_id', demoId)
      .order('position', { ascending: false })
      .limit(1);
    if (last.error) throw last.error;
    first = (last.data?.[0]?.position ?? -1) + 1;
  } else {
    const demo = await supabase
      .from('demos')
      .insert({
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
                ...(target.skipped?.length ? { skipped: target.skipped.slice(0, 200) } : {}),
                // Sandbox v2 (décision du chef) : autorisé par défaut, dès qu'une page vivante est envoyée
                ...(ordered.some((p) => p.liveSend) ? { live: true } : {}),
              } as Json)
            : null,
      })
      .select('id')
      .single();
    if (demo.error) throw demo.error;
    demoId = demo.data.id;
  }
  for (const [i, p] of ordered.entries()) {
    const { path, blocked } = await ingest(
      s.session.access_token,
      target.workspaceId,
      demoId,
      p.html,
      safePageUrl(p.url),
      p.security,
    );
    // D16 : enregistrement vivant pour toute capture HTML, démo guidée comprise
    const live = p.liveSend
      ? await ingestLive(s.session.access_token, target.workspaceId, demoId, path, {
          ...p.liveSend,
          url: safePageUrl(p.liveSend.url),
        })
      : null;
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
    for (const [k, l] of (p.keepLinks ?? []).entries()) {
      if (blocked.includes(l.href)) {
        let host = '';
        try {
          host = new URL(l.href).host;
        } catch {
          /* adresse illisible */
        }
        dropped.push({ label: l.label, host });
      } else ops.push({ id: `x${i + 1}-${k + 1}`, sel: l.sel, op: 'extlink', value: l.href, scope: 'step' });
    }
    const ins = await supabase.from('steps').insert({
      id: stepIds[i],
      demo_id: demoId,
      workspace_id: target.workspaceId,
      position: first + i,
      kind: 'html',
      title: names[i]!.slice(0, 200),
      page_url: safePageUrl(p.url).slice(0, 2000),
      // Lot B (recette UX §3.4) : adresse du cadre préremplie (domaine et chemin), modifiable dans l'éditeur
      options: { address: displayAddress(p.url) } as NonNullable<Json>,
      html_path: path,
      html_live_path: live?.livePath ?? null,
      html_ops: ops as unknown as NonNullable<Json>,
      html_meta: {
        title: p.title,
        url: safePageUrl(p.url),
        bytes: p.bytes,
        viewport: p.viewport,
        links: p.links.slice(0, 300),
        blurred: p.blurred,
        canvases: p.canvases,
        ...(live ? { live: live.live } : {}),
      } as unknown as NonNullable<Json>,
    });
    if (ins.error) throw ins.error;
    if (p.clickSel && target.kind === 'guided') {
      const hot = await supabase.from('hotspots').insert({
        step_id: stepIds[i]!,
        demo_id: demoId,
        workspace_id: target.workspaceId,
        sel: p.clickSel.slice(0, 500),
        ...(p.clickRect ?? { x: 0.5, y: 0.5, w: 0.02, h: 0.02 }),
        title: defaultHotspotTitle(p.clickLabel ?? '', 'fr', p.clickTyped, p.clickTypedKind, p.clickKind),
      });
      if (hot.error) throw hot.error;
    }
    onProgress(i + 1);
  }
  return { demoId, dropped, stepIds };
}
