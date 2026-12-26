import { browser } from 'wxt/browser';
import { pending } from './pending';
import { htmlStore } from './htmlStore';
import { videoStore } from './videoStore';
import { videoDraft } from './videoDraft';
import { clearHtmlPlan, clearPlan, clearVideoPlan } from './sendPlan';
import { supabase } from './supabase';

/**
 * Capture gardée dans le navigateur et pas encore envoyée (défaut 2 de docs/tech/capture-en-direct.md) :
 * navigateur fermé avant l'envoi, onglet de vérification fermé, capture jamais terminée. Rien ne proposait
 * de la reprendre, et la capture suivante l'effaçait sans prévenir.
 * Ici : la retrouver, rouvrir sa vérification, ou la supprimer à la demande de la personne.
 */
export type UnsentKind = 'clicks' | 'html' | 'video';
export interface Unsent {
  kind: UnsentKind;
  /** Nombre d'étapes gardées (1 pour une vidéo). */
  count: number;
  /** Démo visée (titre de la nouvelle démo, ou de la démo complétée). */
  title: string;
  /** Vrai si la capture crée une démo ; faux si elle complète une démo qui existe. */
  newDemo: boolean;
  workspaceId: string | null;
  /** Début de la capture (ms), quand il est connu. */
  startedAt: number | null;
  /** Étapes déjà arrivées dans la démo (envoi coupé en cours) ; 0 si l'envoi n'a pas commencé. */
  sent: number;
}

const REVIEW_KEY: Record<Exclude<UnsentKind, 'video'>, string> = {
  clicks: 'fd.review',
  html: 'fd.htmlReview',
};
const PLAN_KEY: Record<Exclude<UnsentKind, 'video'>, string> = {
  clicks: 'fd.sendPlan',
  html: 'fd.htmlSendPlan',
};
const PAGE: Record<UnsentKind, '/review.html' | '/html-review.html' | '/video-review.html'> = {
  clicks: '/review.html',
  html: '/html-review.html',
  video: '/video-review.html',
};
/**
 * Destination d'une capture en cours, rangée dès le démarrage : si le navigateur se ferme avant « Terminer »,
 * les étapes déjà prises gardent leur destination et peuvent être reprises.
 */
export const DRAFT_KEY = 'fd.draft';
export interface Draft {
  kind: Exclude<UnsentKind, 'video'>;
  target: Record<string, unknown>;
  /** Début de la capture (ms). */
  at: number;
}

/**
 * Compte qui a fait la capture gardée (revue de sécurité du 24/12, S1). Sur un navigateur partagé, la personne
 * suivante qui se connecte à l'extension ne doit ni se voir proposer cette capture, ni voir ses images à
 * l'écran de vérification. Elle reste pour son compte, qui la retrouve en se reconnectant.
 */
export const OWNER_KEY = 'fd.captureOwner';

/** Vrai si les captures gardées sont celles du compte connecté (ou d'avant cette règle : propriétaire inconnu). */
export async function ownsCaptures(): Promise<boolean> {
  const owner = (await browser.storage.local.get(OWNER_KEY))[OWNER_KEY];
  if (typeof owner !== 'string') return true;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id === owner;
}

type Target = {
  workspaceId?: string;
  title?: string;
  appendTo?: string | null;
  appendTitle?: string | null;
  addTo?: { title?: string } | null;
  fill?: { demoId?: string; title?: string } | null;
};
const titleOf = (t: Target | undefined) =>
  t?.addTo?.title ?? t?.appendTitle ?? t?.fill?.title ?? t?.title ?? '';
const isNew = (t: Target | undefined) => !t?.addTo && !t?.appendTo && !t?.fill;

