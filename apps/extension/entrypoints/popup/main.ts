import '@flowdsiml/ui/tokens.css';
import '@flowdsiml/ui/password.css';
import '@/lib/fonts.css';
import './style.css';
import { browser } from 'wxt/browser';
import {
  aiStatus,
  currentUser,
  demosOf,
  foldersOf,
  hasSession,
  htmlCaptureSetting,
  memberWorkspaces,
  memberships,
  reportExtension,
  resendConfirmation,
  sessionAlive,
  signIn,
  signOut,
  stepsToFill,
  type DemoRow,
  type FolderRow,
} from '@/lib/popupData';
import { APP_CONNECT, APP_URL, DEBUGGER } from '@/lib/config';
import { createConnectView } from './connexion';
import { createUnsentCard } from './nonEnvoye';
import { APP_NAME, htmlCaptureVerdict, parseHtmlCapture } from '@flowdsiml/core';
import type { CaptureMode, FillTarget, PopupRequest, RecordingStatus } from '@/lib/messages';
import { lang, stepsCaptured, strings } from '@/lib/i18n';
import { enhancePassword } from '@flowdsiml/ui/password';
import { ADD_KEY, attachFor, liveTarget, type AddTarget, type PendingAttach } from '@/lib/external';
import {
  ArrowLeft,
  Box,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudOff,
  CircleCheck,
  CircleQuestionMark,
  Code,
  Crop,
  Ellipsis,
  ExternalLink,
  EyeOff,
  Folder,
  Globe,
  Info,
  Layers,
  ListPlus,
  LoaderCircle,
  LogIn,
  LogOut,
  Mic,
  Monitor,
  MousePointerClick,
  Pause,
  Play,
  RotateCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TriangleAlert,
  Video,
  Webcam,
  createIcons,
  type IconNode,
} from 'lucide';
import { viewportFor, type DeviceKey } from '@/lib/video';
import { tabSize, type TabSizeKey } from '@/lib/fullpage';
import {
  ALL_SITES,
  FULL_LATER_KEY,
  PENDING_START_KEY,
  permissionNeed,
  startsWithout,
  type PermissionNeed,
} from '@/lib/permissions';
import { createSelect, createSwitch, icon, type Option } from './ui';
import { createModeView } from './vueMode';
import { errorText, type ErrorMoment } from '@/lib/errorText';
import { maskEmail } from '@/lib/maskEmail';
import { canCapture as canCapturePage } from '@/lib/capturable';
import { pageTitle } from '@/lib/pageLine';
import { APPEARANCE_KEY, asAppearance, followAppearance, paintPage, type Appearance } from '@/lib/appearance';

/**
 * Popup de l'extension, variante B (EXT-02 §1.2) : titre, type de capture en liste décrite, espace,
 * options repliables résumées en une ligne, « Démarrer » dans le pied. Contrôles maison (COMP-01).
 */
document.documentElement.lang = lang;
document.title = APP_NAME;
for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]'))
  el.textContent = strings[el.dataset.i18n as keyof typeof strings];
const ICONS = {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CloudOff,
  CircleCheck,
  CircleQuestionMark,
  Crop,
  Ellipsis,
  ExternalLink,
  EyeOff,
  Folder,
  Globe,
  Info,
  Layers,
  ListPlus,
  LoaderCircle,
  LogIn,
  LogOut,
  Mic,
  Monitor,
  Pause,
  Play,
  RotateCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TriangleAlert,
  Webcam,
};
createIcons({ icons: ICONS, attrs: { width: 16, height: 16, 'stroke-width': 2, 'aria-hidden': 'true' } });
for (const svg of document.querySelectorAll<SVGElement>('.pph .ib svg')) {
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, visible: boolean) => ($(id).hidden = !visible);
const app = APP_URL.replace(/\/$/, '');
// Connexion : champ de mot de passe commun (composants.md §20), œil après frappe
$<HTMLInputElement>('password').classList.remove('inp');
enhancePassword($<HTMLInputElement>('password'), { lang });

// ===== En-tête : aide (nouvel onglet) et menu ⋯ =====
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
const menu = $('more-menu');
const menuItems = () =>
  [...menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')].filter(
    (e) => !e.closest('[hidden]'),
  );
function toggleMenu(open: boolean, focus = true) {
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
  }
  if (open) menuItems()[0]?.focus();
  else if (focus) $('more').focus();
}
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

// ===== L60 §1 : modes. « Sandbox » est une sortie de la capture HTML ; « Format mobile » est un réglage =====
type TypeKey = 'clicks' | 'html' | 'video' | 'sandbox';
const MODES: Array<{ key: TypeKey; icon: IconNode; name: keyof typeof strings; desc: keyof typeof strings }> =
  [
    { key: 'clicks', icon: MousePointerClick, name: 'mClicks', desc: 'mClicksD' },
    { key: 'html', icon: Code, name: 'mHtml', desc: 'mHtmlD' },
    { key: 'video', icon: Video, name: 'mVideo', desc: 'mVideoD' },
    { key: 'sandbox', icon: Box, name: 'mSandbox', desc: 'mSandboxD' },
  ];
const isMode = (v: unknown): v is TypeKey => MODES.some((m) => m.key === v);
let htmlVerdict: 'ok' | 'disabled' | 'domain' = 'ok';
let htmlHost = '';
/** Dernier mode utilisé (par personne et par navigateur) : encadré, focus à l'ouverture, Entrée le lance. */
let lastMode: TypeKey | null = null;
/** Mode mis en avant à la place du dernier : Sandbox de l'app, ajout depuis l'éditeur. */
let preferred: TypeKey | null = null;
let chosen: TypeKey = 'clicks';
let size: 'current' | '1440x900' | 'mobile' = 'current';
const typeKey = () => chosen;
const mode = (): CaptureMode =>
  chosen === 'sandbox' ? 'html' : chosen === 'clicks' && size === 'mobile' ? 'mobile' : chosen;

