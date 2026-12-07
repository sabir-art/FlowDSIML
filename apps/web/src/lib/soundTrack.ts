/**
 * Piste son d'une vidéo, lue dans le navigateur (rien n'est envoyé) : sert à l'import d'un fichier pour savoir
 * si le lecteur doit proposer « Activer le son » (`hasSound`). Même décodage que la forme d'onde de l'éditeur :
 * 8 kHz sur une voie, peu de mémoire même pour une longue vidéo.
 */

/** Décodage à 8 kHz sur une voie. */
const RATE = 8000;
/** Au-delà, on renonce : la vidéo est créée sans son plutôt que d'attendre. */
const TIMEOUT_MS = 15_000;
/** Seuil du bruit numérique : en dessous, l'échantillon compte pour du silence. */
const SILENCE = 1e-4;

/** Vrai si au moins un échantillon dépasse le seuil du silence. */
export function hasAudibleSamples(data: ArrayLike<number>, threshold = SILENCE): boolean {
  for (let i = 0; i < data.length; i++) if (Math.abs(data[i] ?? 0) > threshold) return true;
  return false;
}

/**
 * Vrai si le fichier a une piste son audible. Faux sans piste, piste muette, fichier illisible ou décodage
 * trop long : jamais d'erreur.
 */
export async function detectSound(file: Pick<Blob, 'arrayBuffer'>, timeoutMs = TIMEOUT_MS): Promise<boolean> {
  if (typeof OfflineAudioContext === 'undefined') return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  // Toute erreur, même levée tout de suite, donne « sans son »
  const read = Promise.resolve()
    .then(() => file.arrayBuffer())
    .then((buf) => new OfflineAudioContext(1, 1, RATE).decodeAudioData(buf))
    .then((audio) => audio.length > 0 && hasAudibleSamples(audio.getChannelData(0)))
    .catch(() => false);
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}
