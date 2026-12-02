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
/** Capture du viewport (et de la page entière si le protocole est attaché). */
export async function shoot(
  tabId: number,
  windowId: number,
  s: RecordingStatus,
  msg: ClickPayload,
): Promise<{ view: string; full: string | null }> {
  if (!s.debugged?.includes(tabId))
    return { view: await browser.tabs.captureVisibleTab(windowId, { format: 'png' }), full: null };
  const view = await captureMobile(tabId);
  let full: string | null = null;
  if (msg.page && msg.page.height > msg.viewport.height + 1) {
    try {
      const r = (await dbg().sendCommand({ tabId }, 'Page.captureScreenshot', {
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
      })) as { data: string };
      full = `data:image/png;base64,${r.data}`;
    } catch {
      full = null;
    }
  }
  return { view, full };
}
export const tracked = (s: RecordingStatus, tabId: number | undefined): TrackedTab | null =>
  tabId === undefined ? null : ((s.tabs ?? []).find((t) => t.id === tabId) ?? null);