/** Raison d'un mode refusé par la règle « Captures HTML » de l'espace (L49 §2.1) ; la ligne reste visible. */
function modeOff(k: TypeKey): string | null {
  // Recette UX lot E : la vidéo crée toujours une nouvelle démo ; le choix reste visible, grisé
  if (k === 'video') return destKind === 'append' && appendDemo ? strings.videoNewOnly : null;
  if (k !== 'html' && k !== 'sandbox') return null;
  if (htmlVerdict === 'disabled') return strings.offSpace;
  if (htmlVerdict === 'domain') return strings.offDomain.replace('{{domain}}', htmlHost);
  return null;
}
let focusModeOnce = true;
function renderModes() {
  const ul = $('modes');
  const had = (document.activeElement as HTMLElement | null)?.closest?.<HTMLElement>('.mode')?.dataset.mode;
  const top = preferred ?? lastMode;
  ul.replaceChildren(
    ...MODES.map((m) => {
      const off = modeOff(m.key);
      const desc = off ?? strings[m.desc];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = m.key === top ? 'mode is-last' : 'mode';
      b.dataset.mode = m.key;
      // Retours 0.3.3 §2 : « {mode}, {phrase} » (un clic ouvre la vue du mode, il ne démarre plus)
      b.setAttribute(
        'aria-label',
        strings.modeLabel.replace('{{mode}}', strings[m.name]).replace('{{desc}}', desc),
      );
      if (blocked || off) b.setAttribute('aria-disabled', 'true');
      const tile = document.createElement('span');
      tile.className = 'tile';
      tile.append(icon(m.icon, 20));
      const tx = document.createElement('span');
      tx.className = 'tx';
      tx.append(
        Object.assign(document.createElement('b'), { textContent: strings[m.name] }),
        // Espace entre le nom et la phrase : le texte visible est alors contenu dans le nom accessible
        // « {mode}, {phrase} » (règle axe label-content-name-mismatch, commande vocale)
        ' ',
        Object.assign(document.createElement('small'), { textContent: desc }),
      );
      const end =
        m.key === top
          ? Object.assign(document.createElement('kbd'), { textContent: strings.enterKey })
          : icon(ChevronRight, 16);
      end.setAttribute('aria-hidden', 'true');
      b.append(tile, tx, end);
      const li = document.createElement('li');
      li.append(b);
      return li;
    }),
  );
  $('modes-help').textContent = top ? strings.modesHelp : strings.modesHelpFirst;
  syncModeStart();
  const again = had ? ul.querySelector<HTMLElement>(`[data-mode="${had}"]`) : null;
  if (again) again.focus();
  else if (focusModeOnce && !$('setup').hidden) {
    focusModeOnce = false;
    (ul.querySelector<HTMLElement>('.is-last') ?? ul.querySelector<HTMLElement>('.mode'))?.focus();
  }
}
$('modes').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.mode');
  if (!b || b.getAttribute('aria-disabled') === 'true') return;
  openMode(b.dataset.mode as TypeKey);
});

// ===== Retours 0.3.3 §2 (validé le 08/12) : vue du mode, puis « Démarrer » =====
const modeView = createModeView({ onSizeContext: () => paintSize() });
/** « Sur Page test · localhost:54400 », repris dans la vue du mode. */
let pageText = '';
function setModeState(on: boolean) {
  show('mv-head', on);
  show('mv-rows', on);
  show('modes', !on);
  show('modes-help', !on);
  $('setup').querySelector<HTMLElement>('.qh')!.hidden = on;
  $('setup').setAttribute('aria-labelledby', on ? 'mv-t' : 'modes-t');
  syncFeet();
}
/** Pied : « Démarrer » dans la vue du mode, sinon le pied commun (Réglages, « Données vérifiées »). */
function syncFeet() {
  const setup = !$('setup').hidden;
  const inMode = setup && !!modeView.current();
  show('foot-mode', inMode);
  show('foot-setup', !inMode && (setup || !$('dest').hidden || !$('settings').hidden));
  show('settings-btn', !inMode && (setup || !$('dest').hidden || !$('settings').hidden));
}
/** Démarrer : désactivé avec le mode (règle de l'espace, vidéo dans une démo existante, page impossible). */
function syncModeStart() {
  const k = modeView.current();
  if (!k) return;
  const off = modeOff(k);
  const m = MODES.find((x) => x.key === k)!;
  $('mv-desc').textContent = off ?? strings[m.desc];
  if (blocked || off) $('mv-start').setAttribute('aria-disabled', 'true');
  else $('mv-start').removeAttribute('aria-disabled');
}
function openMode(k: TypeKey) {
  const m = MODES.find((x) => x.key === k);
  if (!m) return;
  chosen = k;
  modeView.open({
    key: k,
    name: strings[m.name],
    desc: strings[m.desc],
    icon: icon(m.icon, 20),
    page: pageText,
  });
  // Vues HTML et Sandbox : rappel avant de démarrer (la première page est copiée telle quelle)
  show('mv-tip', k === 'html' || k === 'sandbox');
  setModeState(true);
  syncModeStart();
  // Entrée ouvre la vue, un second Entrée démarre
  $('mv-start').focus();
}
function closeMode(focus = true) {
  const k = modeView.current();
  if (!k) return;
  modeView.close();
  show('notice', false);
  pendingNotice = null;
  setModeState(false);
  if (focus) $('modes').querySelector<HTMLElement>(`[data-mode="${k}"]`)?.focus();
}
$('mv-back').setAttribute('aria-label', strings.back);
$('mv-back').addEventListener('click', () => closeMode());
$('mv-start').addEventListener('click', () => {
  const k = modeView.current();
  if (!k || $('mv-start').getAttribute('aria-disabled') === 'true') return;
  void startMode(k);
});
// Échap revient à la liste des modes (sauf menu ou fenêtre de confirmation ouverts)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !modeView.current() || $('setup').hidden || !menu.hidden) return;
  e.preventDefault();
  closeMode();
});
// Flèches haut et bas : d'un mode à l'autre
$('modes').addEventListener('keydown', (e) => {
  const all = [...$('modes').querySelectorAll<HTMLElement>('.mode')];
  const i = all.indexOf(document.activeElement as HTMLElement);
  if (i < 0) return;
  const to =
    e.key === 'ArrowDown'
      ? all[(i + 1) % all.length]
      : e.key === 'ArrowUp'
        ? all[(i - 1 + all.length) % all.length]
        : e.key === 'Home'
          ? all[0]
          : e.key === 'End'
            ? all[all.length - 1]
            : null;
  if (!to) return;
  e.preventDefault();
  to.focus();
});

// « Sur ExampleCRM · app.example.com » : la bonne page est visée
void browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  let host = '';
  try {
    const u = new URL(tab?.url ?? '');
    if (u.protocol === 'http:' || u.protocol === 'https:') host = u.host;
  } catch {
    /* page sans adresse */
  }
  if (!host) return;
  // Page sans titre (PDF) : le nom du fichier, pas l'adresse entière, qui redirait le site
  const title = pageTitle(tab?.title, tab?.url);
  pageText = title
    ? strings.onPage.replace('{{title}}', title).replace('{{host}}', host)
    : strings.onPage.replace('{{title}} · ', '').replace('{{host}}', host);
  $('page-line').querySelector('span')!.textContent = pageText;
  show('page-line', true);
});

