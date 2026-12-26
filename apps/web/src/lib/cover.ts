/**
 * r108 §2 : vignette choisie d'une démo (demos.cover_path).
 * La vignette est un fichier à part du bucket captures, copié au moment du choix : supprimer ou modifier
 * l'étape ensuite ne la casse pas. Elle est faite comme l'image publiée de l'étape (images ajoutées, masques
 * incrustés dans les pixels, recadrage découpé), pour ne jamais publier en vignette une zone masquée.
 * Nom : « <espace>/<démo>/cover-<étape>-<aléa>.webp » ; la publication la reprend (migration 20261224110000).
 */
import { asCrop } from '@flowdsiml/player-core';
import type { Mask } from '@flowdsiml/manifest';
import { burnStep, type BurnLayer } from './publish';
import { supabase } from './supabase';

type Frame = { x: number; y: number; w: number; h: number };
type StepImage = Frame & {
  path?: string;
  hidden?: boolean;
  opacity?: number;
  rounded?: boolean;
  shadow?: boolean;
};

/** Étape servant de source : son image et ce qui s'y dessine à la publication. */
export interface CoverSource {
  id: string;
  image_path: string | null;
  blurs?: unknown;
  options?: unknown;
}

/** Étape dont vient une vignette choisie (lue dans son nom), ou null. */
export function coverStepId(path: string | null | undefined): string | null {
  const m = path?.match(/\/cover-([A-Za-z0-9-]+)-[a-z0-9]+\.webp$/);
  return m?.[1] ?? null;
}

/** Aléa d'un nom de vignette : 8 caractères, 6 au plus avant le rendu actuel des masques (voir `redrawCover`). */
const rand = () => `m2${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`;

/** Enregistre l'image d'une vignette dans les captures de la démo et rend son chemin (sans la poser). */
export async function uploadCover(
  demo: { id: string; workspace_id: string },
  stepId: string,
  blob: Blob,
): Promise<string> {
  const path = `${demo.workspace_id}/${demo.id}/cover-${stepId}-${rand()}.webp`;
  const up = await supabase.storage
    .from('captures')
    .upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
  if (up.error) throw up.error;
  return path;
}

/** Image d'une étape telle qu'elle est publiée (images ajoutées, masques, recadrage découpé). */
export async function stepCoverBlob(step: CoverSource): Promise<Blob> {
  if (!step.image_path) throw new Error('NO_IMAGE');
  const dl = await supabase.storage.from('captures').download(step.image_path);
  if (dl.error) throw dl.error;
  const opts = (step.options && typeof step.options === 'object' ? step.options : {}) as {
    crop?: unknown;
    images?: StepImage[];
  };
  const layers: BurnLayer[] = [];
  for (const l of Array.isArray(opts.images) ? opts.images : []) {
    if (l.hidden || !l.path) continue;
    const img = await supabase.storage.from('captures').download(l.path);
    if (img.error) throw img.error;
    layers.push({ ...l, image: await createImageBitmap(img.data) });
  }
  const crop = asCrop(opts.crop);
  return burnStep(dl.data, {
    blurs: Array.isArray(step.blurs) ? (step.blurs as Mask[]) : [],
    layers,
    crop,
    cut: !!crop,
  });
}

/**
 * À la publication, une vignette faite avec un ancien rendu des masques est refaite depuis son étape. Null : rien à
 * refaire (rendu actuel, étape sans masque ou supprimée), le fichier choisi est copié tel quel.
 */
export async function redrawCover(path: string): Promise<Blob | null> {
  const id = coverStepId(path);
  if (!id || /-m2[a-z0-9]{6}\.webp$/.test(path)) return null;
  const { data, error } = await supabase
    .from('steps')
    .select('id, image_path, blurs, options')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data?.image_path || !Array.isArray(data.blurs) || !data.blurs.length) return null;
  return stepCoverBlob(data);
}

/** « Utiliser comme vignette » : copie l'image publiable de l'étape et la pose sur la démo. */
export async function stepToCover(demo: { id: string; workspace_id: string }, step: CoverSource) {
  const path = await uploadCover(demo, step.id, await stepCoverBlob(step));
  await setCoverPath(demo.id, path);
  return path;
}

/** Pose (ou retire, null) la vignette choisie. Le fichier retiré est gardé : « Annuler » le reprend. */
export async function setCoverPath(demoId: string, path: string | null) {
  const { error } = await supabase.from('demos').update({ cover_path: path }).eq('id', demoId);
  if (error) throw error;
}
