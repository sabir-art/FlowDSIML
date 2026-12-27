import { NEUTRAL_RECT, anchorOptions, captureAnchorWhy } from './anchor';
import { safePageUrl } from './safeUrl';
import type { Json } from '@flowdsiml/supabase-types';
import { supabase } from './supabase';
import { burnBlurs } from './burn';
import { defaultHotspotTitle, hotspotRect } from './geometry';
import type { PendingCapture } from './pending';
import type { FillTarget } from './messages';
import { intoCrop } from './frame';
import { fullHeight, fullPageBlurs } from './fullpage';
import { prepareTargets } from '@/lib/targets';
import { assertDemoAlive } from './demoAlive';
import { clearPlan, isUuid, loadPlan, rowExists, savePlan, type SendPlan } from './sendPlan';

/**
 * Envoi après vérification (spec f1-formation §1) : crée la démo, puis pour chaque capture floute
 * les pixels des zones cochées, envoie le WebP et insère l'étape et son hotspot. Seuls le type et la
 * boîte des détections sont envoyés (element_meta.pii), jamais le texte ni l'extrait.
 * L26-04 : capture guidée (target.fill) : pas de nouvelle démo ; les captures remplissent dans l'ordre
 * les étapes « À capturer » (titre et texte de bulle gardés), les suivantes s'ajoutent à la fin.
 *
 * L'envoi est REJOUABLE (lib/sendPlan.ts) : après une coupure, un second essai reprend là où le premier
 * s'est arrêté. La démo, le rang de départ et l'étape de chaque capture sont fixés au premier essai ;
 * une étape déjà dans la base est finie, on ne la renvoie pas. Ni seconde démo, ni étape en double.
 * Tant que l'étape n'est pas dans la base, son image est REMPLACÉE à chaque essai : un flou ajouté entre
 * deux essais doit être dans l'image envoyée, jamais l'ancienne, moins floutée.
 */
