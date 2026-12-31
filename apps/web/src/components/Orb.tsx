import '@flowdsiml/orb/orb.css';
import { useEffect, useRef } from 'react';
import { mountOrb, type OrbHandle, type OrbState } from '@flowdsiml/orb';
import { useAppDark, useOrbLook } from '../lib/orbLook';

/**
 * Orbe v4 dans l'app (assistant, voix off) : décorative (aria-hidden), les états sont annoncés par les
 * textes existants. Affichage selon le profil (« Assistant sur fond clair »), orbe d'origine en sombre.
 * three.js n'est chargé qu'au premier affichage d'un orbe. `data-state` porte l'état (tests).
 */
export function Orb({
  state,
  size,
  listen,
  voice,
  className = '',
  at,
}: {
  state: OrbState;
  /** Instant du dernier changement d'état posé par le code (horloge des minuteries), en `data-at` (tests). */
  at?: number;
  size: number;
  /** Niveau du micro, de 0 à 1 (Écoute). */
  listen?: (() => number) | null;
  /** Niveau de l'audio écouté, de 0 à 1 (Parole). */
  voice?: (() => number) | null;
  className?: string;
}) {
  const look = useOrbLook();
  const dark = useAppDark();
  const host = useRef<HTMLSpanElement>(null);
  const orb = useRef<OrbHandle | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const h = mountOrb(host.current, { state, look, dark, size, listen, voice });
    orb.current = h;
    (host.current as unknown as { orb?: OrbHandle }).orb = h;
    return () => {
      h.destroy();
      orb.current = null;
    };
    // Monté une fois ; les changements passent par update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    orb.current?.update({ state, look, dark, size, listen: listen ?? null, voice: voice ?? null });
  }, [state, look, dark, size, listen, voice]);
  return (
    <span
      ref={host}
      className={`fd-orb-host ${className}`.trim()}
      data-state={state}
      data-at={at}
      aria-hidden="true"
      style={{ width: size, height: size }}
    />
  );
}
