/**
 * Cadres (iframes) de la page capturée. La barre n'écoute que la page principale : un clic fait dans un
 * cadre n'était ni capturé ni annoncé (lot 14, page d'essai avec un éditeur de texte dans un cadre).
 *
 * - Cadre du MÊME site : son document est lisible d'ici, sans aucune permission de plus. On y écoute les
 *   appuis comme sur la page (`inside`), avec le décalage du cadre dans la fenêtre.
 * - Cadre d'un AUTRE site (ou mode qui n'écoute pas les cadres) : on ne peut pas l'écouter. Quand le
 *   focus y entre, on le dit une fois par cadre (`outside`), décision UX du 20/12.
 */
export interface FrameWatch {
  /** Appui dans un cadre du même site. Absent : aucun cadre n'est écouté, tous sont annoncés. */
  inside?: (ev: PointerEvent, frame: HTMLIFrameElement) => void;
  /** Le focus entre dans un cadre qui n'est pas écouté (une fois par cadre). */
  outside: (frame: HTMLIFrameElement) => void;
}

/** Document d'un cadre du même site, sinon null (autre site : l'accès est refusé par le navigateur). */
function docOf(frame: HTMLIFrameElement): Document | null {
  try {
    return frame.contentDocument;
  } catch {
    return null;
  }
}

/** Place du contenu du cadre dans la fenêtre (bordure comprise) : à ajouter aux positions lues dedans. */
export function frameOffset(frame: HTMLIFrameElement): { left: number; top: number } {
  const r = frame.getBoundingClientRect();
  return { left: r.left + frame.clientLeft, top: r.top + frame.clientTop };
}

/** Rythme de la vérification du cadre qui a le focus. */
const FRAME_POLL_MS = 400;

/** Surveille les cadres de la page ; rend la fonction qui arrête tout. */
export function watchFrames(opts: FrameWatch): () => void {
  const wired = new Map<Document, (ev: Event) => void>();
  const told = new WeakSet<HTMLIFrameElement>();
  const loads = new WeakSet<HTMLIFrameElement>();
  /** Écoute le cadre s'il est du même site ; dit s'il est écouté. */
  const wire = (frame: HTMLIFrameElement): boolean => {
    if (!opts.inside) return false;
    const doc = docOf(frame);
    if (!doc) return false;
    if (!wired.has(doc)) {
      const on = (ev: Event) => opts.inside?.(ev as PointerEvent, frame);
      doc.addEventListener('pointerdown', on, true);
      wired.set(doc, on);
    }
    return true;
  };
  const scan = () => {
    for (const frame of document.querySelectorAll('iframe')) {
      if (frame.closest('[data-fd-ui]')) continue;
      wire(frame);
      // Un cadre qui change de page a un nouveau document : on l'écoute de nouveau
      if (!loads.has(frame)) {
        loads.add(frame);
        frame.addEventListener('load', () => wire(frame));
      }
    }
  };
  scan();
  let timer = 0;
  const mo = new MutationObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(scan, 200);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  // Le focus quitte la page pour un cadre : la fenêtre perd le focus, l'élément actif est le cadre
  const check = () => {
    const a = document.activeElement;
    if (!a || a.tagName !== 'IFRAME' || a.closest('[data-fd-ui]')) return;
    const frame = a as HTMLIFrameElement;
    if (wire(frame) || told.has(frame)) return;
    told.add(frame);
    opts.outside(frame);
  };
  const onBlur = () => window.setTimeout(check, 0);
  window.addEventListener('blur', onBlur);
  // D'un cadre à un autre, la fenêtre ne reçoit aucun évènement : on regarde aussi de temps en temps
  const poll = window.setInterval(check, FRAME_POLL_MS);
  return () => {
    mo.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener('blur', onBlur);
    window.clearInterval(poll);
    for (const [doc, on] of wired) doc.removeEventListener('pointerdown', on, true);
    wired.clear();
  };
}
