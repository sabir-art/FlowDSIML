import { browser } from 'wxt/browser';
import { PENDING_MEDIA_KEY, accessPagePath, missing, type MediaStates } from '@/lib/mediaAccess';
import type { PopupRequest } from '@/lib/messages';

/** Onglet de la page d'autorisation : une seule à la fois, ramenée au premier plan si elle est ouverte. */
const ACCESS_TAB_KEY = 'fd.accessTab';
export async function openAccessPage(need: { mic: boolean; camera: boolean }, later = false) {
  const url = browser.runtime.getURL(accessPagePath(need, later) as '/permissions.html');
  const id = (await browser.storage.local.get(ACCESS_TAB_KEY))[ACCESS_TAB_KEY] as number | undefined;
  const open = id !== undefined ? await browser.tabs.get(id).catch(() => null) : null;
  const tab =
    open && (open.url ?? '').includes('/permissions.html')
      ? await browser.tabs.update(open.id!, { url, active: true })
      : await browser.tabs.create({ url });
  if (tab?.windowId !== undefined)
    await browser.windows.update(tab.windowId, { focused: true }).catch(() => {});
  await browser.storage.local.set({ [ACCESS_TAB_KEY]: tab?.id });
}

/** P0 : « Débloquer » du popup : la page d'autorisation de la capture attendue, au premier plan. */
export async function unblockMedia(): Promise<{ ok: boolean }> {
  const req = (await browser.storage.local.get(PENDING_MEDIA_KEY))[PENDING_MEDIA_KEY] as
    Extract<PopupRequest, { type: 'fd:start' }> | undefined;
  if (!req) return { ok: false };
  const st = (await browser.runtime
    .sendMessage({ type: 'fd:media-state' })
    .catch(() => null)) as MediaStates | null;
  await openAccessPage(
    st ? missing({ mic: !!req.mic, webcam: !!req.webcam }, st) : { mic: !!req.mic, camera: !!req.webcam },
  );
  return { ok: true };
}