// ===== Réglages de capture (tous mémorisés) =====
const follow = createSwitch($<HTMLButtonElement>('follow'), {
  onChange: (on) => void browser.storage.local.set({ 'fd.follow': on }),
});
const mic = createSwitch($<HTMLButtonElement>('mic'), {
  onChange: (on) => void browser.storage.local.set({ 'fd.mic': on }),
});
// VIDEO-ZOOM-01 §2 : « Son de l'onglet », activé par défaut
const tabAudio = createSwitch($<HTMLButtonElement>('tab-audio'), {
  onChange: (on) => void browser.storage.local.set({ 'fd.tabAudio': on }),
});
const webcam = createSwitch($<HTMLButtonElement>('webcam'), {
  onChange: (on) => void browser.storage.local.set({ 'fd.webcam': on }),
});
// EXT-02 §4.2 : « Flouter en direct », désactivé par défaut
const liveMask = createSwitch($<HTMLButtonElement>('live-mask'), {
  onChange: (on) => void browser.storage.local.set({ 'fd.liveMask': on }),
});
// Sans l'outil de débogage, la taille passe par la fenêtre (README §6.3)
$('size-h').textContent = DEBUGGER
  ? strings.sizeHelpMobile
  : `${strings.sizeHelp} ${strings.tabSizeHelpWindow}`;
const sizeButtons = () => [...$('size').querySelectorAll<HTMLButtonElement>('button')];
function paintSize() {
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
// L64 §3 : rédaction automatique, désactivée (visible) si l'espace n'autorise pas l'IA
let aiAllowed = true;
const autoDraft = createSwitch($<HTMLButtonElement>('auto-draft'), {
  onChange: (on) => {
    if (!aiAllowed) return (autoDraft.checked = false);
    void browser.storage.local.set({ 'fd.autoDraft': on });
  },
});
function paintAutoDraft() {
  $('auto-draft-h').textContent = aiAllowed ? strings.autoDraftHelp : strings.autoDraftOff;
  if (aiAllowed) $('auto-draft').removeAttribute('aria-disabled');
  else {
    $('auto-draft').setAttribute('aria-disabled', 'true');
    autoDraft.checked = false;
  }
}
async function syncAi() {
  const ws = workspace.value;
  if (!ws) return;
  const st = await aiStatus(ws);
  aiAllowed = !!st?.enabled && st.features?.write !== false;
  const saved = (await browser.storage.local.get('fd.autoDraft'))['fd.autoDraft'] === true;
  paintAutoDraft();
  if (aiAllowed) autoDraft.checked = saved;
}
paintAutoDraft();
// L64 §4 : apparence (Système, Clair, Sombre), appliquée tout de suite au popup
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
    lastMode = saved === 'mobile' ? 'clicks' : isMode(saved) ? saved : null;
    const t = r['fd.tabSize'] ?? (saved === 'mobile' && DEBUGGER ? 'mobile' : 'current');
    if (t === 'current' || t === '1440x900' || (t === 'mobile' && DEBUGGER)) size = t;
    follow.checked = r['fd.follow'] === true;
    mic.checked = r['fd.mic'] === true;
    tabAudio.checked = r['fd.tabAudio'] !== false;
    webcam.checked = r['fd.webcam'] === true;
    liveMask.checked = r['fd.liveMask'] === true;
    paintSize();
    renderModes();
  });
function viewport(): { w: number; h: number } {
  return viewportFor('phone' as DeviceKey, false, { w: 390, h: 844 });
}

// ===== Bandeau d'erreur (EXT-02 §1.3) : titre, phrase, action ; « Démarrer » désactivé, jamais masqué =====
type Problem = {
  title?: string;
  text: string;
  retry?: boolean;
  unblock?: boolean;
  blocking?: boolean;
  /** EXT-043-02 : adresse non confirmée, proposer de renvoyer l'e-mail */
  resend?: boolean;
  /**
   * Ton du bandeau quand ce n'est pas une erreur (le rouge est réservé aux vraies erreurs) : bonne nouvelle
   * (vert, coche), attention (ambre, triangle), information (neutre). Annoncé sans urgence (role=status).
   */
  tone?: 'good' | 'warn' | 'info';
};
let blocked = false;
function problem(p: Problem | null) {
  $('error-title').textContent = p?.title ?? '';
  $('error-text').textContent = p ? ` ${p.text} ` : '';
  show('error-retry', !!p?.retry);
  show('error-unblock', !!p?.unblock);
  show('error-resend', !!p?.resend);
  $('error').classList.toggle('err--ok', p?.tone === 'good');
  $('error').classList.toggle('err--warn', p?.tone === 'warn');
  $('error').classList.toggle('err--info', p?.tone === 'info');
  $('error').setAttribute('role', p?.tone ? 'status' : 'alert');
  $('error').hidden = !p;
  blocked = !!p?.blocking;
  // Page impossible à capturer : les 4 lignes restent, désactivées ; destination et aide masquées
  show('dest-row', !blocked);
  show('modes-help', !blocked);
  renderModes();
}
/** P0 : micro ou webcam bloqué par Chrome : « Débloquer » rouvre la page qui explique comment faire. */
const BLOCKED = new Set([strings.micBlocked, strings.camBlocked, strings.bothBlocked]);
/** Erreur technique (Chrome, serveur) : dite en français selon le moment de l'échec, jamais telle quelle (D5). */
const error = (msg: string | null, moment: ErrorMoment = 'start') =>
  problem(msg ? { ...errorText(msg, moment), unblock: BLOCKED.has(msg) } : null);
/** Page système, hors ligne : la capture ne peut pas démarrer d'ici. */
async function checkPage(): Promise<boolean> {
  if (!navigator.onLine) {
    problem({ title: strings.errOfflineTitle, text: strings.errOfflineText, retry: true, blocking: true });
    return false;
  }
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  // Pages internes, boutique de Chrome, PDF : on ne tente pas la capture (lib/capturable.ts)
  if (!tab?.id || !canCapturePage(tab.url)) {
    problem({ title: strings.errPageTitle, text: strings.errPageText, retry: true, blocking: true });
    return false;
  }
  if (blocked) problem(null);
  return true;
}
$('error-retry').addEventListener('click', () => {
  // Bandeau qui ne bloque pas (démarrage refusé par Chrome) : il s'efface, puis la page est revérifiée
  if (!blocked) problem(null);
  void checkPage();
});
$('error-unblock').addEventListener('click', () => void send({ type: 'fd:media-unblock' }));

function send<T>(req: PopupRequest): Promise<T> {
  return browser.runtime.sendMessage(req) as Promise<T>;
}

