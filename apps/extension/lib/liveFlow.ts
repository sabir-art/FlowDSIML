/**
 * r013, voie A (docs/tech/capture-en-direct.md §4.2), côté service de fond : répond à l'app qui demande où
 * en est la capture. Tout vient du stockage de l'extension (état de la capture, captures gardées, plan
 * d'envoi) : la réponse est juste même après un arrêt du service. Rien n'est écrit dans un journal.
 * Le contrat (messages, réponse, bornes) est dans `live.ts`.
 *
 * Sections : 1. état de l'envoi · 2. vignettes et images · 3. réponses.
 */
import { browser } from 'wxt/browser';
import { APP_URL } from './config';
import { ADD_KEY, originOf, type AddTarget } from './external';
import { burnBlurs } from './burn';
import { htmlStore } from './htmlStore';
import { pending, type PendingCapture } from './pending';
import { getState } from './recordingState';
import { supabase } from './supabase';
import { DRAFT_KEY, findUnsent, resumeUnsent, type Draft } from './unsent';
import { liveTitle, parseLive, withThumbs, type LiveMode, type LiveReply, type LiveState } from './live';

// ===== 1. État de l'envoi =====

/**
 * Où en est l'envoi, noté par l'écran de vérification dans `storage.session` : en cours, coupé, ou fini
 * (gardé 10 secondes, le temps que l'app le voie). Navigateur fermé : la note disparaît, le plan d'envoi dit
 * alors si un envoi avait commencé.
 */
const SEND_KEY = 'fd.sendState';
export const SENT_MS = 10_000;
type Sent = Extract<LiveReply, { demoId: string }>;
type SendNote = { state: 'sending' | 'stopped' } | { state: 'sent'; at: number; reply: Sent };

export async function markSending(): Promise<void> {
  await browser.storage.session.set({ [SEND_KEY]: { state: 'sending' } satisfies SendNote });
}
export async function markStopped(): Promise<void> {
  await browser.storage.session.set({ [SEND_KEY]: { state: 'stopped' } satisfies SendNote });
}
/** Envoi fini : la dernière réponse est gardée 10 secondes avec l'état « sent » et la démo créée. */
export async function markSent(demoId: string): Promise<void> {
  const last = await liveReply({ type: 'fd:live', demoId: null, have: [] }, true);
  if (!last.ok || last.state === 'none') return void browser.storage.session.remove(SEND_KEY);
  const reply: Sent = {
    ...last,
    state: 'sent',
    demoId,
    steps: last.steps.map((s) => ({ id: s.id, title: s.title })),
    done: last.steps.length,
  };
  await browser.storage.session.set({
    [SEND_KEY]: { state: 'sent', at: Date.now(), reply } satisfies SendNote,
  });
}

// ===== 2. Vignettes et images =====

