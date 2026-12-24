import { X } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { videoSrc } from '@flowdsiml/player-core';
import type { Dict } from './i18n';

/** Au-delà, la vidéo est dite non chargée (spec §4). */
const LOAD_MS = 10_000;

/**
 * Spec vivant-video §4 : vidéo d'une page vivante, lue par-dessus la page et hors d'elle. Seul cadre du lecteur qui a
 * « allow-same-origin » avec un contenu distant (le lecteur YouTube demande un stockage) : l'origine est la sienne,
 * jamais la nôtre, car l'adresse vient toujours de videoSrc. Le cadre est retiré à la fermeture, ce qui coupe le son.
 */
export function VideoLayer({ id, ht, onClose }: { id: string; ht: Dict['html']; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<'wait' | 'ok' | 'failed'>('wait');
  const src = videoSrc(id);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    close.current?.focus();
    const timer = window.setTimeout(() => setState((s) => (s === 'wait' ? 'failed' : s)), LOAD_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const shut = () => ref.current?.close();
  /** Tab tourne entre « Fermer » et la vidéo : une borne invisible de chaque côté. */
  const edge = (to: () => HTMLElement | null) => <span tabIndex={0} onFocus={() => to()?.focus()} />;
  return (
    <dialog
      ref={ref}
      class="p-vlayer"
      aria-modal="true"
      aria-labelledby="p-vlayer-t"
      onClose={onClose}
      // Clic sur le fond voilé : la fenêtre elle-même, hors du panneau
      onClick={(e) => e.target === e.currentTarget && shut()}
      // Raccourcis du lecteur suspendus ; Échap ferme la vidéo et rien d'autre
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== 'Escape') return;
        e.preventDefault();
        shut();
      }}
    >
      <div class="p-vlayer-panel">
        {edge(() => frame.current ?? close.current)}
        <div class="p-vlayer-bar">
          <h2 id="p-vlayer-t">{ht.videoTitle}</h2>
          {/* Sans infobulle : le premier Échap ne fermerait qu'elle */}
          <button
            ref={close}
            type="button"
            class="p-vlayer-x"
            aria-label={ht.videoClose}
            data-no-tip=""
            onClick={shut}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <div class="p-vlayer-screen">
          {src && state !== 'failed' ? (
            <iframe
              ref={frame}
              src={src}
              sandbox="allow-scripts allow-same-origin"
              referrerpolicy="strict-origin"
              allow="autoplay; fullscreen"
              title={ht.videoTitle}
              onLoad={() => setState('ok')}
            />
          ) : (
            <div class="p-vlayer-error" role="alert">
              <p>{ht.videoError}</p>
              <button type="button" class="p-btn p-btn-secondary" onClick={shut}>
                {ht.close}
              </button>
            </div>
          )}
        </div>
        {edge(() => close.current)}
      </div>
    </dialog>
  );
}