export async function sendCaptures(
  captures: PendingCapture[],
  target: {
    workspaceId: string;
    title: string;
    device?: 'desktop' | 'mobile';
    viewport?: { w: number; h: number } | null;
    fill?: FillTarget | null;
    /** EXT-02 §8 : ajout à une démo existante (les étapes vont à la fin ; l'éditeur les place). */
    appendTo?: string | null;
    /** L64 §2 : dossier de la nouvelle démo (null : Toutes les démos). */
    folderId?: string | null;
    /** r013 : identifiant de la nouvelle démo, fixé au démarrage de la capture. */
    demoId?: string | null;
  },
  onProgress: (done: number) => void,
  /** Identifiants des étapes créées, dans l'ordre (rempli par l'envoi). */
  created: string[] = [],
): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Non connecté');
  let plan = await loadPlan(captures.map((c) => c.id));
  if (!plan) plan = await firstPlan(captures, target);
  await savePlan(plan);
  // Ajout à une démo : elle doit encore exister, hors corbeille, avant tout dépôt d'image
  if (!plan.newDemo) await assertDemoAlive(plan.demoId);
  if (plan.newDemo) {
    const demo = await supabase
      .from('demos')
      .insert({
        // Identifiant fixé au premier essai : un second essai retrouve la même démo
        id: plan.demoId,
        workspace_id: target.workspaceId,
        title: target.title.slice(0, 160),
        created_by: auth.user.id,
        folder_id: target.folderId ?? null,
        // F7 : démo mobile (cadre téléphone dans le lecteur)
        device: target.device ?? 'desktop',
        viewport: (target.viewport ?? null) as Json,
      })
      .select('id')
      .single();
    if (demo.error && !rowExists(demo.error)) throw demo.error;
    // La base fait foi sur l'identifiant de la démo créée
    if (demo.data?.id && demo.data.id !== plan.demoId) {
      plan.demoId = demo.data.id;
      await savePlan(plan);
    }
    // Créée : les essais suivants ne la recréent pas
    plan.newDemo = false;
    await savePlan(plan);
  }
  const demoId = plan.demoId;
  const slotCount = captures.filter((c) => plan.slots[c.id]).length;
  const base = plan.base;
  // Étapes déjà dans la base (essai précédent). On LIT avant d'insérer : sur un espace à sa limite d'étapes,
  // renvoyer une étape déjà présente serait refusé pour la limite, pas reconnu comme un doublon.
  const mine = captures.filter((c) => !plan.slots[c.id]).map((c) => stepIdOf(c.id));
  const present = new Set<string>();
  if (mine.length) {
    const got = await supabase.from('steps').select('id').eq('demo_id', demoId).in('id', mine);
    if (got.error) throw got.error;
    // Reconnue à son identifiant : seules les étapes de cet envoi comptent
    for (const r of got.data ?? []) if (mine.includes(r.id)) present.add(r.id);
  }

  for (const [position, c] of captures.entries()) {
    // Déjà arrivée à un essai précédent : rien à refaire
    if (plan.done.includes(c.id)) {
      if (!plan.slots[c.id]) created.push(stepIdOf(c.id));
      onProgress(position + 1);
      continue;
    }
    const slot = plan.slots[c.id];
    // L'identifiant de l'étape est celui de la capture, fixé au clic : il ne change pas d'un essai à l'autre
    const stepId = slot?.id ?? stepIdOf(c.id);
    // La bulle a elle aussi un identifiant fixe : un essai suivant ne peut pas en créer une seconde
    const hotspotId = (plan.hotspots[c.id] ??= crypto.randomUUID());
    await savePlan(plan);
    // Étape déjà dans la base : elle est finie (image comprise), il ne reste au plus que sa bulle
    const stepExists = !slot && present.has(stepId);
    if (stepExists) {
      const whole0 = hotspotRect(c.click, c.element, c.viewport);
      // 0.4.30 : cible cachée, la bulle est à placer (même règle que plus bas ; l'étape porte déjà le marqueur)
      const why0 = captureAnchorWhy({ ...c, crop: c.frame?.crop ?? null });
      const hot0 = await supabase.from('hotspots').insert({
        id: hotspotId,
        step_id: stepId,
        demo_id: demoId,
        workspace_id: target.workspaceId,
        ...(why0 ? NEUTRAL_RECT : (intoCrop(whole0, c.frame?.crop ?? null) ?? whole0)),
        title: c.ai?.title ?? defaultHotspotTitle(c.label, 'fr', undefined, undefined, c.kind),
        ...(c.ai ? { body: c.ai.text } : {}),
      });
      if (hot0.error && !rowExists(hot0.error)) throw hot0.error;
      created.push(stepId);
      await arrived(plan, c.id);
      onProgress(position + 1);
      continue;
    }
    const { blob, width, height } = await burnBlurs(
      c.image,
      c.zones.filter((z) => z.blur).map((z) => z.rect),
    );
    // Étape remplie : nom de fichier nouveau (pas d'écrasement d'une image d'exemple partagée), choisi une fois
    const path = slot ? slot.path : `${target.workspaceId}/${demoId}/${stepId}.webp`;
    // Remplacée si un essai précédent l'avait déjà déposée : les flous sont ceux d'aujourd'hui
    const up = await supabase.storage
      .from('captures')
      .upload(path, blob, { contentType: 'image/webp', upsert: true });
    // Refus du stockage : l'écran dit de quelle étape il s'agit et son poids (D5, étape trop lourde)
    if (up.error) throw Object.assign(up.error, { step: position + 1, bytes: blob.size });
    // L25-01 : page entière (animation de défilement), floutée par défaut sur tout le document
    let fullPage: Record<string, unknown> | null = null;
    if (c.full) {
      const f = await burnBlurs(c.full.image, fullPageBlurs(c.full.zones, c.zones, c.viewport, c.full.page));
      const fpath = `${target.workspaceId}/${demoId}/${stepId}-page.webp`;
      const fu = await supabase.storage
        .from('captures')
        .upload(fpath, f.blob, { contentType: 'image/webp', upsert: true });
      if (fu.error) throw Object.assign(fu.error, { step: position + 1, bytes: f.blob.size });
      const scale = f.height / fullHeight(c.full.page);
      fullPage = {
        path: fpath,
        width: f.width,
        height: f.height,
        // Position du viewport capturé dans l'image de la page (pixels de l'image)
        top: Math.round(c.full.page.scrollY * scale),
        viewportHeight: Math.round(c.viewport.height * scale),
      };
    }
    const options: Record<string, unknown> = {};
    // L64 §3 : texte rédigé par l'IA pendant la capture : « Généré par IA, à vérifier » dans l'éditeur
    if (c.ai) options.aiText = true;
    if (c.tab) options.tab = c.tab;
    if (fullPage) options.fullPage = fullPage;
    // EXT-02 §5 : cadre gardé, en recadrage non destructif (l'image envoyée reste entière)
    const crop = c.frame?.crop ?? null;
    if (crop) options.crop = crop;
    const elementMeta = JSON.parse(
      JSON.stringify({
        selector: c.selector,
        tag: c.tag,
        label: c.label,
        element: c.element,
        viewport: c.viewport,
        dpr: c.dpr,
        click: c.click,
        pii: c.zones.map((z) => ({ type: z.type, rect: z.rect, blurred: z.blur, manual: !!z.manual })),
        // AGENT-01 : éléments désignables, jamais sous un flou ni avec une donnée personnelle
        targets: prepareTargets(
          c.targets,
          c.viewport,
          c.zones.filter((z) => z.blur).map((z) => z.rect),
        ),
      }),
    ) as NonNullable<Json>;
    // Le hotspot est relatif au cadre recadré (L25-02)
    const whole = hotspotRect(c.click, c.element, c.viewport);
    // 0.4.30 (spec bulle-a-placer-0430) : cible cachée au clic, ou hors du cadre gardé : l'étape et le texte de la
    // bulle sont gardés, sans position. Le marqueur va dans les options de l'étape ; l'auteur placera la bulle
    const why = captureAnchorWhy({ ...c, crop });
    Object.assign(options, anchorOptions(why));
    const rect = why ? NEUTRAL_RECT : (intoCrop(whole, crop) ?? whole);
    if (slot) {
      // Étape du modèle : image et page posées, titre, textes et réglages gardés
      const upd = await supabase
        .from('steps')
        .update({
          image_path: path,
          image_width: width,
          image_height: height,
          page_url: safePageUrl(c.url).slice(0, 2000),
          page_title: c.title.slice(0, 300),
          blurs: [] as unknown as NonNullable<Json>,
          // Une étape du modèle déjà marquée « bulle à placer » ne le reste que si cette capture l'est aussi
          options: { ...unanchored(slot.options), ...options } as NonNullable<Json>,
          element_meta: elementMeta,
          to_capture: false,
        })
        .eq('id', stepId);
      if (upd.error) throw upd.error;
      const first = await supabase
        .from('hotspots')
        .select('id')
        .eq('step_id', stepId)
        .order('position')
        .limit(1);
      if (first.error) throw first.error;
      const hot = first.data?.[0]
        ? await supabase.from('hotspots').update(rect).eq('id', first.data[0].id)
        : await supabase.from('hotspots').insert({
            step_id: stepId,
            demo_id: demoId,
            workspace_id: target.workspaceId,
            ...rect,
            title: defaultHotspotTitle(c.label, 'fr', undefined, undefined, c.kind),
          });
      if (hot.error) throw hot.error;
      await arrived(plan, c.id);
      onProgress(position + 1);
      continue;
    }
    const ins = await supabase.from('steps').insert({
      id: stepId,
      demo_id: demoId,
      workspace_id: target.workspaceId,
      position: base + position - slotCount,
      kind: 'image',
      image_path: path,
      image_width: width,
      image_height: height,
      title: (c.ai?.title ?? c.title).slice(0, 200),
      page_url: safePageUrl(c.url).slice(0, 2000),
      page_title: c.title.slice(0, 300),
      // Flous incrustés dans l'image : pas de calque à rejouer dans le player
      blurs: [] as unknown as NonNullable<Json>,
      ...(Object.keys(options).length ? { options: options as NonNullable<Json> } : {}),
      element_meta: elementMeta,
    });
    // Second filet : étape insérée entre la lecture et maintenant (doublon reconnu par la base)
    if (ins.error && !rowExists(ins.error)) throw ins.error;
    created.push(stepId);
    const hot = await supabase.from('hotspots').insert({
      id: hotspotId,
      step_id: stepId,
      demo_id: demoId,
      workspace_id: target.workspaceId,
      ...rect,
      title: c.ai?.title ?? defaultHotspotTitle(c.label, 'fr', undefined, undefined, c.kind),
      ...(c.ai ? { body: c.ai.text } : {}),
    });
    if (hot.error && !rowExists(hot.error)) throw hot.error;
    await arrived(plan, c.id);
    onProgress(position + 1);
  }
  await clearPlan();
  return demoId;
}

