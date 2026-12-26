import { browser } from 'wxt/browser';
import { DEBUGGER } from '@/lib/config';
import { captureMobile, dbg, stopEmulation } from '@/lib/devtools';
import { fullHeight } from '@/lib/fullpage';
import type { ClickPayload, RecordingStatus, TrackedTab } from '@/lib/messages';
import { getState, setState } from '@/lib/recordingState';

// ===== L25-01 : taille de l'onglet, capture pleine page, onglets suivis =====
/** Attache le protocole DevTools à un onglet (une fois) ; false si impossible (DevTools ouvert…). */
async function attach(tabId: number): Promise<boolean> {
  const s = await getState();
  if (s.debugged?.includes(tabId)) return true;
  // Option B : pas de protocole DevTools dans la version de la boutique
  if (!DEBUGGER) return false;
  try {
    await dbg().attach({ tabId }, '1.3');
  } catch {
    return false;
  }
  await setState({ debugged: [...((await getState()).debugged ?? []), tabId] });
  return true;
}
/** Prépare un onglet suivi : taille imposée ou émulation mobile, protocole pour la page entière. */
export async function prepareTab(tabId: number, s: RecordingStatus) {
  if (s.mode === 'mobile' && s.viewport) {
    if (await attach(tabId)) {
      await dbg().sendCommand({ tabId }, 'Emulation.setDeviceMetricsOverride', {
        width: s.viewport.w,
        height: s.viewport.h,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await dbg().sendCommand({ tabId }, 'Emulation.setTouchEmulationEnabled', {
        enabled: true,
        maxTouchPoints: 5,
      });
    }
    return;
  }
  // Option B : la taille d'onglet passe par la fenêtre (inexacte de quelques pixels), le premier onglet seulement
  if (!DEBUGGER) {
    if (s.size && !s.restoreWindow) await resizeWindow(tabId, s.size);
    return;
  }
  // Capture à chaque clic : le protocole sert aussi à la capture pleine page
  const need = !!s.size || s.mode === 'clicks';
  if (!need || !(await attach(tabId))) return;
  if (s.size)
    await dbg()
      .sendCommand({ tabId }, 'Emulation.setDeviceMetricsOverride', {
        width: s.size.w,
        height: s.size.h,
        deviceScaleFactor: 0,
        mobile: false,
      })
      .catch(() => undefined);
}
/** Option B : fenêtre redimensionnée pour que la zone de la page ait la taille choisie (bord du navigateur compris). */
async function resizeWindow(tabId: number, size: { w: number; h: number }) {
  try {
    const tab = await browser.tabs.get(tabId);
    const win = await browser.windows.get(tab.windowId);
    if (!win.id || !win.width || !win.height || !tab.width || !tab.height) return;
    await setState({
      restoreWindow: { id: win.id, width: win.width, height: win.height, state: win.state ?? 'normal' },
    });
    await browser.windows.update(win.id, {
      state: 'normal',
      width: size.w + (win.width - tab.width),
      height: size.h + (win.height - tab.height),
    });
  } catch {
    /* fenêtre fermée ou plein écran imposé : la capture garde la taille actuelle */
  }
}
/** Remet chaque onglet à sa taille et détache le protocole (option B : rend sa taille à la fenêtre). */
export async function releaseTabs(s: RecordingStatus) {
  for (const tabId of s.debugged ?? []) await stopEmulation(tabId);
  const w = s.restoreWindow;
  if (w)
    await browser.windows
      .update(
        w.id,
        w.state === 'normal' ? { width: w.width, height: w.height } : { state: w.state as 'maximized' },
      )
      .catch(() => undefined);
  await setState({ debugged: [], restoreWindow: null });
}
/** Attente avant la capture de la page entière : un appui de souris dure de 60 à 200 ms. */
const FULL_AFTER_MS = 250;
/** Au-delà, la page entière est abandonnée (l'étape garde l'image de la fenêtre). */
const FULL_MAX_MS = 3000;
/** Image de la fenêtre, prise pendant l'appui : c'est elle qui fait l'étape. */
export async function shootView(tabId: number, windowId: number, s: RecordingStatus): Promise<string> {
  return s.debugged?.includes(tabId)
    ? captureMobile(tabId)
    : browser.tabs.captureVisibleTab(windowId, { format: 'png' });
}
/**
 * Image de la page entière (protocole attaché, page plus haute que la fenêtre), prise après le relâchement du
 * clic. Elle peut manquer (page partie, adresse changée, délai dépassé) : l'étape garde alors l'image de la
 * fenêtre. Elle ne fait jamais perdre l'étape.
 */
export async function shootFull(
  tabId: number,
  s: RecordingStatus,
  msg: ClickPayload,
): Promise<string | null> {
  if (!s.debugged?.includes(tabId)) return null;
  if (!(msg.page && msg.page.height > msg.viewport.height + 1)) return null;
  try {
    // L'image de la fenêtre est prise pendant l'appui ; celle de la page entière attend le relâchement.
    // Prise pendant l'appui, elle faisait perdre le clic à la page une fois sur quatre (le lien n'était
    // pas suivi), et si la page changeait entre-temps Chrome ne répondait jamais (lot 14).
    await new Promise((r) => setTimeout(r, FULL_AFTER_MS));
    const tab = await browser.tabs.get(tabId);
    // Page déjà partie (ou en train de partir) : pas de page entière, l'étape garde l'image de la fenêtre
    if (tab.status !== 'complete' || (tab.url ?? msg.url) !== msg.url) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => {
      timer = setTimeout(() => no(new Error('late')), FULL_MAX_MS);
    });
    const r = (await Promise.race([
      late,
      dbg().sendCommand({ tabId }, 'Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        // Image en pixels CSS : la page entière reste sous la limite des canevas
        clip: {
          x: 0,
          y: 0,
          width: msg.page.width,
          height: fullHeight(msg.page),
          scale: 1 / Math.max(1, msg.dpr),
        },
      }),
    ]).finally(() => clearTimeout(timer))) as { data: string };
    return `data:image/png;base64,${r.data}`;
  } catch {
    return null;
  }
}
export const tracked = (s: RecordingStatus, tabId: number | undefined): TrackedTab | null =>
  tabId === undefined ? null : ((s.tabs ?? []).find((t) => t.id === tabId) ?? null);
