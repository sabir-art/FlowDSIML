import { browser } from 'wxt/browser';
import { strings as s } from './i18n';
import { isOne } from './plural';

/**
 * Extension mise à jour (ou rechargée) pendant une capture : le script posé dans la page n'a plus de lien avec
 * elle. La barre restait affichée, mais plus rien ne répondait, sans un mot. Ici : s'en apercevoir, puis
 * remplacer la barre par une carte qui le dit. Les étapes déjà prises restent dans le navigateur : la carte dit
 * où les retrouver. Elle ne peut rien ouvrir elle-même (plus aucun appel à l'extension n'aboutit).
 */

const CHECK_MS = 1000;

/** Vrai tant que le script de la page peut encore parler à l'extension. */
function alive(): boolean {
  try {
    return !!browser.runtime?.id;
  } catch {
    return false;
  }
}

/** Appelle `onGone` une seule fois, quand le lien avec l'extension est perdu. Rend de quoi arrêter la veille. */
export function watchExtension(onGone: () => void): () => void {
  const timer = window.setInterval(() => {
    if (alive()) return;
    window.clearInterval(timer);
    onGone();
  }, CHECK_MS);
  return () => window.clearInterval(timer);
}

/** Règles de la barre une fois le lien perdu : seule la carte reste (posées avec BAR_CSS). */
export const GONE_CSS = `
  :host([data-fd-gone]) :is(.bar,.puck,.toast,.alert,.hint,.kept,.veil,.lk){display:none!important}`;

/** Phrase de la carte selon le nombre d'étapes gardées (aucune : rien à retrouver). */
export function goneText(steps: number): string {
  if (steps <= 0) return s.goneNone;
  return isOne(steps) ? s.goneOne : s.goneMany.replace('{n}', String(steps));
}

type InfoCard = {
  info(i: {
    title: string;
    sub: string;
    button: string;
    onButton: () => void;
    ms: number;
    alert?: boolean;
    assertive?: boolean;
  }): void;
};

/**
 * La barre laisse la place à la carte « La capture s'est arrêtée » (`title` : « L'enregistrement s'est arrêté » en
 * vidéo) ; « Fermer » retire tout de la page.
 */
export function showGone(host: HTMLElement, card: InfoCard, sub: string, title = s.goneTitle): void {
  host.setAttribute('data-fd-gone', '');
  host.style.visibility = 'visible';
  card.info({
    title,
    sub,
    button: s.goneClose,
    onButton: () => host.remove(),
    ms: 0,
    alert: true,
    assertive: true,
  });
}