// ===== Espace : liste seulement s'il y en a plusieurs, sinon le nom seul =====
const workspace = createSelect($<HTMLButtonElement>('workspace'), {
  options: [],
  value: '',
  lead: Building2,
  onChange: () => {
    void loadFills();
    void syncHtmlRule();
    void loadDest();
    void syncAi();
    syncDest();
  },
});
async function loadWorkspaces() {
  const user = await currentUser();
  reportExtension(browser.runtime.getManifest().version);
  const { rows, error: err } = await memberships(user!.id);
  if (err) return error(err, 'load');
  $('logout-mail').textContent = user?.email ?? '';
  spaces = [];
  for (const m of rows) {
    const ws = m.workspace;
    if (ws) spaces.push({ id: ws.id, name: ws.name, role: m.role, members: 0 });
  }
  // Nombre de membres de chaque espace (« 6 membres · Éditeur »)
  if (spaces.length) {
    for (const id of await memberWorkspaces(spaces.map((w) => w.id))) {
      const w = spaces.find((x) => x.id === id);
      if (w) w.members += 1;
    }
  }
  const opts: Option[] = spaces
    .filter((w) => canCapture(w.role))
    .map((w) => ({ value: w.id, label: w.name }));
  workspace.setOptions(opts);
  if (!opts.length) problem({ text: strings.noWorkspace, blocking: true });
  const saved = (await browser.storage.local.get('fd.lastWorkspace'))['fd.lastWorkspace'] as
    string | undefined;
  if (saved) workspace.set(saved);
  $('workspace-one').querySelector('span')!.textContent = opts[0]?.label ?? '';
  renderSpaces();
}

// ===== L64 §1 : espaces dans le menu ⋯ (menuitemradio, espace courant coché, lecteur grisé) =====
type Space = { id: string; name: string; role: string; members: number };
let spaces: Space[] = [];
const canCapture = (role: string) => role === 'editor' || role === 'admin' || role === 'owner';
const roleName = (role: string) =>
  role === 'owner'
    ? strings.roleOwner
    : role === 'admin'
      ? strings.roleAdmin
      : role === 'editor'
        ? strings.roleEditor
        : strings.roleViewer;
function renderSpaces() {
  show('ws-sec', spaces.length > 0 && $('login').hidden);
  $('ws-items').replaceChildren(
    ...spaces.map((w) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitemradio');
      b.tabIndex = -1;
      b.dataset.ws = w.id;
      const on = w.id === workspace.value;
      b.setAttribute('aria-checked', String(on));
      const ok = canCapture(w.role);
      if (!ok) b.setAttribute('aria-disabled', 'true');
      const tile = Object.assign(document.createElement('span'), {
        className: 'wt',
        textContent: w.name.trim().charAt(0).toUpperCase(),
      });
      tile.setAttribute('aria-hidden', 'true');
      const two = document.createElement('span');
      two.className = 'two';
      const meta = ok
        ? (w.members === 1 ? strings.wsMembers_one : strings.wsMembers_other)
            .replace('{{n}}', String(Math.max(1, w.members)))
            .replace('{{role}}', roleName(w.role))
        : strings.wsViewer;
      two.append(
        Object.assign(document.createElement('span'), { textContent: w.name }),
        Object.assign(document.createElement('small'), { textContent: meta }),
      );
      b.append(tile, two);
      if (on) {
        const tick = icon(Check, 16);
        tick.classList.add('tick');
        b.append(tick);
      }
      return b;
    }),
  );
}
$('ws-items').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ws]');
  if (!b || b.getAttribute('aria-disabled') === 'true') return e.stopPropagation();
  // Changer d'espace met à jour la destination et revient aux modes
  workspace.set(b.dataset.ws!, true);
  void browser.storage.local.set({ 'fd.lastWorkspace': b.dataset.ws });
  renderSpaces();
  if ($('recording').hidden && $('login').hidden) view('setup');
});

// L26-04 : démos de l'espace qui ont des étapes « À capturer » (capture guidée). Recette UX lot E : elles
// se choisissent dans « Ajouter à une démo », en tête, avec la pastille « n étapes à capturer »
let fills: FillTarget[] = [];
const fillOf = (id: string | null | undefined) => (id ? fills.find((f) => f.demoId === id) : undefined);
async function loadFills() {
  const ws = workspace.value;
  fills = [];
  if (ws) {
    const byDemo = new Map<string, FillTarget>();
    for (const r of await stepsToFill(ws)) {
      const f = byDemo.get(r.demo_id) ?? { demoId: r.demo_id, title: r.demos?.title ?? '', steps: [] };
      f.steps.push({ id: r.id, title: r.title });
      byDemo.set(r.demo_id, f);
    }
    fills = [...byDemo.values()];
  }
  renderDest();
}
/** « Dans Acme · Nouvelle démo » : espace et démo de destination, en une ligne. */
let addingTitle = '';
function syncDest() {
  const ws = workspace.options().find((o) => o.value === workspace.value)?.label ?? '';
  // « Dans Acme · Ventes · Nouvelle démo », ou la démo où ajouter les étapes
  const demo =
    addingTitle ||
    (destKind === 'append' && appendDemo
      ? appendDemo.title
      : [folderId ? folderName(folderId) : '', strings.fillNew].filter(Boolean).join(' · '));
  const t = $('dest-text');
  t.replaceChildren(
    `${strings.destIn} `,
    Object.assign(document.createElement('b'), { textContent: ws }),
    ` · ${demo}`,
  );
  t.title = `${strings.destIn} ${ws} · ${demo}`;
  $('dest-ws-tile').textContent = ws.trim().charAt(0).toUpperCase();
}

// ===== L64 §2 : vue Destination (dossier d'une nouvelle démo, ou démo où ajouter à la fin) =====
let destKind: 'new' | 'append' = 'new';
let folderId: string | null = null;
let appendDemo: { id: string; title: string } | null = null;
let folders: FolderRow[] = [];
let demosList: DemoRow[] = [];
const foldText = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const folderName = (id: string | null) => folders.find((f) => f.id === id)?.name ?? '';
$('dest-kind').setAttribute('aria-label', strings.destKindLabel);
$<HTMLInputElement>('demo-q').placeholder = strings.demoSearch;
$('demo-q').setAttribute('aria-label', strings.demoSearch);
$('demos').setAttribute('aria-label', strings.demoSearch);

async function loadDest() {
  const ws = workspace.value;
  if (!ws) return;
  const [f, d, saved] = await Promise.all([
    foldersOf(ws),
    demosOf(ws),
    browser.storage.local.get(['fd.destKind', `fd.folder.${ws}`, `fd.appendDemo.${ws}`]),
  ]);
  folders = f;
  demosList = d;
  destKind = saved['fd.destKind'] === 'append' ? 'append' : 'new';
  const sf = saved[`fd.folder.${ws}`] as string | undefined;
  folderId = sf && folders.some((x) => x.id === sf) ? sf : null;
  const sa = saved[`fd.appendDemo.${ws}`] as { id: string; title: string } | undefined;
  appendDemo = sa && (demosList.some((x) => x.id === sa.id) || fillOf(sa.id)) ? sa : null;
  renderDest();
}

