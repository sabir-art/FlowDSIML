import { Captions, Pause, Volume2, VolumeX } from 'lucide-preact';
import type { Dict } from './i18n';

const ICON = { size: 18, strokeWidth: 2, 'aria-hidden': true } as const;

/** Boutons de la voix off dans la barre du lecteur (EXT-02 §6.4, L62 §3). */
export interface VoiceBarProps {
  /** La démo a une voix sur cette étape. */
  voice: boolean;
  /** Le lecteur audio est dans la barre (ni ligne dans la bulle, ni orbe). */
  inBar: boolean;
  soundOn: boolean;
  playing: boolean;
  muted: boolean;
  cc: boolean;
  onSound: () => void;
  onToggle: () => void;
  onMute: () => void;
  onCc: () => void;
  t: Dict['voice'];
}

/** « Activer le son » tant que le son n'est pas permis, puis lecture / pause (K). */
export function VoiceBarLead(p: VoiceBarProps) {
  if (!p.inBar) return null;
  return !p.soundOn ? (
    <button class="p-sound-btn" onClick={p.onSound}>
      <Volume2 {...ICON} />
      {p.t.enableSound}
    </button>
  ) : (
    <button
      class="p-icon-btn p-icon-btn--ghost p-voice-toggle"
      onClick={p.onToggle}
      aria-label={p.playing ? p.t.pause : p.t.listen}
      aria-keyshortcuts="K"
      aria-description={p.t.keys}
    >
      {p.playing ? <Pause {...ICON} /> : <Volume2 {...ICON} />}
    </button>
  );
}

/** Sous-titres (C), avec le lecteur dans la barre. */
export function VoiceBarTail(p: VoiceBarProps) {
  if (!p.inBar) return null;
  return (
    <button
      class="p-icon-btn p-icon-btn--ghost p-cc"
      onClick={p.onCc}
      aria-pressed={p.cc}
      aria-label={p.t.captions}
      aria-keyshortcuts="C"
    >
      <Captions {...ICON} />
    </button>
  );
}

/**
 * L62 §3 (recette UX du 02/12) : bouton muet, après le filet, en premier dans le groupe des outils (muet, globe,
 * plein écran), dès que la démo a une voix, quel que soit le lecteur (Bulle, Orbe, Barre), synchronisé avec la
 * touche M. Son nom reste « Couper le son » avec aria-pressed ; l'infobulle dit l'action.
 */
export function VoiceBarMute(p: VoiceBarProps) {
  if (!p.voice) return null;
  return (
    <button
      class="p-icon-btn p-icon-btn--ghost p-mute"
      onClick={p.onMute}
      aria-pressed={p.muted}
      aria-label={p.t.mute}
      title={p.muted ? p.t.unmute : p.t.mute}
      aria-keyshortcuts="M"
    >
      {p.muted ? <VolumeX {...ICON} /> : <Volume2 {...ICON} />}
    </button>
  );
}