/** Options d'une étape sans le marqueur « bulle à placer ». */
function unanchored(options: Record<string, unknown>): Record<string, unknown> {
  const { anchor: _anchor, anchorWhy: _why, ...rest } = options;
  return rest;
}

/** Identifiant d'étape d'une capture : le sien s'il a la forme d'un UUID (c'est le cas depuis toujours). */
function stepIdOf(captureId: string): string {
  return isUuid(captureId) ? captureId : crypto.randomUUID();
}

/** Capture arrivée (étape et bulle) : notée dans le plan, un essai suivant passe à la suivante. */
async function arrived(plan: SendPlan, captureId: string): Promise<void> {
  if (!plan.done.includes(captureId)) plan.done.push(captureId);
  await savePlan(plan);
}

/**
 * Premier essai : ce qui ne doit plus changer ensuite. Démo (existante ou à créer), rang de départ, et en
 * capture guidée (L26-04) l'étape « À capturer » que remplit chaque capture, dans l'ordre.
 */
async function firstPlan(
  captures: PendingCapture[],
  target: {
    workspaceId: string;
    fill?: FillTarget | null;
    appendTo?: string | null;
    demoId?: string | null;
  },
): Promise<SendPlan> {
  const plan: SendPlan = {
    captures: captures.map((c) => c.id),
    demoId: '',
    newDemo: false,
    base: 0,
    slots: {},
    hotspots: Object.fromEntries(captures.map((c) => [c.id, crypto.randomUUID()])),
    done: [],
  };
  const lastPosition = async (demoId: string) => {
    const last = await supabase
      .from('steps')
      .select('position')
      .eq('demo_id', demoId)
      .order('position', { ascending: false })
      .limit(1);
    if (last.error) throw last.error;
    return (last.data?.[0]?.position ?? -1) + 1;
  };
  if (target.fill) {
    plan.demoId = target.fill.demoId;
    const ids = target.fill.steps.map((s) => s.id);
    const open = await supabase
      .from('steps')
      .select('id, options')
      .in('id', ids)
      .eq('to_capture', true)
      .is('image_path', null);
    if (open.error) throw open.error;
    const byId = new Map((open.data ?? []).map((r) => [r.id, r]));
    // Étapes encore « À capturer », dans l'ordre : la i-ème capture remplit la i-ème
    const slots = ids.flatMap((id) => {
      const r = byId.get(id);
      return r ? [{ id, options: (r.options ?? {}) as Record<string, unknown> }] : [];
    });
    captures.forEach((c, i) => {
      const slot = slots[i];
      if (slot)
        plan.slots[c.id] = {
          ...slot,
          path: `${target.workspaceId}/${plan.demoId}/${slot.id}-${crypto.randomUUID().slice(0, 8)}.webp`,
        };
    });
    plan.base = await lastPosition(plan.demoId);
  } else if (target.appendTo) {
    plan.demoId = target.appendTo;
    plan.base = await lastPosition(plan.demoId);
  } else {
    // Identifiant fixé au démarrage de la capture (r013), sinon tiré ici
    plan.demoId = target.demoId ?? crypto.randomUUID();
    plan.newDemo = true;
  }
  return plan;
}