function renderDest(focus?: string) {
  for (const b of $('dest-kind').querySelectorAll<HTMLButtonElement>('button')) {
    const on = b.dataset.value === destKind;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  show('folder-field', destKind === 'new');
  show('append-field', destKind === 'append');
  // Une démo à compléter : chaque clic remplit son étape « À capturer » suivante
  $('demos-h').textContent = fillOf(appendDemo?.id) ? strings.fillHelp : strings.appendHelp;
  // L'ajout à une démo existante ne vaut pas pour la vidéo : la ligne Vidéo le dit (grisée)
  renderModes();
  // Arbre des dossiers : « Toutes les démos », puis les dossiers et sous-dossiers (décalés de 24 px)
  const items: HTMLElement[] = [];
  const node = (id: string | null, name: string, count: number, level: number) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'treeitem');
    li.setAttribute('aria-level', String(level));
    li.setAttribute('aria-selected', String(id === folderId));
    li.tabIndex = id === folderId ? 0 : -1;
    li.dataset.folder = id ?? '';
    li.style.paddingLeft = `${10 + (level - 1) * 24}px`;
    li.append(
      icon(Folder, 16),
      Object.assign(document.createElement('span'), { className: 'nm', textContent: name }),
      Object.assign(document.createElement('span'), { className: 'ct', textContent: String(count) }),
    );
    items.push(li);
  };
  node(null, strings.folderAll, demosList.length, 1);
  const walk = (parent: string | null, level: number) => {
    for (const f of folders.filter((x) => x.parent_id === parent)) {
      node(f.id, f.name, demosList.filter((x) => x.folder_id === f.id).length, level);
      walk(f.id, level + 1);
    }
  };
  walk(null, 2);
  $('folders').replaceChildren(...items);
  // Démos modifiables, filtrées par la recherche (sans tenir compte des accents)
  const q = foldText($<HTMLInputElement>('demo-q').value.trim());
  // Démos à compléter en tête (même absentes des 200 plus récentes), puis les autres
  const all = [
    ...fills.map(
      (f) =>
        demosList.find((x) => x.id === f.demoId) ?? {
          id: f.demoId,
          title: f.title,
          folder_id: null,
          steps: f.steps.length,
        },
    ),
    ...demosList.filter((x) => !fillOf(x.id)),
  ];
  const shown = all.filter((x) => !q || foldText(x.title).includes(q));
  $('demos').replaceChildren(
    ...(shown.length
      ? shown.map((x) => {
          const li = document.createElement('li');
          li.setAttribute('role', 'option');
          const on = x.id === appendDemo?.id;
          li.setAttribute('aria-selected', String(on));
          li.tabIndex = on || (!appendDemo && x === shown[0]) ? 0 : -1;
          li.dataset.demo = x.id;
          const two = document.createElement('span');
          two.className = 'two';
          two.append(
            Object.assign(document.createElement('span'), { textContent: x.title }),
            Object.assign(document.createElement('small'), {
              textContent: (x.steps === 1 ? strings.demoMeta_one : strings.demoMeta_other)
                .replace('{{folder}}', folderName(x.folder_id) || strings.folderAll)
                .replace('{{n}}', String(x.steps)),
            }),
          );
          li.append(two);
          const todo = fillOf(x.id)?.steps.length ?? 0;
          if (todo)
            li.append(
              Object.assign(document.createElement('span'), {
                className: 'todo',
                textContent: (todo === 1 ? strings.toCapture_one : strings.toCapture_other).replace(
                  '{{n}}',
                  String(todo),
                ),
              }),
            );
          if (on) li.append(icon(Check, 16));
          return li;
        })
      : [Object.assign(document.createElement('li'), { className: 'none', textContent: strings.demoNone })]),
  );
  syncDest();
  if (focus) document.querySelector<HTMLElement>(focus)?.focus();
}
const saveDest = () => {
  const ws = workspace.value;
  void browser.storage.local.set({
    'fd.destKind': destKind,
    [`fd.folder.${ws}`]: folderId,
    [`fd.appendDemo.${ws}`]: appendDemo,
  });
};
$('dest-kind').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  destKind = b.dataset.value === 'append' ? 'append' : 'new';
  saveDest();
  renderDest(`#dest-kind [data-value="${destKind}"]`);
});
$('dest-kind').addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  destKind = destKind === 'new' ? 'append' : 'new';
  saveDest();
  renderDest(`#dest-kind [data-value="${destKind}"]`);
});
/**
 * Retours client 0.3.3 : choisir un dossier ou une démo ramène à la vue précédente, la destination à jour
 * (avant : une simple coche, puis « Retour » à la main). Le focus revient sur « Changer ».
 */
const backFromDest = () => {
  view('setup');
  $('dest-change').focus();
  // La ligne destination à jour est surlignée 1,2 s (fond et bord primaires)
  const row = $('dest-row');
  row.classList.remove('is-flash');
  void row.offsetWidth;
  row.classList.add('is-flash');
  setTimeout(() => row.classList.remove('is-flash'), 1200);
};
const pickFolder = (li: HTMLElement) => {
  folderId = li.dataset.folder || null;
  saveDest();
  renderDest();
  backFromDest();
};
$('folders').addEventListener('click', (e) => {
  const li = (e.target as HTMLElement).closest<HTMLElement>('[role=treeitem]');
  if (li) pickFolder(li);
});
const pickDemo = (li: HTMLElement) => {
  const d = demosList.find((x) => x.id === li.dataset.demo);
  const f = fillOf(li.dataset.demo);
  if (!d && !f) return;
  appendDemo = d ? { id: d.id, title: d.title } : { id: f!.demoId, title: f!.title };
  saveDest();
  renderDest();
  backFromDest();
};
$('demos').addEventListener('click', (e) => {
  const li = (e.target as HTMLElement).closest<HTMLElement>('[role=option]');
  if (li) pickDemo(li);
});
// Clavier : flèches haut et bas d'une ligne à l'autre, Entrée ou Espace choisit
for (const [id, sel, pick] of [
  ['folders', '[role=treeitem]', pickFolder],
  ['demos', '[role=option]', pickDemo],
] as const)
  $(id).addEventListener('keydown', (e) => {
    const all = [...$(id).querySelectorAll<HTMLElement>(sel)];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      return pick(all[i]!);
    }
    const to = e.key === 'ArrowDown' ? all[i + 1] : e.key === 'ArrowUp' ? all[i - 1] : null;
    if (!to) return;
    e.preventDefault();
    all[i]!.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
  });
$('demo-q').addEventListener('input', () => renderDest());
// « Changer » de la ligne Espace : la liste des espaces du menu ⋯
$('dest-ws-change').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMenu(true);
});

/**
 * L49 §2.1 : réglage « Captures HTML » de l'espace. Hors réglage, « HTML guidée » et « Sandbox » restent
 * visibles et désactivées, avec la raison ; la capture d'écran reste proposée. Le serveur refuse de toute façon.
 */
