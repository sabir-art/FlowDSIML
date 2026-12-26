import { browser } from 'wxt/browser';

/**
 * Hauteur du popup (spec UX extension-popup-zoom) : il tient dans la hauteur que Chrome lui laisse. Chrome limite
 * la fenêtre du popup à 600 px « réels » : avec un zoom de 125 % ou 150 %, la page n'a plus que 480 ou 400 px.
 * L'en-tête et le pied restent visibles, seul le milieu défile ; un fondu au bas du milieu dit qu'il reste du
 * contenu caché (même motif que les rangées de l'app, `data-more`).
 *
 * Le popup ne prend PAS la hauteur de la fenêtre en CSS (100dvh) : Chrome taille la fenêtre du popup d'après son
 * contenu, et un contenu borné par la fenêtre ne pourrait plus jamais grandir. La hauteur disponible est calculée
 * (zoom par défaut de Chrome), puis vérifiée : si la page dépasse quand même la fenêtre, on s'aligne sur elle.
 */

/** Hauteur du popup à 100 % (EXT-02 §1.2) ; en dessous de MIN, tout le popup défile comme avant. */
const MAX = 600;
const MIN = 360;

/** Hauteur à donner au popup pour une fenêtre de `available` px ; null : repli (tout le popup défile). */
export function popupHeight(available: number): number | null {
  if (!Number.isFinite(available) || available >= MAX) return MAX;
  return available < MIN ? null : Math.floor(available);
}

export function initHeight() {
  const root = document.documentElement;
  const body = document.getElementById('pp-body');
  let current = MAX;
  const apply = (available: number) => {
    const h = popupHeight(available);
    // Jamais plus haut que ce qui a déjà été constaté : la fenêtre ne grandit pas en cours de route
    if (h === null) root.style.removeProperty('--pp-max');
    else if (h <= current) {
      current = h;
      root.style.setProperty('--pp-max', `${h}px`);
    }
    more();
  };
  /** Fondu au bas du milieu tant qu'il reste du contenu caché dessous. */
  const more = () => {
    if (!body) return;
    const hidden = body.scrollTop + body.clientHeight < body.scrollHeight - 1;
    if (hidden) body.dataset.more = '';
    else delete body.dataset.more;
  };
  // 1. Zoom par défaut de Chrome : c'est lui qui s'applique au popup
  void browser.tabs
    .getZoomSettings()
    .then((s) => {
      const zoom = s.defaultZoomFactor ?? 1;
      if (zoom > 1) apply(MAX / zoom);
    })
    .catch(() => undefined);
  // 2. Vérification : la page dépasse la fenêtre (zoom propre au popup, fenêtre du navigateur très basse)
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    // Deux images plus tard : Chrome a fini de tailler la fenêtre du popup d'après son contenu
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        queued = false;
        more();
        if (root.scrollHeight <= window.innerHeight + 1) return;
        // La fenêtre peut encore être en train de grandir : on ne s'aligne que si elle n'a pas bougé 200 ms
        // plus tard (s'aligner sur une hauteur de passage laisserait le popup trop petit pour de bon)
        const seen = window.innerHeight;
        setTimeout(() => {
          if (window.innerHeight === seen && root.scrollHeight > seen + 1) apply(seen);
        }, 200);
      }),
    );
  };
  window.addEventListener('resize', check);
  body?.addEventListener('scroll', more, { passive: true });
  if (body) {
    new ResizeObserver(check).observe(body);
    new MutationObserver(check).observe(body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['hidden'],
    });
  }
  check();
}
