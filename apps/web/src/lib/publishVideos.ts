import { compactWebm, cutWebm, endCuts, keyFrames, plainMedia, type Span } from '@flowdsiml/core';
import type { Json } from '@flowdsiml/supabase-types';
import { hiddenStep } from './hiddenStep';
import { isRecorded } from './recordedVideo';
import { supabase } from './supabase';

/**
 * Vidéos d'une démo à la publication, sans réencodage (packages/core, videoFile.ts) :
 *  - vidéo enregistrée : le contenu de ses coupes n'est plus dans le fichier publié. Une coupe finit sur l'image complète
 *    suivante ; cette fin est notée dans l'étape (`end`) avant publish_demo, qui la met dans le manifeste.
 *    Avec ou sans coupe, le fichier est réécrit (compactWebm) : sans la place des coupes, avec sa durée et son index. Se
 *    déplacer dans la vidéo ne télécharge alors que ce qu'il montre ;
 *  - vidéo importée : seulement son image et son son. Ses coupes sont sautées à la lecture (docs/tech/dettes.md, 26/12).
 * Fichier publié sous un nom qui suit les coupes : republier met à jour. Même règle dans la base (manifest_bake_videos).
 */
interface VideoStep {
  id: string;
  video_path: string | null;
  webcam_path: string | null;
  video_duration_ms: number | null;
  video: Json | null;
  element_meta: Json | null;
  options: Json | null;
}
type Cut = Span & { end?: number };
interface Job {
  imported: boolean;
  cuts: Span[];
}
export interface VideoFiles {
  /** Chemin d'origine → nom à jour du fichier publié ; null : copié tel quel. */
  nameOf: (from: string, to: string) => string | null;
  /** Nom de la règle de coupe précédente : un fichier déjà en ligne sous ce nom est remplacé. */
  olderName: (from: string, to: string) => string | null;
  /** Fichier à publier ; `replaced` : celui qui remplace un ancien nom déjà en ligne. */
  fileOf: (from: string) => Promise<{ file: Blob; replaced: Blob }>;
}

const cutsOf = (video: Json | null): Cut[] => {
  const c = (video as { cuts?: unknown } | null)?.cuts;
  return Array.isArray(c) ? (c as Cut[]) : [];
};
async function read(path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from('videos').download(path);
  if (error) throw error;
  return new Uint8Array(await data.arrayBuffer());
}

/**
 * Règle de coupe (cutWebm) : change quand le fichier publié change pour les mêmes coupes, sinon republier garderait l'ancien.
 * Même valeur dans la base (private.video_published_name).
 */
const CUT_RULE = 'r3:';
/** Nom publié : « -c1 », suivi d'une empreinte de la règle et des coupes s'il y en a. */
export async function videoName(url: string, cuts: readonly Span[], rule = CUT_RULE): Promise<string> {
  const spans = cuts.map((c) => `${c.from}-${c.to}`).join(',');
  const list = spans && rule + spans;
  const hash = list
    ? `-${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(list)))]
        .map((x) => x.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 12)}`
    : '';
  return url.replace(/\.(webm|mp4)$/, `-c1${hash}.$1`);
}

/**
 * Contenu à publier. `replaced` garde la taille de l'original : il écrase un fichier déjà en ligne, peut-être en cours de
 * lecture. Le fichier allégé ne part que sous son nouveau nom, et seulement si sa relecture n'a trouvé aucun écart.
 */
export function publishedVideo(bytes: Uint8Array, job: Job | undefined) {
  if (!job) return { file: bytes, replaced: bytes };
  const plain = plainMedia(bytes);
  if (job.imported) return { file: plain, replaced: plain };
  const replaced = cutWebm(plain, job.cuts);
  const light = compactWebm(replaced);
  if (!light) console.error('Vidéo publiée sans être allégée : le fichier réécrit diffère de l’original');
  return { file: light ?? replaced, replaced };
}

/** Avant publish_demo : fin réelle de chaque coupe, notée dans l'étape si elle manque ou a changé. */
export async function prepareVideos(demoId: string): Promise<VideoFiles> {
  const { data, error } = await supabase
    .from('steps')
    .select('id, video_path, webcam_path, video_duration_ms, video, element_meta, options')
    .eq('demo_id', demoId)
    .eq('kind', 'video');
  if (error) throw error;
  const jobs = new Map<string, Job>();
  const files = new Map<string, Uint8Array>();
  const names = new Map<string, string>();
  const older = new Map<string, string>();
  for (const s of (data ?? []) as VideoStep[]) {
    if (!s.video_path || hiddenStep(s.options)) continue;
    let cuts: Cut[] = cutsOf(s.video);
    const recorded = isRecorded(s);
    if (recorded && cuts.length) {
      const bytes = await read(s.video_path);
      files.set(s.video_path, bytes);
      const ends = endCuts(cuts, keyFrames(bytes), s.video_duration_ms ?? 0);
      if (cuts.some((c, i) => c.end !== ends[i]!.to)) {
        cuts = cuts.map((c, i) => ({ from: c.from, to: c.to, end: ends[i]!.to }));
        const up = await supabase
          .from('steps')
          .update({ video: { ...(s.video as Record<string, Json>), cuts: cuts as unknown as Json } })
          .eq('id', s.id);
        if (up.error) throw up.error;
      }
    }
    const job = { imported: !recorded, cuts: cuts.map((c) => ({ from: c.from, to: c.end ?? c.to })) };
    const suffix = async (rule?: string) => (await videoName('.webm', job.cuts, rule)).slice(0, -5);
    const [name, before] = [await suffix(), await suffix('')];
    for (const path of [s.video_path, s.webcam_path])
      if (path) {
        jobs.set(path, job);
        names.set(path, name);
        if (before !== name) older.set(path, before);
      }
  }
  const named = (by: ReadonlyMap<string, string>) => (from: string, to: string) => {
    const suffix = by.get(from);
    return suffix ? to.replace(/\.(webm|mp4)$/, `${suffix}.$1`) : null;
  };
  return {
    nameOf: named(names),
    olderName: named(older),
    fileOf: async (from) => {
      const { file, replaced } = publishedVideo(files.get(from) ?? (await read(from)), jobs.get(from));
      const type = /\.mp4$/.test(from) ? 'video/mp4' : 'video/webm';
      const blob = (x: Uint8Array) => new Blob([x as BlobPart], { type });
      return { file: blob(file), replaced: blob(replaced) };
    },
  };
}

/** Étape publiée : vidéo et webcam sous leur nom à jour (`renamed` : nom d'origine → nom publié). */
export function bakeStepVideo<T extends { video?: { url: string; webcam?: { url: string } | null } | null }>(
  step: T,
  renamed: ReadonlyMap<string, string>,
): T {
  const v = step.video;
  if (!v) return step;
  const cam = v.webcam;
  return {
    ...step,
    video: {
      ...v,
      url: renamed.get(v.url) ?? v.url,
      ...(cam ? { webcam: { ...cam, url: renamed.get(cam.url) ?? cam.url } } : {}),
    },
  };
}
