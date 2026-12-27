import { endCuts, normalizeCuts, type Span } from '@flowdsiml/core';
import { isRecorded } from '../../../lib/recordedVideo';
import type { StepRow } from '../types';
import { asVideo } from './videoModel';

/**
 * Où une coupe finit vraiment. La vidéo ne reprend que sur une image complète : la coupe d'une vidéo enregistrée se prolonge
 * jusqu'à la suivante, et c'est ce passage entier qui part du fichier publié (lib/publishVideos.ts). Une vidéo importée garde
 * ses coupes telles quelles : elles sont seulement sautées à la lecture.
 * Ni React ni accès au serveur ici : le manifeste du brouillon et le plan du Sandbox s'en servent hors de l'application.
 */

/** Images complètes par fichier (chemin de stockage, stable), lues par useCutEnds. */
export const knownKeys = new Map<string, number[]>();

export interface CutEnd extends Span {
  /** Fin réelle (ms) ; égale à `to` si la coupe ne se prolonge pas, ou tant que le fichier n'est pas lu. */
  end: number;
}
/** Coupes de l'étape avec leur fin réelle, d'après ce qui est déjà lu. */
export function cutEnds(step: StepRow): CutEnd[] {
  const { cuts } = asVideo(step.video);
  const keys = isRecorded(step) && step.video_path ? knownKeys.get(step.video_path) : undefined;
  if (!keys?.length) return cuts.map((c) => ({ ...c, end: c.to }));
  return endCuts(cuts, keys, step.video_duration_ms ?? 0).map((e, i) => ({ ...cuts[i]!, end: e.to }));
}
/** Coupes appliquées à la lecture, triées et réunies. */
export const playedCuts = (step: StepRow): Span[] =>
  normalizeCuts(
    cutEnds(step).map((c) => ({ from: c.from, to: c.end })),
    step.video_duration_ms || 1,
  );

/** Prolongations à montrer (`start` : début de la coupe) : de la fin demandée à la fin réelle, sans repasser sur une autre coupe. */
export function cutTails(ends: readonly CutEnd[]): Array<Span & { start: number }> {
  const tails: Array<Span & { start: number }> = [];
  for (const c of [...ends].sort((a, b) => a.to - b.to)) {
    let from = c.to;
    for (const o of ends) if (o.from <= from && o.to > from) from = o.to;
    from = Math.max(from, ...tails.map((x) => x.to));
    if (c.end - from >= 100) tails.push({ from, to: c.end, start: c.from });
  }
  return tails;
}
