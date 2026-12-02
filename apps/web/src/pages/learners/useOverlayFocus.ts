import { useEffect, useRef } from 'react';

// ---------------------------------------------------------------------------
// Fenêtres : focus initial, Échap, retour du focus
// ---------------------------------------------------------------------------
export function useOverlayFocus(onEscape: () => void, active = true) {
  const ref = useRef<HTMLElement>(null);
  const back = useRef<Element | null>(null);
  const esc = useRef(onEscape);
  esc.current = onEscape;
  useEffect(() => {
    back.current = document.activeElement;
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      const el = back.current as HTMLElement | null;
      if (el?.isConnected) el.focus();
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        esc.current();
      }
      if (e.key === 'Tab' && ref.current) {
        const f = [
          ...ref.current.querySelectorAll<HTMLElement>(
            'button, input, select, textarea, a[href], [tabindex="0"]',
          ),
        ].filter((x) => !x.hasAttribute('disabled'));
        if (!f.length) return;
        const first = f[0]!;
        const last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [active]);
  return ref;
}
