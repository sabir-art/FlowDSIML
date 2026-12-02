import { useEffect, useState } from 'react';
import { isSilent, peaks } from './waveform';

/** Crêtes calculées une fois par fichier (assez fines pour une frise de 2 000 px). */
const RESOLUTION = 1200;
/** Décodage à 8 kHz sur une voie : assez pour l'onde, et peu de mémoire même pour une longue vidéo. */
const RATE = 8000;
const cache = new Map<string, Promise<number[] | null>>();

/** Crêtes de la piste son d'une vidéo, ou null si elle n'a pas de son (piste absente, muette ou illisible). */
function load(url: string): Promise<number[] | null> {
  return fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((buf) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(buf))
    .then((audio) => {
      const p = peaks(audio.getChannelData(0), RESOLUTION);
      return p.length && !isSilent(p) ? p : null;
    })
    .catch(() => null);
}

export type Waveform = { state: 'loading' } | { state: 'none' } | { state: 'ready'; peaks: number[] };

/**
 * VIDEO-ZOOM-01 §3 : forme d'onde de la piste Son. `key` identifie le fichier (le chemin de stockage, stable,
 * alors que l'adresse signée change) ; `url` sert à le lire.
 */
export function useWaveform(key: string | null | undefined, url: string | undefined): Waveform {
  const [wave, setWave] = useState<Waveform>({ state: 'loading' });
  useEffect(() => {
    if (!key || !url) {
      setWave({ state: key ? 'loading' : 'none' });
      return;
    }
    let alive = true;
    let job = cache.get(key);
    if (!job) {
      job = load(url);
      cache.set(key, job);
    }
    setWave({ state: 'loading' });
    void job.then((p) => {
      // Sans son ou lecture impossible : on relira le fichier à la prochaine ouverture (adresse renouvelée)
      if (!p) cache.delete(key);
      if (alive) setWave(p ? { state: 'ready', peaks: p } : { state: 'none' });
    });
    return () => {
      alive = false;
    };
  }, [key, url]);
  return wave;
}
