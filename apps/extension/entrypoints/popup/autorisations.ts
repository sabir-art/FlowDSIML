import { browser } from 'wxt/browser';
import { DEBUGGER } from '@/lib/config';
import { strings } from '@/lib/i18n';
import {
  ALL_SITES,
  FULL_LATER_KEY,
  PENDING_START_KEY,
  permissionNeed,
  startsWithout,
  type PermissionNeed,
} from '@/lib/permissions';
import { $, send, show } from './base';
import { mode, syncFeet } from './modes';
import { size } from './reglagesCapture';
import { render } from './accueil';
import { startCapture } from './demarrage';

/** Autorisations facultatives de Chrome (outil de débogage, accès aux sites), demandées au démarrage. */

// ===== EXT-STORE §6 : autorisations facultatives (debugger, accès aux sites), demandées au démarrage =====
export let need: PermissionNeed = { debugger: null, sites: false };
export const setNeed = (n: PermissionNeed) => (need = n);
// Mobile passe par le mode « mobile » (captures d'écran) ; ailleurs, la taille actuelle
export const sizeKey = () => (size === '1440x900' ? '1440x900' : 'current');
export async function currentNeed(): Promise<PermissionNeed> {
  const [hasDebugger, hasSites, later] = await Promise.all([
    browser.permissions.contains({ permissions: ['debugger'] }),
    browser.permissions.contains({ origins: [ALL_SITES] }),
    browser.storage.local.get(FULL_LATER_KEY),
  ]);
  return permissionNeed({
    mode: mode(),
    size: sizeKey(),
    // Option B : rien à demander pour debugger (absent du manifeste ; taille par la fenêtre)
    hasDebugger: !DEBUGGER || hasDebugger,
    hasSites,
    fullLater: !!later[FULL_LATER_KEY],
  });
}
export function denied(text: string | null, again: string | null = null) {
  show('perm-denied', !!text);
  $('perm-denied-text').textContent = text ?? '';
  show('perm-again', !!again);
  $('perm-again').textContent = again ?? '';
}
/**
 * r078 (spec ext-038-retours) : un seul encart, une seule décision, jamais de second clic sur « Démarrer ».
 * L'encart remplace la vue du mode. La capture attendue est posée pour le service avant la fenêtre de Chrome :
 * si Chrome accorde l'accès, elle démarre seule, même si le popup s'est fermé pendant la fenêtre.
 */