async function syncHtmlRule() {
  const ws = workspace.value;
  const [setting, [tab]] = await Promise.all([
    ws ? htmlCaptureSetting(ws) : Promise.resolve(undefined),
    browser.tabs.query({ active: true, currentWindow: true }),
  ]);
  const rule = parseHtmlCapture(setting);
  htmlHost = '';
  try {
    const u = new URL(tab?.url ?? '');
    if (u.protocol === 'http:' || u.protocol === 'https:') htmlHost = u.hostname;
  } catch {
    /* onglet sans adresse : seul le mode « désactivées » s'applique ici */
  }
  htmlVerdict = rule.mode === 'disabled' || htmlHost ? htmlCaptureVerdict(rule, htmlHost) : 'ok';
  renderModes();
}

// ===== Vues : connexion, réglage de la capture, réglages de l'extension, capture en cours =====
type View = 'login' | 'setup' | 'dest' | 'settings' | 'recording';
function view(v: View) {
  // Vue du mode : les réglages déplacés reviennent aux Réglages avant toute autre vue que la destination
  if (v !== 'setup' && v !== 'dest') closeMode(false);
  for (const id of ['login', 'setup', 'dest', 'settings', 'recording']) show(id, id === v);
  show('foot-login', v === 'login');
  // Pied commun aux vues de la capture : Réglages, « Données vérifiées »
  show('foot-setup', v === 'setup' || v === 'dest' || v === 'settings');
  // Engrenage : connecté, sur l'accueil, le choix de démo et les Réglages (pressé tant qu'ils sont ouverts)
  show('settings-btn', v === 'setup' || v === 'dest' || v === 'settings');
  $('settings-btn').setAttribute('aria-pressed', String(v === 'settings'));
  syncFeet();
  show('foot-recording', v === 'recording');
  // Hors session : ni réglages ni déconnexion dans le menu
  show('open-settings', v !== 'login');
  show('logout', v !== 'login');
  show('logout-sep', v !== 'login');
  show('ws-sec', v !== 'login' && spaces.length > 0);
}

const unsent = createUnsentCard({
  spaceName: (id) => spaces.find((s) => s.id === id)?.name ?? '',
  onGone: () => void render(),
});

/**
 * Ce qui est lié au compte et n'a plus lieu d'être après « Se déconnecter » (revue de sécurité du 24/12) :
 * cible d'un ajout depuis l'éditeur, rattachement à un Sandbox, série de pages liées, dernier espace choisi.
 * Une capture gardée n'est PAS effacée : elle reste pour son compte, cachée aux autres (lib/unsent.ts).
 */
const ACCOUNT_KEYS = ['fd.addTarget', 'fd.attach', 'fd.linkedSeries', 'fd.lastWorkspace'];

/** Vrai tant que l'extension se sait connectée : sert à dire « Votre session TutoClick a été fermée » une seule fois. */
const SIGNED_IN_KEY = 'fd.signedIn';
let aliveChecked = false;
/** Écran de connexion ; si la session a disparu sans « Se déconnecter » ici, on le dit. */
async function signedOut() {
  view('login');
  await connect.sync();
  const was = (await browser.storage.local.get(SIGNED_IN_KEY))[SIGNED_IN_KEY] === true;
  if (!was) return;
  await browser.storage.local.remove(SIGNED_IN_KEY);
  // Information, pas une erreur ; le focus va au premier champ du formulaire
  problem({ text: strings.signedOutElsewhere, tone: 'info' });
  $('email').focus();
}

async function render() {
  const status = await send<RecordingStatus>({ type: 'fd:status' });
  error(status.lastError, status.recording ? 'capture' : 'start');
  if (status.recording) {
    view('recording');
    $('count').textContent = stepsCaptured(status.steps);
    $('rec-label').textContent = status.paused ? strings.paused : strings.recording;
    $('rec-label').classList.toggle('paused', status.paused);
    $('pause-label').textContent = status.paused ? strings.resume : strings.pause;
    // EXT-02 §8.3 : capture lancée depuis l'éditeur : carte de cible, « Annuler l'ajout »
    const add = status.addTo;
    show('target', !!add);
    if (add) {
      $('target-title').textContent = (add.after ? strings.addCardAfter : strings.addCardStart)
        .replace('{{demo}}', add.title)
        .replace('{{n}}', String(add.after?.n ?? ''));
      $('target-after').textContent = add.after?.title ?? '';
    }
    $('cancel-label').textContent = add ? strings.addCancel : strings.cancel;
    const ico = $('pause').querySelector('svg');
    if (ico && ico.dataset.state !== String(status.paused)) {
      const fresh = document.createElement('i');
      fresh.setAttribute('data-lucide', status.paused ? 'play' : 'pause');
      ico.replaceWith(fresh);
      createIcons({
        icons: ICONS,
        attrs: {
          width: 16,
          height: 16,
          'stroke-width': 2,
          'aria-hidden': 'true',
          'data-state': String(status.paused),
        },
      });
    }
    return;
  }
  if (!(await hasSession())) return signedOut();
  // Une fois par ouverture : la session vaut-elle encore ? (déconnexion faite dans l'app)
  if (!aliveChecked) {
    aliveChecked = true;
    if (!(await sessionAlive())) return signedOut();
  }
  connect.hide();
  void browser.storage.local.set({ [SIGNED_IN_KEY]: true });
  if ($('settings').hidden && $('dest').hidden) view('setup');
  await loadWorkspaces();
  // Capture gardée et pas encore envoyée : la carte passe avant tout le reste de l'accueil
  await unsent.sync();
  await Promise.all([loadFills(), syncHtmlRule(), loadDest(), syncAi()]);
  await syncAttach();
  await checkPage();
}

/** EXT-CONNECT : onglet ouvert depuis un Sandbox de l'app : capture HTML et espace du Sandbox présélectionnés. */
async function syncAttach() {
  const pendingAttach = (await browser.storage.local.get('fd.attach'))['fd.attach'] as
    PendingAttach | undefined;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const a = attachFor(pendingAttach, tab?.url, Date.now());
  // EXT-02 §8 : cible posée par l'éditeur, en attente du démarrage (accès au site à accorder)
  const add = liveTarget(
    (await browser.storage.local.get(ADD_KEY))[ADD_KEY] as AddTarget | undefined,
    Date.now(),
  );
  const adding = add?.state === 'pending' ? add : null;
  $('attach-note').textContent = adding
    ? strings.addNote.replace('{{demo}}', adding.title)
    : strings.attachNote;
  show('attach-note', !!a || !!adding);
  addingTitle = adding?.title ?? '';
  preferred = null;
  if (adding) {
    if (workspace.options().some((o) => o.value === adding.workspaceId))
      workspace.set(adding.workspaceId, true);
    // La cible de l'éditeur vaut pour les captures d'écran
    preferred = 'clicks';
  }
  if (a) {
    if (workspace.options().some((o) => o.value === a.workspaceId)) workspace.set(a.workspaceId, true);
    if (htmlVerdict === 'ok') preferred = 'sandbox';
  }
  syncDest();
  renderModes();
}

