import { browser } from 'wxt/browser';
import { toDataUrl } from '@/lib/assetFetch';
import { enqueue } from '@/lib/captureQueue';
import { asFrameMode, frameFor } from '@/lib/frame';
import { fullHeight } from '@/lib/fullpage';
import { capturedViewport, toRelRect } from '@/lib/geometry';
import type { ClickPayload } from '@/lib/messages';
import type { Detection } from '@/lib/scan';
import { pending } from '@/lib/pending';
import { getState, setState } from '@/lib/recordingState';
import { supabase } from '@/lib/supabase';
import { shootFull, shootView, tracked } from '@/lib/trackedTabs';

/** L60 §2 : miniature de la carte « Étape n capturée » (144 × 90, 2× la taille affichée). */
async function thumbOf(bitmap: ImageBitmap): Promise<string> {
  const c = new OffscreenCanvas(144, 90);
  const g = c.getContext('2d')!;
  const k = Math.max(144 / bitmap.width, 90 / bitmap.height);
  g.drawImage(bitmap, 0, 0, bitmap.width * k, bitmap.height * k);
  return toDataUrl(await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 }));
}

/**
 * L64 §3 : titre et texte proposés pour une étape. Seuls le libellé du clic et le titre de la page sont
 * envoyés (jamais la capture, jamais une donnée floutée). Échec ou délai dépassé : rien n'est proposé,
 * l'étape garde le libellé du clic.
 */
async function draftStep(id: string, n: number, tabId: number, msg: ClickPayload, ws: string) {
  const tell = (text: string | null) =>
    browser.tabs.sendMessage(tabId, { type: 'fd:draft', n, text }).catch(() => undefined);
  try {
    // D5 et D22 : textes proposés en français, quelle que soit la langue du navigateur
    const lang = 'fr';
    const call = supabase.functions.invoke('ai', {
      body: {
        ws,
        task: 'step_draft',
        lang,
        input: { label: msg.label.slice(0, 200), page: msg.title.slice(0, 200) },
      },
    });
    // Le serveur abandonne au-delà de 4 s (TIMEOUT, aucun crédit décompté) ; 5 s ici, réseau compris
    const late = new Promise<never>((_, no) => setTimeout(() => no(new Error('late')), 5000));
    const r = (await Promise.race([call, late])) as { data?: { result?: { title?: string; text?: string } } };
    const out = r.data?.result;
    if (!out?.title || !out.text) throw new Error('empty');
    const c = (await pending.all()).find((x) => x.id === id);
    if (!c) return void tell(null);
    await pending.put({ ...c, ai: { title: out.title.slice(0, 80), text: out.text.slice(0, 280) } });
    await tell(out.text);
  } catch {
    await tell(null);
  }
}

/** Au-delà, une capture encore en file d'attente est abandonnée : l'écran n'est plus celui du clic. */
const STALE_MS = 2500;
/** Même page, à l'ancre près (un lien vers une ancre ne change pas de page). */
const samePage = (a: string | undefined, b: string) => (a ?? '').split('#')[0] === b.split('#')[0];
/** L'onglet affiche-t-il encore la page où le clic a eu lieu ? (adresse lue par Chrome : elle change à l'arrivée) */
const stillOn = (tabId: number, url: string) =>
  browser.tabs
    .get(tabId)
    .then((t) => samePage(t.url, url))
    .catch(() => false);
/**
 * Refusée dès que l'onglet change de page : Chrome ne répond parfois jamais à une capture prise pendant un
 * changement de page, et les captures suivantes attendaient derrière elle.
 */
function leaves(tabId: number, url: string): { gone: Promise<never>; stop: () => void } {
  let on: (id: number, info: { url?: string }) => void = () => undefined;
  const gone = new Promise<never>((_, no) => {
    on = (id, info) => {
      if (id === tabId && info.url && !samePage(info.url, url)) no(new Error('PAGE_CHANGED'));
    };
    browser.tabs.onUpdated.addListener(on);
  });
  return { gone, stop: () => browser.tabs.onUpdated.removeListener(on) };
}

/** Au-delà, la page ne répond plus : l'image est abandonnée. */
const ZONES_MAX_MS = 3000;
/**
 * Zones des données personnelles, demandées à la page juste après l'image : elles couvrent tout ce qui a été affiché depuis
 * l'appui. Restent dans le navigateur jusqu'à l'écran de vérification. Sans réponse, pas d'image.
 */
async function zonesOnPage(tabId: number, intent: string | undefined): Promise<Detection[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((r) => (timer = setTimeout(() => r(null), ZONES_MAX_MS)));
  const asked = browser.tabs.sendMessage(tabId, { type: 'fd:shot-taken', intent }, { frameId: 0 });
  const got: unknown = await Promise.race([asked.catch(() => null), late]).finally(() => clearTimeout(timer));
  if (!Array.isArray(got)) throw new Error('PAGE_CHANGED');
  return got as Detection[];
}

