import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * QZ-02 : champs ajoutés pendant cette visite et pas encore quittés. Leur erreur « vide » attend la sortie du champ, le
 * passage à une autre question ou « Tester le quiz ». Une question chargée incomplète n'est pas concernée.
 */
export function useFreshFields() {
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const down = useRef(false);
  useEffect(() => {
    const press = () => (down.current = true);
    const release = () => (down.current = false);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
    };
  }, []);

  const add = useCallback((...ids: string[]) => setFresh((s) => new Set([...s, ...ids])), []);
  const settleAll = useCallback(() => setFresh(new Set()), []);
  /**
   * Champ quitté. Le message d'erreur décale la page : si la sortie vient d'un appui, il attend la fin du clic, sinon le
   * bouton visé aurait bougé avant le relâchement.
   */
  const leave = useCallback((id: string) => {
    const settle = () =>
      setFresh((s) => {
        if (!s.has(id)) return s;
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    if (!down.current) return settle();
    const after = () => {
      window.removeEventListener('pointerup', after);
      window.removeEventListener('pointercancel', after);
      setTimeout(settle, 0);
    };
    window.addEventListener('pointerup', after);
    window.addEventListener('pointercancel', after);
  }, []);
  return { fresh, add, leave, settleAll };
}
export type FreshFields = ReturnType<typeof useFreshFields>;
