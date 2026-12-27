/**
 * Attente d'une copie « Page interactive » qui dure (0.4.29, spec docs/ux/specs/extension-spa-0428-retours.md, P1-2).
 * Sur une application lourde, la copie d'une page prenait 6 à 38 s sous « Capture de la page… », sans durée.
 *  - 0 à 3 s : la bulle habituelle, inchangée ;
 *  - après 3 s : le temps écoulé suit le titre (« Capture de la page… 12 s. »), compteur à largeur fixe, jamais
 *    annoncé (aria-hidden) : un lecteur d'écran n'entend que le début et la fin ;
 *  - après 20 s : une seconde ligne, « C'est plus long que d'habitude sur ce site. », et « Annuler la copie de cette page » ;
 *  - après 60 s sans copie : l'appelant est prévenu (`onTimeout`), il dit l'échec.
 * Ce fichier ne tient que cette bulle ; la copie elle-même reste dans la barre (htmlbar.content.ts).
 */

/** Styles de la bulle d'attente, à joindre à ceux de la barre. */
export const WAIT_CSS = `
  .toast.xt .xn{display:inline-block;min-width:4ch;margin-left:4px;font-variant-numeric:tabular-nums;font-weight:500}
  .toast.xt.xw{white-space:normal}
  .toast.xt .xlong{margin-top:4px}
  .xcancel{flex:none;align-self:center;font:600 12px system-ui,sans-serif;padding:6px 10px;border-radius:8px;cursor:pointer;
    border:1px solid currentColor;background:transparent;color:inherit;min-height:24px}
  .xcancel:focus-visible{outline:2px solid currentColor;outline-offset:2px}`;

export const WAIT_COUNT_MS = 3000;
export const WAIT_LONG_MS = 20000;
export const WAIT_MAX_MS = 60000;

export interface WaitBubble {
  /** Montre la bulle ; déjà affichée, seul son titre change et le temps continue. */
  start(title: string): void;
  /** Retire le compteur (la bulle elle-même est laissée à l'appelant, qui affiche la suite). */
  stop(): void;
  /** Temps écoulé depuis `start`, en ms ; 0 si la bulle n'est pas en cours. */
  elapsed(): number;
}

export function waitBubble(o: {
  toast: HTMLElement;
  /** Icône de chargement (un élément neuf à chaque appel). */
  icon: () => Node;
  strings: { wait: string; waitShort: string; long: string; cancel: string; seconds: string };
  /** Avant d'afficher : l'appelant retire ce qui occupait la place (carte, minuterie d'une autre bulle). */
  clear: () => void;
  onCancel: () => void;
  onTimeout: () => void;
  /** Durées, en ms (essais : une copie ralentie n'attend pas 20 s). */
  times?: { count: number; long: number; max: number };
}): WaitBubble {
  const t = o.times ?? { count: WAIT_COUNT_MS, long: WAIT_LONG_MS, max: WAIT_MAX_MS };
  let since = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let title: HTMLElement | null = null;
  let count: HTMLElement | null = null;
  let hint: HTMLElement | null = null;
  let long: HTMLElement | null = null;
  let cancel: HTMLButtonElement | null = null;

  function tick() {
    const ms = Date.now() - since;
    if (ms >= t.max) {
      stop();
      return o.onTimeout();
    }
    if (ms >= t.count && count && hint) {
      count.hidden = false;
      count.textContent = o.strings.seconds.replace('{{n}}', String(Math.floor(ms / 1000)));
      hint.textContent = o.strings.waitShort;
    }
    if (ms >= t.long && long && cancel && long.hidden) {
      long.hidden = false;
      cancel.hidden = false;
      o.toast.classList.add('xw');
    }
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    since = 0;
  }
  return {
    start(text) {
      if (since && title?.isConnected) {
        title.textContent = text;
        return;
      }
      o.clear();
      since = Date.now();
      o.toast.className = 'toast xt';
      const ic = document.createElement('span');
      ic.className = 'xtl xbusy2';
      ic.append(o.icon());
      const tx = document.createElement('span');
      const b = document.createElement('b');
      title = document.createElement('span');
      title.textContent = text;
      count = Object.assign(document.createElement('span'), { className: 'xn', hidden: true });
      count.setAttribute('aria-hidden', 'true');
      b.append(title, count);
      hint = Object.assign(document.createElement('small'), { textContent: o.strings.wait });
      long = Object.assign(document.createElement('small'), {
        className: 'xlong',
        textContent: o.strings.long,
        hidden: true,
      });
      tx.append(b, hint, long);
      cancel = Object.assign(document.createElement('button'), {
        type: 'button',
        className: 'xcancel',
        textContent: o.strings.cancel,
        hidden: true,
      });
      cancel.addEventListener('click', () => {
        stop();
        o.onCancel();
      });
      o.toast.replaceChildren(ic, tx, cancel);
      o.toast.hidden = false;
      clearInterval(timer);
      timer = setInterval(tick, 250);
    },
    stop,
    elapsed: () => (since ? Date.now() - since : 0),
  };
}