/** Image d'une capture, TOUTES les zones repérées floutées (même décochées), à la largeur demandée. */
async function blurred(c: PendingCapture, width: number, maxBytes: number): Promise<string | null> {
  const { blob } = await burnBlurs(
    c.image,
    c.zones.map((z) => z.rect),
  );
  const bitmap = await createImageBitmap(blob);
  const w = Math.min(width, bitmap.width);
  const h = Math.max(1, Math.round((bitmap.height * w) / bitmap.width));
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  // Qualité baissée par paliers jusqu'à tenir dans la borne
  for (const quality of [0.8, 0.6, 0.4]) {
    const out = await canvas.convertToBlob({ type: 'image/webp', quality });
    const bytes = new Uint8Array(await out.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const url = `data:image/webp;base64,${btoa(bin)}`;
    if (url.length <= maxBytes) return url;
  }
  return null;
}

/** Vignettes déjà fabriquées, tant que le service vit (refaites après son arrêt) ; clé : capture et ses zones. */
const thumbs = new Map<string, string | null>();
const THUMB_W = 320;
const THUMB_BYTES = 40_000 * 1.4;
const IMAGE_W = 1280;
const IMAGE_BYTES = 1_000_000;
const zoneKey = (c: PendingCapture) => `${c.id}:${c.zones.map((z) => z.id).join(',')}`;

async function thumbOf(c: PendingCapture): Promise<string | null> {
  const key = zoneKey(c);
  if (!thumbs.has(key)) {
    if (thumbs.size > 400) thumbs.clear();
    thumbs.set(key, await blurred(c, THUMB_W, THUMB_BYTES).catch(() => null));
  }
  return thumbs.get(key) ?? null;
}

// ===== 3. Réponses =====

type Target = {
  workspaceId?: string;
  demoId?: string | null;
  device?: string;
  appendTo?: string | null;
  toSandbox?: boolean;
  addTo?: { demoId?: string } | null;
  fill?: { demoId?: string } | null;
};
type Plan = { demoId?: string; done?: unknown[]; slots?: Record<string, { id: string }> } | undefined;

async function liveReply(
  req: { type: 'fd:live'; demoId: string | null; have: string[] },
  ignoreSent = false,
): Promise<LiveReply> {
  const session = await browser.storage.session.get(SEND_KEY);
  const note = session[SEND_KEY] as SendNote | undefined;
  if (!ignoreSent && note?.state === 'sent') {
    if (Date.now() - note.at <= SENT_MS)
      return req.demoId && req.demoId !== note.reply.demoId ? { ok: true, state: 'none' } : note.reply;
    await browser.storage.session.remove(SEND_KEY);
  }
  const s = await getState();
  const recording = s.recording && s.mode !== 'video';
  const unsent = recording ? null : await findUnsent();
  if (!recording && (!unsent || unsent.kind === 'video')) return { ok: true, state: 'none' };
  const kind = recording ? (s.mode === 'html' ? 'html' : 'clicks') : (unsent!.kind as 'clicks' | 'html');
  const keys = kind === 'html' ? ['fd.htmlReview', 'fd.htmlSendPlan'] : ['fd.review', 'fd.sendPlan'];
  const local = await browser.storage.local.get([...keys, DRAFT_KEY, ADD_KEY, 'fd.htmlKind']);
  const draft = local[DRAFT_KEY] as Draft | undefined;
  const target = ((recording ? undefined : local[keys[0]!]) ??
    (draft?.kind === kind ? draft.target : undefined)) as Target | undefined;
  const plan = local[keys[1]!] as Plan;
  const existing = target?.addTo?.demoId ?? target?.appendTo ?? target?.fill?.demoId ?? null;
  // La démo créée par un premier essai d'envoi fait foi ; sinon celle fixée au démarrage
  const demoId = existing ?? plan?.demoId ?? target?.demoId ?? null;
  if (!demoId || !target?.workspaceId) return { ok: true, state: 'none' };
  // L'éditeur d'une autre démo n'a rien à montrer
  if (req.demoId && req.demoId !== demoId) return { ok: true, state: 'none' };
  const done = Array.isArray(plan?.done) ? plan.done.length : 0;
  const state: LiveState = recording
    ? s.paused
      ? 'paused'
      : 'recording'
    : note?.state === 'sending'
      ? 'sending'
      : note?.state === 'stopped' || done > 0
        ? 'stopped'
        : 'review';
  let steps;
  let mode: LiveMode;
  if (kind === 'clicks') {
    const caps = (await pending.all()).sort((a, b) => a.order - b.order);
    const byId = new Map(caps.map((c) => [plan?.slots?.[c.id]?.id ?? c.id, c]));
    steps = await withThumbs(
      [...byId].map(([id, c], i) => ({ id, title: liveTitle(c.ai?.title ?? c.title, i + 1) })),
      req.have,
      (id) => thumbOf(byId.get(id)!),
    );
    mode = target.device === 'mobile' || s.mode === 'mobile' ? 'mobile' : 'clicks';
  } else {
    // Copies HTML : pas d'image, l'app montre le nom de l'écran et une icône de page
    const pages = (await htmlStore.all()).sort((a, b) => a.order - b.order);
    steps = pages.flatMap((p, i) =>
      p.stepId ? [{ id: p.stepId, title: liveTitle(p.heading || p.title, i + 1) }] : [],
    );
    mode = target.toSandbox || local['fd.htmlKind'] === 'sandbox' ? 'sandbox' : 'html';
  }
  const add = local[ADD_KEY] as AddTarget | undefined;
  return {
    ok: true,
    state,
    demoId,
    newDemo: !existing,
    workspaceId: target.workspaceId,
    mode,
    afterStepId: target.addTo && add?.demoId === demoId ? add.afterStepId : null,
    steps,
    done,
  };
}

/** Message `fd:live`, `fd:live-image` ou `fd:live-focus` venu d'une page : origine donnée par Chrome seulement. */
export async function receiveLive(
  msg: unknown,
  senderOrigin: string | undefined,
): Promise<Record<string, unknown>> {
  const parsed = parseLive(msg, senderOrigin, originOf(APP_URL));
  if (!parsed.ok) return parsed;
  // Session rangée dans l'extension (lecture locale : ce message arrive toutes les 2 secondes)
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { ok: false, error: 'signed-out' };
  const { req } = parsed;
  // Lot 23 : le compte ouvert dans l'app n'est pas celui de l'extension : un code, et rien de la capture
  if (req.user && req.user !== data.session.user.id) return { ok: false, error: 'account' };
  if (req.type === 'fd:live') return liveReply(req);
  if (req.type === 'fd:live-image') {
    const caps = await pending.all();
    const plan = (await browser.storage.local.get('fd.sendPlan'))['fd.sendPlan'] as Plan;
    const c = caps.find((x) => (plan?.slots?.[x.id]?.id ?? x.id) === req.id);
    const image = c ? await blurred(c, IMAGE_W, IMAGE_BYTES).catch(() => null) : null;
    // Étape inconnue, ou sans image (copie HTML)
    return image ? { ok: true, image } : { ok: false, error: 'none' };
  }
  // fd:live-focus : l'onglet de la capture pendant qu'elle tourne, sinon celui de la vérification
  const s = await getState();
  if (s.recording && s.tabId !== null) {
    const tab = await browser.tabs.update(s.tabId, { active: true }).catch(() => null);
    if (tab?.windowId !== undefined)
      await browser.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
    return { ok: !!tab };
  }
  return { ok: await resumeUnsent() };
}
