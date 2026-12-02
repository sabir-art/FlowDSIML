import { browser } from 'wxt/browser';

// ===== F7 : format mobile (émulation par le protocole DevTools : taille et mode tactile) =====
export const dbg = () => browser.debugger;
export async function emulate(tabId: number, vp: { w: number; h: number }) {
  const target = { tabId };
  await dbg().attach(target, '1.3');
  await dbg().sendCommand(target, 'Emulation.setDeviceMetricsOverride', {
    width: vp.w,
    height: vp.h,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await dbg().sendCommand(target, 'Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
}
export async function stopEmulation(tabId: number) {
  try {
    await dbg().sendCommand({ tabId }, 'Emulation.clearDeviceMetricsOverride');
    await dbg().detach({ tabId });
  } catch {
    /* onglet fermé ou débogage déjà arrêté */
  }
}
/** Capture de l'écran émulé (exactement la taille du téléphone). */
export async function captureMobile(tabId: number): Promise<string> {
  const r = (await dbg().sendCommand({ tabId }, 'Page.captureScreenshot', { format: 'png' })) as {
    data: string;
  };
  return `data:image/png;base64,${r.data}`;
}
