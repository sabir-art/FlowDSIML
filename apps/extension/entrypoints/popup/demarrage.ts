import { browser } from 'wxt/browser';
import type { PopupRequest } from '@/lib/messages';
import { tabSize, type TabSizeKey } from '@/lib/fullpage';
import { PENDING_START_KEY } from '@/lib/permissions';
import { $, send, show } from './base';
import { checkPage, error } from './bandeau';
import { chosen, mode, setChosen, syncFeet, typeKey, type TypeKey } from './modes';
import { aiAllowed, autoDraft, follow, liveMask, mic, tabAudio, viewport, webcam } from './reglagesCapture';
import { workspace } from './espaces';
import { appendDemo, destKind, fillOf, folderId } from './destination';
import { currentNeed, permView, setNeed, sizeKey } from './autorisations';
import { render } from './accueil';
import { micBlocked } from './micro';

/** Démarrage d'une capture depuis le popup : avertissement HTML, autorisations, message au service, attente. */

// ===== Démarrage : un clic sur un mode =====
let starting = false;
export async function startMode(k: TypeKey) {
  if (starting) return;
  setChosen(k);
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
    const need = setNeed(await currentNeed());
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
export let pendingNotice: TypeKey | null = null;
/** La vue du mode se ferme : l'avertissement en attente ne vaut plus. */
export const dropNotice = () => (pendingNotice = null);

// ===== Message de démarrage, attente de la barre =====
/** Message de démarrage de la capture ; sans `debugger`, la taille d'onglet reste celle de l'onglet (README §6.3). */
export async function startRequest(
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
    // Micro bloqué par Chrome : la vidéo part sans voix (dit au-dessus du bouton), sans page d'autorisation
    mic: m === 'video' && mic.checked && !micBlocked(),
    micRefused: m === 'video' && mic.checked && micBlocked(),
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
export async function startCapture(hasDebugger: boolean) {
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

// ===== Mise en place : « J'ai compris » de l'avertissement HTML =====
export function initStart() {
  $('notice-ok').addEventListener('click', () => {
    if (!pendingNotice) return;
    const k = pendingNotice;
    pendingNotice = null;
    show('notice', false);
    void browser.storage.local.set({ [NOTICE_KEY]: true }).then(() => startMode(k));
  });
}
