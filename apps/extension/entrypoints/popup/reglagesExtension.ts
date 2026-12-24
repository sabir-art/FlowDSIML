import { browser } from 'wxt/browser';
import { strings } from '@/lib/i18n';
import { $ } from './base';
import { createSelect } from './ui';
import { menu } from './menuPlus';
import { view } from './vues';

/** Réglages de l'extension (EXT-02 §5) : cadre par défaut des captures, version, ouverture et retour. */

// ===== Ouverture des Réglages : le focus revient ensuite à l'élément qui les a ouverts =====
let prefsFrom: HTMLElement = $('settings-btn');
const openPrefs = (from: HTMLElement) => {
  prefsFrom = from;
  view('settings');
  // Popup A §3 : le focus va au titre « Réglages de capture », par l'engrenage comme par le menu ⋯
  $('settings-t').focus();
};

// ===== Mise en place : cadre par défaut, version, engrenage, retour, Échap =====
export function initExtensionSettings() {
  const frame = createSelect($<HTMLButtonElement>('frame'), {
    options: [
      { value: 'page', label: strings.framePage },
      { value: 'element', label: strings.frameElement },
      { value: 'zone', label: strings.frameZone },
    ],
    value: 'page',
    onChange: (v) => void browser.storage.local.set({ 'fd.frame': v }),
  });
  void browser.storage.local.get('fd.frame').then((r) => {
    const v = r['fd.frame'] as string | undefined;
    if (v) frame.set(v);
  });
  $('version').textContent = strings.versionLine.replace('{{v}}', browser.runtime.getManifest().version);
  $('settings-back').setAttribute('aria-label', strings.back);
  $('open-settings').addEventListener('click', () => openPrefs($('more')));
  // Engrenage : ouvre les Réglages ; un 2e clic revient à l'accueil, comme la flèche
  $('settings-btn').addEventListener('click', () => {
    if (!$('settings').hidden) {
      view('setup');
      $('settings-btn').focus();
    } else openPrefs($('settings-btn'));
  });
  $('settings-back').addEventListener('click', () => {
    view('setup');
    prefsFrom.focus();
  });
  // Popup A §3 : Échap dans les Réglages revient à l'accueil (la popup reste ouverte), focus sur l'origine
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('settings').hidden || !menu.hidden) return;
    e.preventDefault();
    view('setup');
    prefsFrom.focus();
  });
}