// ===== Réglages de l'extension (EXT-02 §5) : cadre par défaut des captures, réglé par chaque personne =====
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
$('dest-back').setAttribute('aria-label', strings.back);
$('dest-change').setAttribute('aria-label', strings.destChangeLabel);
let prefsFrom: HTMLElement = $('settings-btn');
const openPrefs = (from: HTMLElement) => {
  prefsFrom = from;
  view('settings');
  // Popup A §3 : le focus va au titre « Réglages de capture », par l'engrenage comme par le menu ⋯
  $('settings-t').focus();
};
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
$('dest-change').addEventListener('click', () => {
  view('dest');
  $('dest-back').focus();
});
$('dest-back').addEventListener('click', () => {
  view('setup');
  $('dest-change').focus();
});

// ===== Connexion et déconnexion (confirmation pendant une capture) =====
$<HTMLAnchorElement>('signup-link').href = `${app}/#/signup`;
// EXT-043-01 : sans mot de passe (compte créé avec Google) ou mot de passe oublié, l'issue est dans l'app
$<HTMLAnchorElement>('forgot-link').href = `${app}/#/forgot-password`;
$<HTMLAnchorElement>('profile-link').href = `${app}/#/settings/profile`;
// Second temps d'EXT-043-01 : l'accord se donne dans l'app, l'extension reçoit sa propre session
// e2e seulement (build WXT_E2E=1) : « ?connect=0 » montre le popup tel qu'il est sans la page de l'app
const connectOff =
  import.meta.env.WXT_E2E === '1' && new URLSearchParams(location.search).get('connect') === '0';
const connect = createConnectView({
  enabled: APP_CONNECT && !connectOff,
  // Demande expirée : attention (ambre), le focus revient sur le bouton
  notice: (text) => {
    problem(text ? { text, tone: 'warn' } : null);
    if (text) $('connect-app').focus();
  },
  onSession: () => void render(),
});
// EXT-043-04 : ce que veut dire « Données vérifiées »
$('verified').title = strings.verifiedHelp;
$('verified').setAttribute('aria-label', `${strings.verified}. ${strings.verifiedHelp}`);

// EXT-043-02 : renvoyer l'e-mail de confirmation. Le bandeau le dit 60 s, bouton désactivé pendant ce temps.
const RESEND_WAIT = 60_000;
let resendTimer: ReturnType<typeof setTimeout> | undefined;
$('error-resend').addEventListener('click', async () => {
  const button = $<HTMLButtonElement>('error-resend');
  const email = $<HTMLInputElement>('email').value.trim();
  if (!email || button.disabled) return;
  button.disabled = true;
  const err = await resendConfirmation(email);
  if (err) {
    button.disabled = false;
    return problem({ ...errorText(err, 'login'), resend: true });
  }
  const sent = strings.resentTo.replace('{{email}}', maskEmail(email));
  problem({ text: sent, resend: true, tone: 'good' });
  clearTimeout(resendTimer);
  resendTimer = setTimeout(() => {
    button.disabled = false;
    // Le bandeau dit encore « E-mail renvoyé » : le message d'origine revient, l'e-mail peut être renvoyé
    if (!$('error').hidden && $('error-text').textContent?.trim() === sent)
      error('Email not confirmed', 'login');
  }, RESEND_WAIT);
});

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  error(null);
  const form = e.currentTarget as HTMLFormElement;
  const invalid = [...form.querySelectorAll<HTMLInputElement>('input')].find((i) => !i.checkValidity());
  if (invalid) {
    invalid.focus();
    // Texte de l'extension, affiché tel quel (pas une erreur technique à traduire)
    return problem({ text: invalid.type === 'email' ? strings.email + ' ?' : strings.password + ' ?' });
  }
  const err = await signIn($<HTMLInputElement>('email').value, $<HTMLInputElement>('password').value);
  if (err) return error(err, 'login');
  await render();
});

$('logout').addEventListener('click', async () => {
  // L64 §1 : pendant une capture, la déconnexion demande une confirmation
  if (!$('recording').hidden) {
    show('logout-ask', true);
    $('logout-no').focus();
    return;
  }
  await browser.storage.local.remove([SIGNED_IN_KEY, ...ACCOUNT_KEYS]);
  await browser.storage.session.remove(['fd.connect', 'fd.sendState']);
  await signOut();
  await render();
});
$('logout-no').addEventListener('click', () => show('logout-ask', false));
$('logout-yes').addEventListener('click', async () => {
  show('logout-ask', false);
  await send({ type: 'fd:cancel' });
  await browser.storage.local.remove([SIGNED_IN_KEY, ...ACCOUNT_KEYS]);
  await browser.storage.session.remove(['fd.connect', 'fd.sendState']);
  await signOut();
  await render();
});

