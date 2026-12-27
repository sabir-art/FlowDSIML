// À part de publishVideos.ts : le modèle de l'éditeur s'en sert sans charger la connexion au serveur

/** Vidéo faite par l'extension : ses coupes peuvent être retirées du fichier. */
export const isRecorded = (s: { video_path: string | null; element_meta: unknown }) =>
  /\.webm$/.test(s.video_path ?? '') && !(s.element_meta as { imported?: boolean } | null)?.imported;
