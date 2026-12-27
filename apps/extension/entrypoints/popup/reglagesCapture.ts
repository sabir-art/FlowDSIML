import { browser } from 'wxt/browser';
import { DEBUGGER } from '@/lib/config';
import { strings } from '@/lib/i18n';
import { aiStatus } from '@/lib/popupData';
import { viewportFor, type DeviceKey } from '@/lib/video';
import { APPEARANCE_KEY, asAppearance, followAppearance, paintPage, type Appearance } from '@/lib/appearance';
import { $ } from './base';
import { createSwitch } from './ui';
import { isMode, modeView, renderModes, setLastMode } from './modes';
import { workspace } from './espaces';
import { refreshDenied } from './autorisations';

/**
 * Réglages de capture du popup, tous mémorisés : suivi des onglets, micro, son de l'onglet, webcam, flou en
 * direct, taille de l'onglet, rédaction automatique, apparence.
 */

// ===== Interrupteurs =====
type Switch = ReturnType<typeof createSwitch>;
export let follow!: Switch;
export let mic!: Switch;
/**
 * 0.4.25 : Chrome a bloqué le micro pour l'extension. La vidéo part alors sans voix, et la vue Vidéo le dit avant
 * le départ (aucune page d'autorisation ne peut plus rien demander : Chrome ne redemande pas).
 */
export let micBlocked = false;
export const micReady = navigator.permissions
  .query({ name: 'microphone' as PermissionName })
  .then((p) => {
    micBlocked = p.state === 'denied';
  })
  .catch(() => undefined);
export let tabAudio!: Switch;
export let webcam!: Switch;
export let liveMask!: Switch;

// ===== Taille de l'onglet =====
export let size: 'current' | '1440x900' | 'mobile' = 'current';
const sizeButtons = () => [...$('size').querySelectorAll<HTMLButtonElement>('button')];
export function paintSize() {
  // Vue d'un mode autre que Captures d'écran : Mobile grisé (« captures d'écran seulement »), la taille
  // effective (Actuelle) est cochée ; le choix mémorisé reste intact
  const k = modeView.current();
  const noMobile = !!k && k !== 'clicks';
  const eff = noMobile && size === 'mobile' ? 'current' : size;
  for (const b of sizeButtons()) {
    const on = b.dataset.value === eff;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (b.dataset.value !== 'mobile') continue;
    // EXT-STORE, option B : sans l'outil de débogage, Mobile reste visible en « Bientôt »
    if (!DEBUGGER) {
      b.setAttribute('aria-disabled', 'true');
      b.title = strings.soon;
    } else if (noMobile) {
      b.setAttribute('aria-disabled', 'true');
      b.title = strings.sizeHelpMobile;
    } else {
      b.removeAttribute('aria-disabled');
      b.removeAttribute('title');
    }
  }
}
function pickSize(b: HTMLButtonElement | undefined) {
  if (!b || b.getAttribute('aria-disabled') === 'true') return;
  size = b.dataset.value as typeof size;
  paintSize();
  b.focus();
  void browser.storage.local.set({ 'fd.tabSize': size });
  void refreshDenied();
}
export function viewport(): { w: number; h: number } {
  return viewportFor('phone' as DeviceKey, false, { w: 390, h: 844 });
}

// ===== L64 §3 : rédaction automatique, désactivée (visible) si l'espace n'autorise pas l'IA =====
export let aiAllowed = true;
export let autoDraft!: Switch;
function paintAutoDraft() {
  $('auto-draft-h').textContent = aiAllowed ? strings.autoDraftHelp : strings.autoDraftOff;
  if (aiAllowed) $('auto-draft').removeAttribute('aria-disabled');
  else {
    $('auto-draft').setAttribute('aria-disabled', 'true');
    autoDraft.checked = false;
  }
}
export async function syncAi() {
  const ws = workspace.value;
  if (!ws) return;
  const st = await aiStatus(ws);
  aiAllowed = !!st?.enabled && st.features?.write !== false;
  const saved = (await browser.storage.local.get('fd.autoDraft'))['fd.autoDraft'] === true;
  paintAutoDraft();
  if (aiAllowed) autoDraft.checked = saved;
}

