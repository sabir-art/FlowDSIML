import { useEffect, useMemo, useState } from 'react';
import { keyFrames } from '@flowdsiml/core';
import { isRecorded } from '../../../lib/recordedVideo';
import type { StepRow } from '../types';
import { cutEnds, knownKeys, playedCuts } from './cutEnds';
import { asVideo } from './videoModel';

/** Fichiers en cours de lecture : lus une fois. */
const jobs = new Map<string, Promise<number[]>>();
function load(key: string, url: string): Promise<number[]> {
  const job =
    jobs.get(key) ??
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => {
        const keys = keyFrames(new Uint8Array(buf));
        knownKeys.set(key, keys);
        return keys;
      });
  jobs.set(key, job);
  // Lecture impossible : relue à la prochaine ouverture (adresse renouvelée)
  job.catch(() => jobs.delete(key));
  return job;
}

/** Fin réelle des coupes d'une étape (cutEnds.ts), à jour dès que le fichier est lu (il ne l'est que si la vidéo a une coupe). */
export function useCutEnds(step: StepRow, url: string | undefined) {
  const [read, setRead] = useState(0);
  const path = step.video_path;
  const needed = isRecorded(step) && asVideo(step.video).cuts.length > 0;
  useEffect(() => {
    if (!needed || !path || !url || knownKeys.has(path)) return;
    let live = true;
    load(path, url).then(
      () => live && setRead((n) => n + 1),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [needed, path, url]);
  return useMemo(
    () => ({ ends: cutEnds(step), played: playedCuts(step) }),
    [step, read], // eslint-disable-line react-hooks/exhaustive-deps -- `read` : le fichier vient d'être lu
  );
}
