import { useSyncExternalStore } from 'react';
import type { OrbLookName } from '@flowdsiml/orb';
import { useTheme } from './theme';

/**
 * Orbe v4 (spec d'intégration §3) : affichage de l'orbe de l'app (assistant, voix off) quand l'interface
 * est claire : Médaillon, Aura (par défaut) ou Nacre. Même mécanisme que le thème : choix local appliqué
 * tout de suite, mémorisé sur le compte (user_metadata.orbLook), prioritaire à la connexion.
 */
export const ORB_LOOK_KEY = 'fd.orbLook';
const listeners = new Set<() => void>();

export const isOrbLook = (v: unknown): v is OrbLookName => v === 'medallion' || v === 'aura' || v === 'pearl';

function read(): OrbLookName {
  try {
    const v = localStorage.getItem(ORB_LOOK_KEY);
    return isOrbLook(v) ? v : 'aura';
  } catch {
    return 'aura';
  }
}
let current: OrbLookName = read();

export const getOrbLook = () => current;

export function setOrbLook(v: OrbLookName) {
  current = v;
  try {
    localStorage.setItem(ORB_LOOK_KEY, v);
  } catch {
    /* stockage indisponible : le choix vaut pour la session */
  }
  listeners.forEach((l) => l());
}

export function useOrbLook(): OrbLookName {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getOrbLook,
    getOrbLook,
  );
}

const darkMq = () => matchMedia('(prefers-color-scheme: dark)');
/** Interface affichée en sombre (thème choisi, ou système en sombre). */
export function useAppDark(): boolean {
  const theme = useTheme();
  const sys = useSyncExternalStore(
    (cb) => {
      const mq = darkMq();
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => darkMq().matches,
    () => false,
  );
  return theme === 'dark' || (theme === 'system' && sys);
}
