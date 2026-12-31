import { useCallback, useRef } from 'preact/hooks';
import { followScrollX } from '@flowdsiml/ui/scroll-fade';
import '@flowdsiml/ui/scrollx.css';

/** Rangée `fd-scroll-x` du Centre : fondu au bord qui cache des étiquettes, étiquette choisie ramenée dans la vue. */
export function useScrollRow() {
  const stop = useRef<(() => void) | null>(null);
  return useCallback((el: HTMLElement | null) => {
    stop.current?.();
    stop.current = el && followScrollX(el);
  }, []);
}