export async function handleClick(
  msg: ClickPayload,
  windowId: number,
  tabId: number | undefined,
): Promise<{ n: number; id: string; thumb: string; drafting: boolean } | undefined> {
  const state = await getState();
  if (!state.recording || state.paused || !state.workspaceId) return;
  // L25-01 : seuls l'onglet de départ et les onglets qu'il a ouverts sont capturés
  const tab = tracked(state, tabId) ?? (tabId === state.tabId ? { id: tabId!, n: 1, title: '' } : null);
  if (!tab) return;
  const asked = Date.now();
  let shot: { view: string; full: string | null; detections: Detection[] };
  try {
    // L'image doit être celle de la page du clic. Une capture qui a attendu son tour trop longtemps, ou dont
    // l'onglet a changé de page avant ou pendant la prise d'image, est abandonnée : le clic reste « manqué » et la
    // barre le dit (« La dernière étape n'a pas été capturée »), plutôt que de garder l'image d'une autre page.
    shot = await enqueue(async () => {
      if (Date.now() - asked > STALE_MS || !(await stillOn(tab.id, msg.url))) throw new Error('PAGE_CHANGED');
      const left = leaves(tab.id, msg.url);
      let view: string;
      let detections: Detection[];
      try {
        // La vérification porte sur l'image de la fenêtre seulement : c'est elle qui fait l'étape
        view = await Promise.race([shootView(tab.id, windowId, state), left.gone]);
        detections = await Promise.race([zonesOnPage(tab.id, msg.intent), left.gone]);
        if (!(await stillOn(tab.id, msg.url))) throw new Error('PAGE_CHANGED');
      } finally {
        left.stop();
      }
      // Page entière : prise après le relâchement, sur une page longue. Si l'adresse change entre-temps (lien de
      // menu d'une application à page unique), elle manque, et l'étape garde l'image de la fenêtre
      return { view, detections, full: await shootFull(tab.id, state, msg) };
    });
  } catch (e) {
    // Page quittée : pas une erreur à afficher dans le popup, le signalement « étape non capturée » suffit
    if ((e as Error)?.message !== 'PAGE_CHANGED')
      await setState({
        lastError: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e),
      });
    return;
  }
  try {
    const image = await (await fetch(shot.view)).blob();
    const bitmap = await createImageBitmap(image);
    const { width, height } = bitmap;
    // Fenêtre réellement capturée : une barre a pu s'ouvrir entre le clic et la capture
    const viewport = capturedViewport(msg.viewport, msg.dpr, { width, height });
    if (!viewport) {
      // L'image n'est pas à la taille de la page : étape non capturée, et la barre dit quoi faire
      bitmap.close();
      const announced = (await getState()).missed;
      if (announced && announced.id === msg.intent)
        await setState({ missed: { ...announced, resized: true } });
      return;
    }
    const thumb = await thumbOf(bitmap).catch(() => '');
    bitmap.close();
    let full: Awaited<ReturnType<typeof fullCapture>> = undefined;
    if (shot.full && msg.page) full = await fullCapture(shot.full, msg);
    const order = (await getState()).steps;
    const id = crypto.randomUUID();
    await pending.put({
      id,
      order,
      image,
      width,
      height,
      viewport,
      dpr: msg.dpr,
      url: msg.url.slice(0, 2000),
      title: msg.title.slice(0, 300),
      label: msg.label,
      kind: msg.kind,
      selector: msg.selector,
      tag: msg.tag,
      element: msg.element,
      click: msg.click,
      ...(msg.anchorWhy ? { anchorWhy: msg.anchorWhy } : {}),
      targets: msg.targets,
      zones: shot.detections.flatMap((d) => {
        const rect = toRelRect(d.rect, viewport);
        if (!rect) return [];
        // 0.4.33 : zone agrandie (la page bougeait) ; la place juste de la donnée est gardée pour la vérification
        const tight = d.grown && d.tight ? toRelRect(d.tight, viewport) : null;
        return [
          {
            id: crypto.randomUUID(),
            type: d.type,
            rect,
            excerpt: d.excerpt,
            blur: true,
            ...(tight ? { grown: { wide: rect, tight } } : {}),
          },
        ];
      }),
      // L25-06 : onglet de la capture quand le suivi des onglets est activé
      tab: state.followTabs ? { n: tab.n, title: msg.title.slice(0, 120) } : undefined,
      full,
      // EXT-02 §5 : cadre demandé dans la barre ; l'image reste entière
      frame: frameFor(asFrameMode(msg.frame?.mode), {
        element: msg.element,
        click: msg.click,
        viewport,
        zone: msg.frame?.zone ?? null,
      }),
      zone: msg.frame?.zone ?? null,
    });
    // Le clic annoncé à l'appui est bien capturé : il n'est plus « manqué »
    const announced = (await getState()).missed;
    await setState({
      steps: order + 1,
      lastError: null,
      ...(announced && announced.id === msg.intent ? { missed: null } : {}),
    });
    // L64 §3 : rédaction automatique, après la capture (la carte de la page affiche « Rédaction… »)
    if (state.autoDraft) void draftStep(id, order + 1, tab.id, msg, state.workspaceId);
    return { n: order + 1, id, thumb, drafting: !!state.autoDraft };
  } catch (e) {
    await setState({
      lastError: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e),
    });
  }
}

/** L25-01 : capture pleine page et ses zones (relatives à la page entière). */
async function fullCapture(dataUrl: string, msg: ClickPayload) {
  if (!msg.page) return undefined;
  const image = await (await fetch(dataUrl)).blob();
  const bmp = await createImageBitmap(image);
  const { width, height } = bmp;
  bmp.close();
  const box = { width: msg.page.width, height: fullHeight(msg.page) };
  return {
    image,
    width,
    height,
    page: msg.page,
    zones: (msg.pageDetections ?? []).flatMap((d) => {
      const rect = toRelRect(d.rect, box);
      return rect ? [{ type: d.type, rect }] : [];
    }),
  };
}
