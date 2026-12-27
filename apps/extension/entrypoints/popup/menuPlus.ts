import { strings } from '@/lib/i18n';
import { $, app } from './base';

/** En-tête du popup : liens d'aide (nouvel onglet) et menu ⋯ (ouverture, clavier, fermeture au clic dehors). */

// ===== Menu ⋯ =====
export let menu!: HTMLElement;
const menuItems = () =>
  [...menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')].filter(
    (e) => !e.closest('[hidden]'),
  );
/** Estompage au bas de la liste des espaces tant qu'il reste des espaces cachés dessous (motif du milieu du popup). */
function listMore() {
  const list = $('ws-items');
  if (list.scrollTop + list.clientHeight < list.scrollHeight - 1) list.dataset.more = '';
  else delete list.dataset.more;
}
export function toggleMenu(open: boolean, focus = true) {
  menu.hidden = !open;
  $('more').setAttribute('aria-expanded', String(open));
  // Retours client 0.3.3 : menu collé à son bouton (4 px dessous), aligné sur son bord droit
  if (open) {
    const r = $('more').getBoundingClientRect();
    Object.assign(menu.style, {
      position: 'fixed',
      top: `${r.bottom + 4}px`,
      right: `${innerWidth - r.right}px`,
    });
    // Fenêtre basse (zoom de Chrome) : le menu s'arrête 8 px avant le bas de la fenêtre. La liste des espaces
    // rétrécit et défile seule ; les actions (Ouvrir, Réglages, Aide, Se déconnecter) restent entières.
    const list = $('ws-items');
    list.style.maxHeight = '';
    const over = menu.getBoundingClientRect().bottom - (innerHeight - 8);
    if (over > 0) list.style.maxHeight = `${Math.max(44, list.clientHeight - over)}px`;
    listMore();
  }
  if (open) menuItems()[0]?.focus();
  else if (focus) $('more').focus();
}

// ===== Mise en place : liens de l'en-tête, écoute du menu =====
export function initMenu() {
  $<HTMLAnchorElement>('help').href = `${app}/#/extension`;
  $<HTMLAnchorElement>('menu-help').href = `${app}/#/extension`;
  $('help').setAttribute('aria-label', strings.helpTab);
  $('more').setAttribute('aria-label', strings.more);
  // Info-bulles natives : mêmes libellés que les noms accessibles
  $('help').title = strings.helpTab;
  $('more').title = strings.more;
  $('settings-btn').setAttribute('aria-label', strings.prefsTitle);
  $('settings-btn').title = strings.prefsTitle;
  $<HTMLAnchorElement>('open-app').href = `${app}/`;
  $('open-app').querySelector('span')!.textContent = strings.openApp;
  menu = $('more-menu');
  $('ws-items').addEventListener('scroll', listMore, { passive: true });
  $('more').addEventListener('click', () => toggleMenu(menu.hidden));
  menu.addEventListener('keydown', (e) => {
    const items = menuItems();
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else if (e.key === 'Escape') toggleMenu(false);
    else if (e.key === 'Tab') return toggleMenu(false, false);
    else return;
    e.preventDefault();
  });
  menu.addEventListener('click', () => toggleMenu(false, false));
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !(e.target as HTMLElement).closest('#more-menu, #more')) toggleMenu(false, false);
  });
}