// ===== L64 §4 : apparence (Système, Clair, Sombre), appliquée tout de suite au popup =====
let look: Appearance = 'system';
const lookButtons = () => [...$('look').querySelectorAll<HTMLButtonElement>('button')];
function paintLook() {
  for (const b of lookButtons()) {
    const on = b.dataset.value === look;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
}
function pickLook(b: HTMLButtonElement | undefined) {
  if (!b) return;
  look = asAppearance(b.dataset.value);
  paintLook();
  b.focus();
  paintPage(look);
  void browser.storage.local.set({ [APPEARANCE_KEY]: look });
}

// ===== Mise en place : interrupteurs, écoutes, réglages mémorisés relus à l'ouverture du popup =====
export function initCaptureSettings() {
  follow = createSwitch($<HTMLButtonElement>('follow'), {
    onChange: (on) => void browser.storage.local.set({ 'fd.follow': on }),
  });
  mic = createSwitch($<HTMLButtonElement>('mic'), {
    onChange: (on) => void browser.storage.local.set({ 'fd.mic': on }),
  });
  // VIDEO-ZOOM-01 §2 : « Son de l'onglet », activé par défaut
  tabAudio = createSwitch($<HTMLButtonElement>('tab-audio'), {
    onChange: (on) => void browser.storage.local.set({ 'fd.tabAudio': on }),
  });
  webcam = createSwitch($<HTMLButtonElement>('webcam'), {
    onChange: (on) => void browser.storage.local.set({ 'fd.webcam': on }),
  });
  // EXT-02 §4.2 : « Flouter en direct », désactivé par défaut
  liveMask = createSwitch($<HTMLButtonElement>('live-mask'), {
    onChange: (on) => void browser.storage.local.set({ 'fd.liveMask': on }),
  });
  // Sans l'outil de débogage, la taille passe par la fenêtre (README §6.3)
  $('size-h').textContent = DEBUGGER
    ? strings.sizeHelpMobile
    : `${strings.sizeHelp} ${strings.tabSizeHelpWindow}`;
  $('size').addEventListener('click', (e) =>
    pickSize((e.target as HTMLElement).closest<HTMLButtonElement>('button') ?? undefined),
  );
  $('size').addEventListener('keydown', (e) => {
    const all = sizeButtons().filter((b) => b.getAttribute('aria-disabled') !== 'true');
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    pickSize(all[(i + d + all.length) % all.length]);
  });
  paintSize();
  autoDraft = createSwitch($<HTMLButtonElement>('auto-draft'), {
    onChange: (on) => {
      if (!aiAllowed) return (autoDraft.checked = false);
      void browser.storage.local.set({ 'fd.autoDraft': on });
    },
  });
  paintAutoDraft();
  $('look').addEventListener('click', (e) =>
    pickLook((e.target as HTMLElement).closest<HTMLButtonElement>('button') ?? undefined),
  );
  $('look').addEventListener('keydown', (e) => {
    const all = lookButtons();
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    pickLook(all[(i + d + all.length) % all.length]);
  });
  paintLook();
  followAppearance((a) => {
    look = a;
    paintLook();
  });
  // ===== Réglages mémorisés : relus à l'ouverture du popup =====
  void browser.storage.local
    .get(['fd.lastMode', 'fd.tabSize', 'fd.follow', 'fd.mic', 'fd.tabAudio', 'fd.webcam', 'fd.liveMask'])
    .then((r) => {
      const saved = r['fd.lastMode'];
      // Ancien « Format mobile » : captures d'écran en taille Mobile
      setLastMode(saved === 'mobile' ? 'clicks' : isMode(saved) ? saved : null);
      const t = r['fd.tabSize'] ?? (saved === 'mobile' && DEBUGGER ? 'mobile' : 'current');
      if (t === 'current' || t === '1440x900' || (t === 'mobile' && DEBUGGER)) size = t;
      follow.checked = r['fd.follow'] === true;
      // 0.4.25 : le micro est activé tant que la personne ne l'a pas coupé (« avec votre voix »)
      mic.checked = r['fd.mic'] !== false;
      tabAudio.checked = r['fd.tabAudio'] !== false;
      webcam.checked = r['fd.webcam'] === true;
      liveMask.checked = r['fd.liveMask'] === true;
      paintSize();
      renderModes();
    });
}
