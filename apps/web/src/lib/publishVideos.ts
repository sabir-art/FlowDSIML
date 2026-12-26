import { cutWebm, endCuts, keyFrames, plainMedia, type Span } from '@flowdsiml/core';
import type { Json } from '@flowdsiml/supabase-types';
import { supabase } from './supabase';

/**
 * Vidéos d'une démo à la publication, sans réencodage (packages/core, videoFile.ts) :
 *  - vidéo enregistrée : le contenu de ses coupes n'est plus dans le fichier publié. Une coupe finit sur l'image complète
 *    suivante ; cette fin est notée dans l'étape (`end`) avant publish_demo, qui la met dans le manifeste ;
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
}
type Cut = Span & { end?: number };
interface Job {
  imported: boolean;
  cuts: Span[];
}
export interface VideoFiles {
  /** Chemin d'origine → nom à jour du fichier publié ; null : copié tel quel. */
  nameOf: (from: string, to: string) => string | null;
  /** Fichier à publier. */
  fileOf: (from: string) => Promise<Blob>;
}

/** Vidéo faite par l'extension : ses coupes peuvent être retirées du fichier. */
export const isRecorded = (s: { video_path: string | null; element_meta: unknown }) =>
  /\.webm$/.test(s.video_path ?? '') && !(s.element_meta as { imported?: boolean } | null)?.imported;

const cutsOf = (video: Json | null): Cut[] => {
  const c = (video as { cuts?: unknown } | null)?.cuts;
  return Array.isArray(c) ? (c as Cut[]) : [];
};
async function read(path: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from('videos').download(path);
  if (error) throw error;
  return new Uint8Array(await data.arrayBuffer());
}

/** Nom publié : « -c1 », suivi d'une empreinte des coupes s'il y en a. */
export async function videoName(url: string, cuts: readonly Span[]): Promise<string> {
  const list = cuts.map((c) => `${c.from}-${c.to}`).join(',');
  const hash = list
    ? `-${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(list)))]
        .map((x) => x.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 12)}`
    : '';
  return url.replace(/\.(webm|mp4)$/, `-c1${hash}.$1`);
}

/** Avant publish_demo : fin réelle de chaque coupe, notée dans l'étape si elle manque ou a changé. */
export async function prepareVideos(demoId: string): Promise<VideoFiles> {
  const { data, error } = await supabase
    .from('steps')
    .select('id, video_path, webcam_path, video_duration_ms, video, element_meta')
    .eq('demo_id', demoId)
    .eq('kind', 'video');
  if (error) throw error;
  const jobs = new Map<string, Job>();
  const files = new Map<string, Uint8Array>();
  const names = new Map<string, string>();
  for (const s of (data ?? []) as VideoStep[]) {
    if (!s.video_path) continue;
    let cuts: Cut[] = cutsOf(s.video);
    const recorded = isRecorded(s);
    if (recorded && !cuts.length) continue;
    if (recorded) {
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
    const name = await videoName('.webm', job.cuts);
    for (const path of [s.video_path, s.webcam_path])
      if (path) {
        jobs.set(path, job);
        names.set(path, name.slice(0, -'.webm'.length));
      }
  }
  return {
    nameOf: (from, to) => {
      const suffix = names.get(from);
      return suffix ? to.replace(/\.(webm|mp4)$/, `${suffix}.$1`) : null;
    },
    fileOf: async (from) => {
      const job = jobs.get(from);
      const bytes = files.get(from) ?? (await read(from));
      const out = !job ? bytes : job.imported ? plainMedia(bytes) : cutWebm(plainMedia(bytes), job.cuts);
      return new Blob([out as BlobPart], { type: /\.mp4$/.test(from) ? 'video/mp4' : 'video/webm' });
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
