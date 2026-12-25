/**
 * Texte de la bulle. LM-03 : dans le bandeau, un texte plus haut que sa zone défile ; un fondu en bas le dit, tant qu'il
 * reste quelque chose à lire. La zone reçoit alors le focus et un nom, pour défiler au clavier.
 */
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

export function TipText({
  docked,
  label,
  children,
}: {
  docked: boolean;
  label: string;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [more, setMore] = useState(false);
  const read = () => {
    const el = ref.current;
    if (!el) return;
    const hidden = el.scrollHeight - el.clientHeight;
    setOver(docked && hidden > 1);
    setMore(docked && hidden - el.scrollTop > 1);
  };
  useLayoutEffect(() => {
    read();
    const el = ref.current;
    if (!docked || !el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    for (const x of [el, ...el.children]) ro.observe(x);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` ne dépend que de `docked`
  }, [docked]);
  return (
    <div
      ref={ref}
      class={`p-tip-text${more ? ' is-more' : ''}`}
      {...(over ? { tabIndex: 0, role: 'group', 'aria-label': label } : {})}
      onScroll={read}
    >
      {children}
    </div>
  );
}