type PermState = 'ask' | 'denied' | 'granted';
function step(n: string, text: string, done = false) {
  const li = document.createElement('li');
  if (done) li.className = 'done';
  li.append(
    Object.assign(document.createElement('b'), { textContent: n }),
    Object.assign(document.createElement('span'), { textContent: text }),
  );
  return li;
}
export function permView(n: PermissionNeed, st: PermState) {
  const why = n.debugger
    ? strings[n.debugger === 'mobile' ? 'dbgWhyMobile' : n.debugger === 'size' ? 'dbgWhySize' : 'dbgWhyFull']
    : '';
  show('perm-ic-ask', st === 'ask');
  show('perm-ic-no', st === 'denied');
  show('perm-ic-ok', st === 'granted');
  $('perm-ic').classList.toggle('warn', st !== 'granted');
  $('perm-t').textContent =
    st === 'ask' ? strings.askTitle : st === 'denied' ? strings.askDeniedTitle : strings.askGrantedTitle;
  $('perm-why').textContent =
    st === 'ask'
      ? [why, n.sites ? strings.askWhySites : ''].filter(Boolean).join(' ')
      : st === 'denied'
        ? strings.askDeniedWhy
        : '';
  show('perm-why', st !== 'granted');
  $('perm-steps').replaceChildren(
    ...(st === 'ask'
      ? [step('1', strings.askStep1), step('2', strings.askStep2)]
      : st === 'granted'
        ? [step('✓', strings.askGranted, true), step('2', strings.askStarting)]
        : []),
  );
  show('perm-steps', st !== 'denied');
  show('perm-btns', st !== 'granted');
  $('perm-allow').textContent = st === 'denied' ? strings.askStartHere : strings.askContinue;
  // Sans l'accès aux sites, la capture reste sur cette page ; sinon (debugger seul) « Pas maintenant »
  $('perm-later').textContent =
    st === 'denied' ? strings.askAgain : n.sites ? strings.askOnlyPage : strings.dbgLater;
  $('perm-foot').textContent =
    st !== 'ask' ? '' : n.sites ? strings.askFoot : n.debugger ? strings.dbgWhat3 : '';
  show('perm-foot', st === 'ask');
  // L'encart remplace le corps du popup (planche r078)
  show('pp-body', false);
  show('perm', true);
  // Le choix se fait dans l'encart : ni pied commun ni « Démarrer » de la vue du mode
  show('foot-setup', false);
  show('foot-mode', false);
  show('settings-btn', false);
  show('foot-perm', st === 'granted');
  $('perm').dataset.state = st;
  if (st !== 'granted') $<HTMLButtonElement>('perm-allow').focus();
}
export function hidePanel() {
  show('perm', false);
  show('foot-perm', false);
  show('pp-body', true);
  syncFeet();
}
/** Refus, ou démarrage sans l'autorisation : démarre si possible, et explique sous les modes ce qui manque. */
async function afterAnswer(n: PermissionNeed) {
  await browser.storage.local.remove(PENDING_START_KEY);
  hidePanel();
  const [hasDebugger, hasSites] = await Promise.all([
    browser.permissions.contains({ permissions: ['debugger'] }),
    browser.permissions.contains({ origins: [ALL_SITES] }),
  ]);
  if (n.debugger && !hasDebugger) {
    if (!startsWithout(n.debugger)) return denied(strings.dbgDeniedMobile, strings.dbgAllow);
    if (n.debugger === 'full') await browser.storage.local.set({ [FULL_LATER_KEY]: true });
    denied(
      n.debugger === 'size' ? strings.dbgDeniedSize : strings.dbgDeniedFull,
      n.debugger === 'full' ? strings.dbgAllowFull : null,
    );
  } else if (n.sites && !hasSites) denied(strings.dbgDeniedSites);
  else denied(null);
  await startCapture(!DEBUGGER || hasDebugger);
}
/** Fenêtre de Chrome. La demande doit partir du clic (geste de l'utilisateur) : aucun appel asynchrone avant. */
function askChrome(n: PermissionNeed) {
  void browser.permissions
    .request({ permissions: n.debugger ? ['debugger'] : [], origins: n.sites ? [ALL_SITES] : [] })
    .catch(() => false)
    .then(async (granted) => {
      if (!granted) return permView(n, 'denied');
      // Accordé : le service démarre la capture attendue (une seule fois, popup ouvert ou non)
      permView(n, 'granted');
      denied(null);
      await send({ type: 'fd:start-pending' });
      hidePanel();
      await render();
    });
}
/** Sous le type : « Format mobile » ou page entière déjà refusés (le choix de la personne reste intact). */
export async function refreshDenied() {
  const n = await currentNeed();
  const later = !!(await browser.storage.local.get(FULL_LATER_KEY))[FULL_LATER_KEY];
  const hasDebugger = await browser.permissions.contains({ permissions: ['debugger'] });
  if (mode() === 'clicks' && later && !hasDebugger) denied(strings.dbgDeniedFull, strings.dbgAllowFull);
  else if (!n.debugger) denied(null);
}

// ===== Mise en place : boutons de l'encart, état refusé relu à l'ouverture =====
export function initPermissions() {
  $('perm-allow').addEventListener('click', () => {
    const n = need;
    if ($('perm').dataset.state === 'denied') void afterAnswer(n);
    else askChrome(n);
  });
  $('perm-later').addEventListener('click', () => {
    const n = need;
    if ($('perm').dataset.state === 'denied') askChrome(n);
    else void afterAnswer(n);
  });
  void refreshDenied();
  // « Autoriser » (Format mobile refusé) ou « Autoriser la page entière » : relance la demande
  $('perm-again').addEventListener('click', () => {
    void browser.permissions
      .request({ permissions: ['debugger'] })
      .catch(() => false)
      .then(async (ok) => {
        if (!ok) return;
        await browser.storage.local.remove(FULL_LATER_KEY);
        denied(null);
      });
  });
}
