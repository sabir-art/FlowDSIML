import { captureMark } from './captureMark';
import { sendFailure } from './errorText';
import {
  blobSig,
  clearVideoPlan,
  loadVideoPlan,
  rowExists,
  saveVideoPlan,
  type VideoSendPlan,
} from './sendPlan';
import { safePageUrl } from './safeUrl';
import { Upload } from 'tus-js-client';
import { browser } from 'wxt/browser';
import type { Json } from '@flowdsiml/supabase-types';
import { supabase } from './supabase';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { MAX_BYTES, pauseTitle, proposePauses } from './video';
import type { PendingVideo } from './videoStore';
import { CAM_LOOK_KEY, asCamLook } from './webcamLook';

/** Envoi par reprise (TUS) vers le stockage, par morceaux de 6 Mo (exigence de Supabase). */
function tusUpload(
  blob: Blob,
  bucket: string,
  path: string,
  token: string,
  onProgress: (sent: number, total: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const up = new Upload(blob, {
      endpoint: `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/upload/resumable`,
      retryDelays: [0, 1000, 3000, 5000],
      headers: { authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'x-upsert': 'false' },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: bucket, objectName: path, contentType: 'video/webm', cacheControl: '3600' },
      chunkSize: 6 * 1024 * 1024,
      onError: (e) => reject(e),
      onProgress: (sent, total) => onProgress(sent, total),
      onSuccess: () => resolve(),
    });
    up.start();
  });
}

/**
 * F7 : envoi après vérification. Crée la démo (desktop ou mobile), envoie la vidéo (TUS, bucket
 * videos, 50 Mo au plus), les images des repères (bucket captures), puis l'étape vidéo avec ses
 * pauses-étapes proposées (clics et marques). Renvoie l'id de la démo.
 *
 * L'envoi est REJOUABLE (lib/sendPlan.ts) : après une coupure, un second essai garde la même démo et la même
 * étape, et ne renvoie pas un fichier déjà déposé. Un fichier qui a changé entre deux essais (masque ajouté)
 * part sous un nouveau nom : jamais l'ancien, moins masqué.
 */
