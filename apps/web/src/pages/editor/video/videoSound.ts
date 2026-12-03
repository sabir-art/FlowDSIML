import { useCallback, useState } from 'react';

/** VIDEO-ZOOM-01 §2 : son de la vidéo dans l'éditeur, activé par défaut, choix gardé par personne (navigateur). */
const key = (user: string | undefined) => `fd.video.sound.${user ?? 'anon'}`;

function read(user: string | undefined): boolean {
  try {
    return localStorage.getItem(key(user)) !== '0';
  } catch {
    return true; // stockage indisponible : son activé
  }
}

/** [son activé, basculer]. La lecture part d'un clic : le navigateur autorise le son. */
export function useVideoSound(user: string | undefined): [boolean, () => void] {
  const [on, setOn] = useState(() => read(user));
  const toggle = useCallback(() => {
    setOn((cur) => {
      const next = !cur;
      try {
        localStorage.setItem(key(user), next ? '1' : '0');
      } catch {
        /* stockage indisponible : le choix vaut jusqu'au rechargement */
      }
      return next;
    });
  }, [user]);
  return [on, toggle];
}
