/**
 * Audit clavier n° 2 (WCAG 2.4.11, focus non masqué) : un panneau non modal posé par-dessus la page (tiroir d'aide,
 * Suggestions) rend inertes les éléments focalisables qu'il recouvre, pour que le Tab ne passe plus dessous.
 * Seuls les éléments dont le centre est sous le panneau deviennent inertes : un élément encore visible en grande
 * partie reste utilisable à la souris (inert bloque aussi le clic). Le calcul suit le défilement, la taille de la
 * fenêtre et les changements de la page ; tout est rendu à la fermeture.
 */
import { useEffect, type RefObject } from 'react';

// ---------- Calcul ----------

export type Box = { left: number; top: number; right: number; bottom: number };

/** Le centre de `el` est-il sous `panel` ? Un élément sans taille (masqué) n'est jamais recouvert. */
export function centerUnder(el: Box, panel: Box): boolean {
  if (el.right <= el.left || el.bottom <= el.top) return false;
  const x = (el.left + el.right) / 2;
  const y = (el.top + el.bottom) / 2;
  return x >= panel.left && x <= panel.right && y >= panel.top && y <= panel.bottom;
}

const FOCUSABLE =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
const MARK = 'data-inert-under';

let seq = 0;

/** Rend ce que ce panneau (repéré par `token`) avait rendu inerte. */
function release(token: string): void {
  for (const el of document.querySelectorAll(`[${MARK}="${token}"]`)) {
    el.removeAttribute(MARK);
    (el as HTMLElement).inert = false;
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * Où l'élément sera vu quand le focus l'atteindra : un élément caché par le défilement (de sa zone ou de la page)
 * est amené dans la partie visible. On ramène donc son centre dans le cadre visible de chaque zone qui défile,
 * puis dans la fenêtre. Renvoie un petit cadre autour de ce point.
 */
function landing(el: HTMLElement): Box {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return r;
  // Le défilement amène l'élément entier à l'écran : son centre reste à une demi-taille des bords
  const hw = r.width / 2;
  const hh = r.height / 2;
  const fit = (v: number, lo: number, hi: number, half: number) =>
    hi - lo >= 2 * half ? clamp(v, lo + half, hi - half) : (lo + hi) / 2;
  let x = r.left + hw;
  let y = r.top + hh;
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (!/(auto|scroll|hidden)/.test(cs.overflowX + cs.overflowY)) continue;
    const s = a.getBoundingClientRect();
    x = fit(x, s.left, s.right, hw);
    y = fit(y, s.top, s.bottom, hh);
  }
  x = fit(x, 0, innerWidth, hw);
  y = fit(y, 0, innerHeight, hh);
  return { left: x - 1, top: y - 1, right: x + 1, bottom: y + 1 };
}

/** Zone qui défile : Chrome la rend atteignable au Tab, même sans tabindex. */
function scrolls(a: HTMLElement): boolean {
  const cs = getComputedStyle(a);
  return (
    (/(auto|scroll)/.test(cs.overflowY) && a.scrollHeight > a.clientHeight) ||
    (/(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth)
  );
}

/** Éléments à examiner : les focalisables et les zones qui défilent autour d'eux. */
function candidates(panel: HTMLElement): Set<HTMLElement> {
  const out = new Set<HTMLElement>();
  for (const el of document.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    out.add(el);
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement)
      if (!out.has(a) && !a.contains(panel) && scrolls(a)) out.add(a);
  }
  return out;
}

function apply(panel: HTMLElement, token: string): void {
  const box = panel.getBoundingClientRect();
  for (const el of candidates(panel)) {
    if (panel.contains(el)) continue;
    const ours = el.getAttribute(MARK) === token;
    if (!ours && el.inert) continue; // inerte pour une autre raison (autre panneau, fenêtre) : on n'y touche pas
    const r = landing(el);
    // Le centre est dans le cadre du panneau, sauf si l'élément (ou son habillage, comme une case dessinée à côté
    // de l'input) est lui-même ce qu'on voit à cet endroit : menu ou fenêtre ouverts par-dessus le panneau. Un
    // élément masqué par le défilement de sa zone compte comme recouvert : le focus le ferait défiler dessous.
    let under = centerUnder(r, box);
    if (under) {
      const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      if (top && !panel.contains(top) && (el.contains(top) || (el.parentElement?.contains(top) ?? false)))
        under = false;
    }
    if (under && !ours) {
      el.setAttribute(MARK, token);
      el.inert = true;
    } else if (!under && ours) {
      el.removeAttribute(MARK);
      el.inert = false;
    }
  }
}

// ---------- Hook ----------

/** Tant que `active` est vrai, rend inerte ce que recouvre l'élément de `ref`. */
export function useInertUnder(ref: RefObject<HTMLElement | null>, active = true): void {
  useEffect(() => {
    if (!active || !ref.current) return;
    const token = String(++seq);
    // Le panneau est relu à chaque calcul : un rendu peut remplacer l'élément d'origine
    const run = () => {
      if (ref.current) apply(ref.current, token);
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        run();
      });
    };
    run();
    window.addEventListener('resize', schedule);
    document.addEventListener('scroll', schedule, true);
    // Entrée du panneau (transition ou animation) : on recalcule une fois arrivé
    document.addEventListener('transitionend', schedule, true);
    document.addEventListener('animationend', schedule, true);
    // Juste avant que Tab ne déplace le focus : un élément devenu visible par un attribut (hidden, classe) est
    // aussi pris en compte, sans suivre tous les attributs de la page
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') run();
    };
    window.addEventListener('keydown', onKey, true);
    // Nouveaux éléments ou changement d'écran ; les attributs ne sont pas suivis (inert est posé ici même)
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('scroll', schedule, true);
      document.removeEventListener('transitionend', schedule, true);
      document.removeEventListener('animationend', schedule, true);
      window.removeEventListener('keydown', onKey, true);
      mo.disconnect();
      release(token);
    };
  }, [ref, active]);
}