export async function sendVideo(
  v: PendingVideo,
  onProgress: (ratio: number) => void,
  /** L21-01 : durée réelle lue dans la vidéo ; images clés avec les zones floutées incrustées. */
  opts: {
    durationMs?: number;
    keptFrames?: Array<Blob | null>;
    /** Nombre de masques incrustés dans le fichier envoyé (repère d'envoi, lib/captureMark.ts). */
    burned?: number;
  } = {},
): Promise<string> {
  if (v.blob.size > MAX_BYTES || (v.webcam?.size ?? 0) > MAX_BYTES) throw new Error('TOO_BIG');
  const { data: s } = await supabase.auth.getSession();
  const user = s.session?.user;
  if (!user || !s.session) throw new Error('Non connecté');
  const plan: VideoSendPlan = (await loadVideoPlan()) ?? {
    demoId: crypto.randomUUID(),
    newDemo: true,
    stepId: crypto.randomUUID(),
    video: null,
    webcam: null,
    frames: {},
  };
  await saveVideoPlan(plan);
  if (plan.newDemo) {
    const demo = await supabase
      .from('demos')
      .insert({
        // Identifiant fixé au premier essai : un second essai retrouve la même démo
        id: plan.demoId,
        workspace_id: v.workspaceId,
        title: (v.title || 'Nouvelle démo').slice(0, 160),
        created_by: user.id,
        device: v.device,
        viewport: v.viewport as unknown as NonNullable<Json>,
      })
      .select('id')
      .single();
    if (demo.error && !rowExists(demo.error)) throw demo.error;
    // La base fait foi sur l'identifiant de la démo créée
    if (demo.data?.id) plan.demoId = demo.data.id;
    plan.newDemo = false;
    await saveVideoPlan(plan);
  }
  const demoId = plan.demoId;
  const stepId = plan.stepId;
  // Étape déjà dans la base (essai précédent) : l'envoi est fini. On lit avant d'insérer (limite du plan).
  const got = await supabase.from('steps').select('id').eq('id', stepId).limit(1);
  if (got.error) throw got.error;
  // (ligne reconnue à son identifiant, pas à sa seule présence dans la réponse)
  if (got.data?.some((r) => r.id === stepId)) {
    await clearVideoPlan();
    onProgress(1);
    return demoId;
  }
  // Fichier déposé une fois ; s'il a changé depuis (masque ajouté), il part sous un nouveau nom
  const place = async (kept: { sig: string; path: string } | null, blob: Blob, ext: string) => {
    const sig = await blobSig(blob);
    return kept && kept.sig === sig
      ? { file: kept, fresh: false }
      : { file: { sig, path: `${v.workspaceId}/${demoId}/${crypto.randomUUID()}.${ext}` }, fresh: true };
  };
  // VIDEO-ZOOM-01 §1 : la webcam à part suit la vidéo (même dossier, même bucket) ; progression au prorata
  const cam = v.webcam?.size ? v.webcam : null;
  const main = await place(plan.video, v.blob, 'webm');
  const side = cam ? await place(plan.webcam, cam, 'webm') : null;
  const videoPath = main.file.path;
  const camPath = side?.file.path ?? null;
  const total = v.blob.size + (cam?.size ?? 0);
  // §1b : position et taille choisies dans la barre pendant la capture (en bas à droite, Moyenne sinon)
  const look = cam ? asCamLook((await browser.storage.local.get(CAM_LOOK_KEY))[CAM_LOOK_KEY]) : null;
  if (main.fresh) {
    await tusUpload(v.blob, 'videos', videoPath, s.session.access_token, (a) =>
      onProgress((0.9 * a) / total),
    );
    // L'ancienne version (moins masquée) est retirée du stockage
    if (plan.video) await supabase.storage.from('videos').remove([plan.video.path]);
    plan.video = main.file;
    await saveVideoPlan(plan);
  }
  if (cam && camPath && side?.fresh) {
    await tusUpload(cam, 'videos', camPath, s.session.access_token, (a) =>
      onProgress((0.9 * (v.blob.size + a)) / total),
    );
    if (plan.webcam) await supabase.storage.from('videos').remove([plan.webcam.path]);
    plan.webcam = side.file;
    await saveVideoPlan(plan);
  }

  // Repères retenus (fusion à moins de 1,5 s) et leurs images
  const kept = proposePauses(v.marks, opts.durationMs ?? v.durationMs);
  const pauses: Array<{ id: string; t: number; title: string; body: string }> = [];
  const frames: Record<string, string> = {};
  for (const [i, m] of kept.entries()) {
    const id = `p-${i + 1}`;
    pauses.push({ id, t: Math.round(m.t), title: pauseTitle(m.label, i + 1), body: '' });
    const blob = opts.keptFrames?.[i] ?? v.frames[v.marks.indexOf(m)];
    if (blob && blob.size) {
      // Image déjà déposée et inchangée : gardée ; changée (zone floutée depuis) : nouveau nom
      const kept = await place(plan.frames[id] ?? null, blob, 'webp');
      if (!kept.fresh) frames[id] = kept.file.path;
      else {
        const up = await supabase.storage
          .from('captures')
          .upload(kept.file.path, blob, { contentType: 'image/webp' });
        if (!up.error) {
          frames[id] = kept.file.path;
          plan.frames[id] = kept.file;
          await saveVideoPlan(plan);
        }
      }
    }
    onProgress(0.9 + (0.08 * (i + 1)) / Math.max(1, kept.length));
  }
  // Repère d'envoi : version de l'extension et nombre de masques incrustés, deux nombres seulement
  const mark = captureMark(browser.runtime.getManifest().version, opts.burned ?? 0);
  const ins = await supabase.from('steps').insert({
    id: stepId,
    demo_id: demoId,
    workspace_id: v.workspaceId,
    position: 0,
    kind: 'video',
    ...(mark ? { element_meta: { capture: mark } as unknown as NonNullable<Json> } : {}),
    title: (v.title || 'Vidéo').slice(0, 200),
    page_url: safePageUrl(v.url).slice(0, 2000),
    video_path: videoPath,
    webcam_path: camPath,
    video_duration_ms: Math.max(1, Math.min(600000, Math.round(opts.durationMs ?? v.durationMs))),
    video: {
      pauses,
      frames,
      captions: [],
      hasVoice: v.hasVoice,
      // VIDEO-ZOOM-01 §2 : piste son (micro, ou son de l'onglet qui a sonné) ; enregistrement d'avant : la voix
      hasSound: v.hasSound ?? v.hasVoice,
      captionsDefault: false,
      autoplayMuted: true,
      // §1 : bulle affichée, au coin et à la taille choisis dans la barre (réglables dans l'éditeur)
      ...(camPath && look ? { webcam: { show: true, ...look } } : {}),
    } as unknown as NonNullable<Json>,
  });
  if (ins.error && !rowExists(ins.error)) {
    // Réseau coupé : la vidéo déposée est gardée, « Envoyer » reprendra à l'étape sans la renvoyer
    if (sendFailure(ins.error, '') !== '') throw ins.error;
    // Étape refusée (quota, fichier absent) : la vidéo déposée est retirée
    await supabase.storage.from('videos').remove(camPath ? [videoPath, camPath] : [videoPath]);
    plan.video = null;
    plan.webcam = null;
    await saveVideoPlan(plan);
    throw ins.error;
  }
  await clearVideoPlan();
  onProgress(1);
  return demoId;
}