export async function findUnsent(): Promise<Unsent | null> {
  // Capture d'un autre compte : elle n'est pas proposée à celui-ci
  if (!(await ownsCaptures())) return null;
  const local = await browser.storage.local.get([REVIEW_KEY.clicks, REVIEW_KEY.html, DRAFT_KEY]);
  const draft = local[DRAFT_KEY] as Draft | undefined;
  for (const kind of ['clicks', 'html'] as const) {
    const count = await (kind === 'clicks' ? pending.count() : htmlStore.count());
    if (!count) continue;
    const target =
      (local[REVIEW_KEY[kind]] as Target | undefined) ??
      (draft?.kind === kind ? (draft.target as Target) : undefined);
    // Étapes déjà arrivées, d'après le plan d'un envoi coupé (lib/sendPlan.ts)
    const plan = (await browser.storage.local.get(PLAN_KEY[kind]))[PLAN_KEY[kind]] as
      { done?: unknown[] } | undefined;
    const sent = Math.min(count, Array.isArray(plan?.done) ? plan.done.length : 0);
    // Sans destination connue, rien à reprendre : la capture reste à supprimer
    return {
      kind,
      count,
      title: titleOf(target),
      newDemo: isNew(target),
      workspaceId: target?.workspaceId ?? null,
      startedAt: draft?.kind === kind && typeof draft.at === 'number' ? draft.at : null,
      sent,
    };
  }
  const video = await videoStore.get().catch(() => undefined);
  if (video)
    return {
      kind: 'video',
      count: 1,
      title: video.title ?? '',
      newDemo: true,
      workspaceId: video.workspaceId ?? null,
      startedAt: null,
      sent: 0,
    };
  return null;
}

/** Capture gardée d'un autre compte : rien n'en est dit, sauf qu'elle attend. */
export interface OtherUnsent {
  other: true;
}

/**
 * Une capture d'un AUTRE compte attend-elle sur ce navigateur ? Il n'y a qu'une place de capture : en démarrer
 * une l'effacerait. On ne l'efface jamais sans le dire (décision du chef, 24/12) : le popup prévient, sans
 * rien montrer de cette capture, et la personne confirme la suppression avant de pouvoir démarrer.
 */
export async function otherUnsent(): Promise<boolean> {
  if (await ownsCaptures()) return false;
  if ((await pending.count()) || (await htmlStore.count())) return true;
  return !!(await videoStore.get().catch(() => undefined));
}

/** Rouvre l'écran de vérification de la capture gardée (ou revient à son onglet s'il est ouvert). */
export async function resumeUnsent(): Promise<boolean> {
  const unsent = await findUnsent();
  if (!unsent) return false;
  if (unsent.kind !== 'video') {
    const key = REVIEW_KEY[unsent.kind];
    const local = await browser.storage.local.get([key, DRAFT_KEY]);
    const draft = local[DRAFT_KEY] as Draft | undefined;
    // Capture jamais terminée : sa destination de départ devient celle de la vérification
    if (!local[key] && draft?.kind === unsent.kind) await browser.storage.local.set({ [key]: draft.target });
  }
  const url = browser.runtime.getURL(PAGE[unsent.kind]);
  const [open] = await browser.tabs.query({ url });
  if (open?.id !== undefined) {
    await browser.tabs.update(open.id, { active: true });
    if (open.windowId !== undefined)
      await browser.windows.update(open.windowId, { focused: true }).catch(() => undefined);
  } else await browser.tabs.create({ url });
  return true;
}

/** Supprime la capture gardée, à la demande de la personne : étapes, destination, plans d'envoi. */
export async function discardUnsent(): Promise<void> {
  for (const page of Object.values(PAGE)) {
    const tabs = await browser.tabs.query({ url: browser.runtime.getURL(page) });
    for (const t of tabs) if (t.id !== undefined) await browser.tabs.remove(t.id).catch(() => undefined);
  }
  await pending.clear();
  await htmlStore.clear();
  await videoStore.clear();
  await videoDraft.clear().catch(() => undefined);
  await browser.storage.local.remove([
    REVIEW_KEY.clicks,
    REVIEW_KEY.html,
    DRAFT_KEY,
    OWNER_KEY,
    'fd.autoSend',
  ]);
  await clearPlan();
  await clearHtmlPlan();
  await clearVideoPlan();
}
