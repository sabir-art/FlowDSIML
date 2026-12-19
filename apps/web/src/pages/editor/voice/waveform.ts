/**
 * r097 : onde réelle des pistes de voix (Aperçu de la Synthèse, voix fraîchement générée, voix en place).
 * - pendant le calcul : 32 barres de hauteurs variées, qui battent (état « wait ») ;
 * - calcul fait : l'onde du son, 32 barres ;
 * - calcul impossible (fichier illisible, réseau) : 32 barres basses et égales (état « flat »), la lecture marche.
 * Jamais une barre pleine. L'onde calculée est gardée par adresse : une piste réécoutée n'est décodée qu'une fois.
 */
import { useEffect, useState } from 'react';
import { isSilent, peaks } from '../video/waveform';

export const WAVE_BARS = 32;
/** Hauteurs en px des barres : la plus haute remplit l'onde (20 px dans l'inspecteur). */
export const WAVE_MIN = 4;
export const WAVE_MAX = 20;
/** Au-delà, on ne télécharge pas la piste pour la dessiner. */
const MAX_BYTES = 20 * 1024 * 1024;

export type WaveState = 'wait' | 'ok' | 'flat';

// ===== Onde d'attente et onde plate =====

/** Hauteurs stables pour une même graine : l'onde d'attente, et le repère avant tout son. */
export function waveOf(seed: string, bars = WAVE_BARS): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return Array.from({ length: bars }, () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return WAVE_MIN + (h % (WAVE_MAX - WAVE_MIN + 1));
  });
}

export const flatWave = (bars = WAVE_BARS): number[] => Array.from({ length: bars }, () => WAVE_MIN);

// ===== Onde réelle =====

/**
 * Crêtes du signal en `bars` tranches (calcul de la frise vidéo), ramenées entre WAVE_MIN et WAVE_MAX px (la
 * crête la plus forte touche WAVE_MAX). Signal vide, trop court ou muet : onde plate.
 */
export function peaksOf(samples: Float32Array, bars = WAVE_BARS): number[] {
  if (samples.length < bars) return flatWave(bars);
  const p = peaks(samples, bars);
  if (p.length !== bars || isSilent(p)) return flatWave(bars);
  return p.map((x) => Math.round(WAVE_MIN + (WAVE_MAX - WAVE_MIN) * x));
}

const cache = new Map<string, number[]>();

async function decode(src: string): Promise<number[] | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX_BYTES) return null;
    // Décodage à 8 kHz sur une voie, comme la frise vidéo : assez pour 32 barres
    const ctx = new OfflineAudioContext(1, 1, 8000);
    const audio = await ctx.decodeAudioData(buf);
    return peaksOf(audio.getChannelData(0));
  } catch {
    return null;
  }
}

/**
 * Onde d'une piste. `src` null : pas encore de son, onde repère stable (graine `seed`), sans battement.
 * Une adresse remplacée pendant le calcul (deux générations de suite) : seul le dernier calcul compte.
 */
export function useWaveform(src: string | null, seed: string): { levels: number[]; state: WaveState } {
  const [done, setDone] = useState<{ src: string; levels: number[] | null } | null>(() => {
    const hit = src ? cache.get(src) : undefined;
    return src && hit ? { src, levels: hit } : null;
  });
  useEffect(() => {
    if (!src) return;
    const hit = cache.get(src);
    if (hit) {
      setDone({ src, levels: hit });
      return;
    }
    let live = true;
    void decode(src).then((levels) => {
      // Lecture impossible : non gardée, on réessaiera à la prochaine adresse (incident réseau passager)
      if (levels) cache.set(src, levels);
      if (live) setDone({ src, levels });
    });
    return () => {
      live = false;
    };
  }, [src]);
  if (!src) return { levels: waveOf(seed), state: 'ok' };
  if (!done || done.src !== src) return { levels: waveOf(src), state: 'wait' };
  return done.levels ? { levels: done.levels, state: 'ok' } : { levels: flatWave(), state: 'flat' };
}
