/**
 * VIDEO-ZOOM-01 §2 : son de la vidéo. Le son de l'onglet et le micro sont mixés en une seule piste Son. L'onglet
 * reste audible pendant la capture (un flux d'onglet capturé n'est plus joué par Chrome : on le rejoue, comme
 * l'exemple d'enregistrement hors écran de Chrome). On retient si l'onglet a émis du son : sinon, la vidéo est
 * marquée sans son (hasSound faux) et le lecteur ne propose pas « Activer le son ».
 */

/** Seuil d'un son audible (amplitude, de 0 à 1) : au-dessus du bruit d'une piste muette. */
export const SOUND_THRESHOLD = 0.01;

/** Vrai si un échantillon dépasse le seuil (en valeur absolue). */
export function hasSignal(samples: ArrayLike<number>, threshold = SOUND_THRESHOLD): boolean {
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i] ?? 0) > threshold) return true;
  return false;
}

export interface AudioMix {
  /** Piste mixée à enregistrer, ou null sans aucune source. */
  track: MediaStreamTrack | null;
  /** Bouton « Son de l'onglet » de la barre : le son de l'onglet entre dans la vidéo ou non (l'onglet reste audible). */
  setTab(on: boolean): void;
  /** L'onglet a émis du son pendant qu'il était enregistré. */
  tabHeard(): boolean;
  close(): void;
}

export function mixAudio(tab: MediaStream | null, mic: MediaStream | null): AudioMix {
  const tabOk = !!tab && tab.getAudioTracks().length > 0;
  const micOk = !!mic && mic.getAudioTracks().length > 0;
  if (!tabOk && !micOk) return { track: null, setTab: () => {}, tabHeard: () => false, close: () => {} };
  const ctx = new AudioContext();
  void ctx.resume().catch(() => {});
  const out = ctx.createMediaStreamDestination();
  let gain: GainNode | null = null;
  let heard = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  if (tabOk) {
    const src = ctx.createMediaStreamSource(tab);
    src.connect(ctx.destination);
    gain = ctx.createGain();
    src.connect(gain).connect(out);
    // Le son est-il audible ? (requestAnimationFrame ne tourne pas hors écran : minuterie)
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    timer = setInterval(() => {
      if (heard || !gain || gain.gain.value === 0) return;
      an.getFloatTimeDomainData(buf);
      if (hasSignal(buf)) heard = true;
    }, 250);
  }
  if (micOk) ctx.createMediaStreamSource(mic).connect(out);
  return {
    track: out.stream.getAudioTracks()[0] ?? null,
    setTab: (on) => {
      if (gain) gain.gain.value = on ? 1 : 0;
    },
    tabHeard: () => heard,
    close: () => {
      if (timer !== null) clearInterval(timer);
      void ctx.close().catch(() => {});
    },
  };
}