// ===== EXT-STORE §6 : autorisations facultatives (debugger, accès aux sites), demandées au démarrage =====
let need: PermissionNeed = { debugger: null, sites: false };
// Mobile passe par le mode « mobile » (captures d'écran) ; ailleurs, la taille actuelle
const sizeKey = () => (size === '1440x900' ? '1440x900' : 'current');
async function currentNeed(): Promise<PermissionNeed> {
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
function denied(text: string | null, again: string | null = null) {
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
function permView(n: PermissionNeed, st: PermState) {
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
function hidePanel() {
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
/** Sous le type : « Format mobile » ou page entière déjà refusés (le choix de la personne reste intact). */
async function refreshDenied() {
  const n = await currentNeed();
  const later = !!(await browser.storage.local.get(FULL_LATER_KEY))[FULL_LATER_KEY];
  const hasDebugger = await browser.permissions.contains({ permissions: ['debugger'] });
  if (mode() === 'clicks' && later && !hasDebugger) denied(strings.dbgDeniedFull, strings.dbgAllowFull);
  else if (!n.debugger) denied(null);
}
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

// ===== Démarrage : un clic sur un mode =====
let starting = false;
async function startMode(k: TypeKey) {
  if (starting) return;
  chosen = k;
  // Avertissement HTML (L49) : une seule fois, dans le popup, avant la première capture HTML ou Sandbox
  if ((k === 'html' || k === 'sandbox') && !(await browser.storage.local.get(NOTICE_KEY))[NOTICE_KEY]) {
    pendingNotice = k;
    show('notice', true);
    // Un seul bouton principal à l'écran : celui de l'avertissement remplace « Démarrer » le temps du rappel
    show('foot-mode', false);
    $('notice-ok').focus();
    return;
  }
  starting = true;
  try {
    if (!(await checkPage())) return;
    error(null);
    need = await currentNeed();
    if (need.debugger || need.sites) {
      // r078 : la capture attendue est posée avant la fenêtre de Chrome (le service la démarre à l'accord)
      const req = await startRequest(true);
      if (!req) return;
      await browser.storage.local.set({ [PENDING_START_KEY]: { req, at: Date.now() } });
      return permView(need, 'ask');
    }
    await startCapture(true);
  } catch (err) {
    error((err as Error).message);
  } finally {
    starting = false;
  }
}
const NOTICE_KEY = 'fd.htmlNoticeOk';
let pendingNotice: TypeKey | null = null;
$('notice-ok').addEventListener('click', () => {
  if (!pendingNotice) return;
  const k = pendingNotice;
  pendingNotice = null;
  show('notice', false);
  void browser.storage.local.set({ [NOTICE_KEY]: true }).then(() => startMode(k));
});

/** Message de démarrage de la capture ; sans `debugger`, la taille d'onglet reste celle de l'onglet (README §6.3). */
async function startRequest(
  hasDebugger: boolean,
): Promise<Extract<PopupRequest, { type: 'fd:start' }> | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) {
    await checkPage();
    return null;
  }
  const workspaceId = workspace.value;
  const m = mode();
  // « HTML guidée » ou « Sandbox » : la vérification présélectionne cette sortie
  await browser.storage.local.set({
    'fd.lastWorkspace': workspaceId,
    'fd.lastMode': chosen,
    'fd.htmlKind': typeKey() === 'sandbox' ? 'sandbox' : typeKey() === 'html' ? 'guided' : null,
  });
  let streamId: string | undefined;
  if (m === 'video') {
    // L'identifiant du flux s'obtient depuis un geste dans la popup (onglet courant uniquement)
    streamId = await (
      browser as unknown as {
        tabCapture: { getMediaStreamId(o: { targetTabId: number }): Promise<string> };
      }
    ).tabCapture.getMediaStreamId({ targetTabId: tab.id });
  }
  return {
    type: 'fd:start',
    workspaceId,
    // La démo prend le titre de l'onglet ; elle se renomme dans l'éditeur
    title: (tab.title ?? '').trim().slice(0, 160),
    tabId: tab.id,
    mode: m,
    streamId,
    mic: m === 'video' && mic.checked,
    tabAudio: m === 'video' && tabAudio.checked,
    webcam: m === 'video' && webcam.checked,
    liveMask: m === 'video' && liveMask.checked,
    viewport: m === 'mobile' ? viewport() : undefined,
    followTabs: m !== 'video' && follow.checked,
    // Démo à compléter choisie dans « Ajouter à une démo » : capture guidée de ses étapes « À capturer »
    fill: m === 'clicks' && destKind === 'append' ? (fillOf(appendDemo?.id) ?? null) : null,
    // L64 §2 : dossier de la nouvelle démo, ou démo existante (étapes à la fin)
    folderId: destKind === 'new' ? folderId : null,
    appendDemo: destKind === 'append' ? appendDemo : null,
    autoDraft: aiAllowed && autoDraft.checked && (m === 'clicks' || m === 'mobile'),
    size:
      (m === 'clicks' || m === 'html') && hasDebugger
        ? tabSize(sizeKey() as TabSizeKey, { w: 0, h: 0 })
        : null,
    // e2e seulement (build WXT_E2E=1) : barre simulée muette ou refusée, pour voir l'attente du démarrage
    ...(import.meta.env.WXT_E2E === '1' && e2eFakeBar() ? { fakeBar: e2eFakeBar() } : {}),
  };
}
function e2eFakeBar(): 'refused' | 'silent' | undefined {
  const v = sessionStorage.getItem('fd.e2e.fakeBar');
  return v === 'refused' || v === 'silent' ? v : undefined;
}
/** Démarre la capture depuis le popup. */
/** Délai avant de montrer l'attente : en dessous, la capture démarre sans que rien ne clignote. */
const START_WAIT_MS = 500;
/**
 * Attente du démarrage (la barre peut mettre jusqu'à 5 s à répondre, popup resté ouvert) : le bouton
 * « Démarrer » laisse la place au bouton occupé « Démarrage… » de l'encart d'autorisation, et les réglages
 * du mode ne répondent plus. Popup rouvert après coup : il montre directement l'état final.
 */
function setStartWait(on: boolean) {
  if (on) $('setup').setAttribute('aria-busy', 'true');
  else $('setup').removeAttribute('aria-busy');
  $('mv-rows').inert = on;
  $('dest-row').inert = on;
  ($('mv-back') as HTMLButtonElement).disabled = on;
  // Désactivés À L'ŒIL aussi (recette UX) : un réglage qui a l'air actif mais ne répond pas fait croire à
  // une panne. Seuls ceux que l'attente a désactivés sont rétablis ensuite.
  const controls = '#mv-back, #dest-row button, #mv-rows :is(button, [role="switch"], [role="radio"], input)';
  for (const c of $('setup').querySelectorAll<HTMLElement>(controls)) {
    if (on && c.getAttribute('aria-disabled') !== 'true') {
      c.setAttribute('aria-disabled', 'true');
      c.dataset.wait = '1';
    } else if (!on && c.dataset.wait) {
      c.removeAttribute('aria-disabled');
      delete c.dataset.wait;
    }
  }
  if (on) {
    show('foot-mode', false);
    show('foot-perm', true);
  } else if ($('perm').hidden) {
    show('foot-perm', false);
    syncFeet();
  }
}
async function startCapture(hasDebugger: boolean) {
  error(null);
  let wait: ReturnType<typeof setTimeout> | undefined;
  try {
    const req = await startRequest(hasDebugger);
    if (!req) return;
    wait = setTimeout(() => setStartWait(true), START_WAIT_MS);
    await send(req);
    clearTimeout(wait);
    setStartWait(false);
    await render();
  } catch (err) {
    error((err as Error).message);
  } finally {
    clearTimeout(wait);
    setStartWait(false);
  }
}

// ===== Capture en cours : Pause / Reprendre, Annuler la capture, Terminer =====
$('pause').addEventListener('click', async () => {
  await send({ type: 'fd:pause' });
  await render();
});

// Annuler la capture : confirmation dans le popup (pas de fenêtre du navigateur)
$('cancel').addEventListener('click', () => {
  show('cancel-ask', true);
  $('cancel-no').focus();
});
$('cancel-no').addEventListener('click', () => {
  show('cancel-ask', false);
  $('cancel').focus();
});
$('cancel-yes').addEventListener('click', async () => {
  show('cancel-ask', false);
  await send({ type: 'fd:cancel' });
  await render();
});

$('stop').addEventListener('click', async () => {
  await send({ type: 'fd:stop' });
  window.close();
});

// ===== Démarrage du popup : premier rendu, puis mise à jour régulière de l'état =====
void render();
setInterval(() => {
  if (!$('recording').hidden) void render();
}, 1000);
