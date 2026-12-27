import { browser } from 'wxt/browser';
import { Box, ChevronRight, Code, MousePointerClick, Video, type IconNode } from 'lucide';
import { htmlCaptureVerdict, parseHtmlCapture } from '@flowdsiml/core';
import type { CaptureMode } from '@/lib/messages';
import { strings } from '@/lib/i18n';
import { htmlCaptureSetting } from '@/lib/popupData';
import { pageTitle } from '@/lib/pageLine';
import { $, show } from './base';
import { icon } from './ui';
import { createModeView } from './vueMode';
import { menu } from './menuPlus';
import { blocked } from './bandeau';
import { paintSize, size } from './reglagesCapture';
import { paintMicLine } from './micro';
import { workspace } from './espaces';
import { appendDemo, destKind } from './destination';
import { dropNotice, startMode } from './demarrage';

/**
 * Modes de capture du popup : la liste des quatre modes, la vue d'un mode (« Démarrer »), et la règle
 * « Captures HTML » de l'espace qui peut en désactiver deux.
 */

// ===== L60 §1 : modes. « Sandbox » est une sortie de la capture HTML ; « Format mobile » est un réglage =====
export type TypeKey = 'clicks' | 'html' | 'video' | 'sandbox';
export const MODES: Array<{
  key: TypeKey;
  icon: IconNode;
  name: keyof typeof strings;
  desc: keyof typeof strings;
}> = [
  { key: 'clicks', icon: MousePointerClick, name: 'mClicks', desc: 'mClicksD' },
  { key: 'html', icon: Code, name: 'mHtml', desc: 'mHtmlD' },
  { key: 'video', icon: Video, name: 'mVideo', desc: 'mVideoD' },
  { key: 'sandbox', icon: Box, name: 'mSandbox', desc: 'mSandboxD' },
];
export const isMode = (v: unknown): v is TypeKey => MODES.some((m) => m.key === v);
export let htmlVerdict: 'ok' | 'disabled' | 'domain' = 'ok';
let htmlHost = '';
/** Dernier mode utilisé (par personne et par navigateur) : encadré, focus à l'ouverture, Entrée le lance. */
export let lastMode: TypeKey | null = null;
/** Mode mis en avant à la place du dernier : Sandbox de l'app, ajout depuis l'éditeur. */
export let preferred: TypeKey | null = null;
export let chosen: TypeKey = 'clicks';
export const typeKey = () => chosen;
export const mode = (): CaptureMode =>
  chosen === 'sandbox' ? 'html' : chosen === 'clicks' && size === 'mobile' ? 'mobile' : chosen;

/** Raison d'un mode refusé par la règle « Captures HTML » de l'espace (L49 §2.1) ; la ligne reste visible. */
export function modeOff(k: TypeKey): string | null {
  // Recette UX lot E : la vidéo crée toujours une nouvelle démo ; le choix reste visible, grisé
  if (k === 'video') return destKind === 'append' && appendDemo ? strings.videoNewOnly : null;
  if (k !== 'html' && k !== 'sandbox') return null;
  if (htmlVerdict === 'disabled') return strings.offSpace;
  if (htmlVerdict === 'domain') return strings.offDomain.replace('{{domain}}', htmlHost);
  return null;
}
let focusModeOnce = true;
export function renderModes() {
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
/** Changés par d'autres fichiers du popup : démarrage, réglages relus à l'ouverture, cible posée par l'app. */
export const setChosen = (k: TypeKey) => (chosen = k);
export const setLastMode = (k: TypeKey | null) => (lastMode = k);
export const setPreferred = (k: TypeKey | null) => (preferred = k);

// ===== Retours 0.3.3 §2 (validé le 08/12) : vue du mode, puis « Démarrer » =====
export let modeView!: ReturnType<typeof createModeView>;
/** « Sur Page test · localhost:54400 », repris dans la vue du mode. */
export let pageText = '';
export function setModeState(on: boolean) {
  show('mv-head', on);
  show('mv-rows', on);
  show('modes', !on);
  show('modes-help', !on);
  $('setup').querySelector<HTMLElement>('.qh')!.hidden = on;
  // 0.4.25 (P3-7) : l'encart « Démo envoyée » est celui de l'accueil, pas de la vue d'un mode
  $('sent').classList.toggle('is-away', on);
  $('setup').setAttribute('aria-labelledby', on ? 'mv-t' : 'modes-t');
  syncFeet();
}
/** Pied : « Démarrer » dans la vue du mode, sinon le pied commun (Réglages, « Vérification avant l’envoi »). */
export function syncFeet() {
  const setup = !$('setup').hidden;
  const inMode = setup && !!modeView.current();
  show('foot-mode', inMode);
  show('foot-setup', !inMode && (setup || !$('dest').hidden || !$('settings').hidden));
  show('settings-btn', !inMode && (setup || !$('dest').hidden || !$('settings').hidden));
}
/** Démarrer : désactivé avec le mode (règle de l'espace, vidéo dans une démo existante, page impossible). */
export function syncModeStart() {
  const k = modeView.current();
  if (!k) return;
  const off = modeOff(k);
  const m = MODES.find((x) => x.key === k)!;
  $('mv-desc').textContent = off ?? strings[m.desc];
  if (blocked || off) $('mv-start').setAttribute('aria-disabled', 'true');
  else $('mv-start').removeAttribute('aria-disabled');
}
export function openMode(k: TypeKey) {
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
export function closeMode(focus = true) {
  const k = modeView.current();
  if (!k) return;
  modeView.close();
  show('notice', false);
  dropNotice();
  setModeState(false);
  if (focus) $('modes').querySelector<HTMLElement>(`[data-mode="${k}"]`)?.focus();
}

// ===== Règle « Captures HTML » de l'espace =====
/**
 * L49 §2.1 : réglage « Captures HTML » de l'espace. Hors réglage, « HTML guidée » et « Sandbox » restent
 * visibles et désactivées, avec la raison ; la capture d'écran reste proposée. Le serveur refuse de toute façon.
 */
export async function syncHtmlRule() {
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

// ===== Mise en place : clics et clavier de la liste et de la vue du mode, ligne « Sur … » =====
export function initModes() {
  $('modes').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.mode');
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    openMode(b.dataset.mode as TypeKey);
  });
  modeView = createModeView({ onSizeContext: () => paintSize(), onVideo: (v) => paintMicLine(v) });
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
}
