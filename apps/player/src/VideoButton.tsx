import { Play } from 'lucide-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { fmt, type Dict } from './i18n';

/**
 * Spec vivant-video §7 : sur un petit écran, la page capturée est réduite et le bouton de ses encarts avec elle. Le
 * lecteur ajoute le sien, à taille d'écran, sous la scène : « Lire la vidéo », ou « Vidéos · 2 » et son menu.
 */
export function VideoButton({
  ids,
  ht,
  onOpen,
}: {
  ids: readonly string[];
  ht: Dict['html'];
  /** Vidéo choisie, et le bouton auquel rendre le focus à la fermeture. */
  onOpen: (id: string, from: HTMLElement | null) => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const many = ids.length > 1;
  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  // Avant l'affichage : une flèche pressée dès l'ouverture n'est pas perdue
  useLayoutEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const away = (e: Event) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    // Un clic dans la page capturée n'arrive pas ici : la fenêtre perd alors le focus
    const blur = () => setOpen(false);
    document.addEventListener('pointerdown', away);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('blur', blur);
    };
  }, [open]);
  function onKey(e: KeyboardEvent) {
    // Les flèches parcourent le menu, elles ne changent pas d'étape
    e.stopPropagation();
    const l = items();
    const i = l.indexOf(document.activeElement as HTMLElement);
    const to = {
      ArrowDown: (i + 1) % l.length,
      ArrowUp: (i + l.length - 1) % l.length,
      Home: 0,
      End: l.length - 1,
    };
    if (e.key in to) {
      e.preventDefault();
      l[to[e.key as keyof typeof to]]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === 'Tab') setOpen(false);
  }
  const num = (key: 'videoMany' | 'videoN', n: number) =>
    fmt(ht as unknown as Record<string, string>, key, { n: String(n) });
  return (
    <div class="p-vbtn">
      <button
        ref={btn}
        type="button"
        class="p-vbtn-main"
        aria-haspopup={many ? 'menu' : undefined}
        aria-expanded={many ? open : undefined}
        onClick={() => (many ? setOpen((v) => !v) : onOpen(ids[0]!, btn.current))}
      >
        <Play aria-hidden="true" />
        {many ? num('videoMany', ids.length) : ht.videoPlay}
      </button>
      {many && open && (
        <div ref={menu} class="p-vbtn-menu" role="menu" aria-label={ht.videoPlay} onKeyDown={onKey}>
          {ids.map((id, i) => (
            <button
              key={`${i}:${id}`}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                setOpen(false);
                onOpen(id, btn.current);
              }}
            >
              {num('videoN', i + 1)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
