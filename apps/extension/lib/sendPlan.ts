import { browser } from 'wxt/browser';

/**
 * Plans d'envoi, gardés d'un essai à l'autre : captures d'écran, puis copies HTML (sections ci-dessous).
 * Plan d'un envoi de captures d'écran (défaut 1 de docs/tech/capture-en-direct.md).
 * Sans lui, chaque « Envoyer » tirait de nouveaux identifiants : après une coupure au milieu, le second essai
 * créait une seconde démo et renvoyait les étapes déjà parties.
 * Le plan fixe au premier essai ce qui ne doit plus changer : la démo, le rang de départ, l'étape que
 * remplit chaque capture (capture guidée) et les captures déjà arrivées. Il vit dans `storage.local` : il
 * survit à la fermeture de l'onglet de vérification et du navigateur.
 */
export interface SendPlan {
  /** Captures présentes au premier essai : un plan qui n'en partage aucune avec l'envoi en cours est périmé. */
  captures: string[];
  demoId: string;
  /** Vrai si la démo est créée par cet envoi (sinon : démo existante, capture guidée ou ajout). */
  newDemo: boolean;
  /** Rang de la première étape ajoutée. */
  base: number;
  /** Capture guidée : étape « À capturer » remplie par chaque capture, et le nom de fichier choisi. */
  slots: Record<string, { id: string; options: Record<string, unknown>; path: string }>;
  /** Identifiant de la bulle de chaque capture, fixé une fois : aucun essai ne peut en créer une seconde. */
  hotspots: Record<string, string>;
  /** Captures dont l'étape et la bulle sont arrivées. */
  done: string[];
}

// ===== Captures d'écran =====

const KEY = 'fd.sendPlan';

export async function loadPlan(captureIds: string[]): Promise<SendPlan | null> {
  const plan = (await browser.storage.local.get(KEY))[KEY] as SendPlan | undefined;
  if (!plan || !Array.isArray(plan.captures)) return null;
  plan.hotspots ??= {};
  // Plan d'une capture précédente (annulée, remplacée) : il ne vaut plus rien
  if (!plan.captures.some((id) => captureIds.includes(id))) {
    await clearPlan();
    return null;
  }
  return plan;
}

export async function savePlan(plan: SendPlan): Promise<void> {
  await browser.storage.local.set({ [KEY]: plan });
}

export async function clearPlan(): Promise<void> {
  await browser.storage.local.remove(KEY);
}

// ===== Copies HTML et Sandbox =====

/**
 * Plan d'un envoi de pages HTML. Mêmes règles : démo, étapes et rang fixés au premier essai. Le fichier d'une
 * page déjà déposée (son chemin, ses liens refusés, son enregistrement vivant) est gardé : la page n'est pas
 * déposée une seconde fois.
 */
export interface HtmlSendPlan {
  /** Rang d'origine des pages au premier essai. */
  pages: number[];
  demoId: string;
  newDemo: boolean;
  first: number;
  /** Identifiant d'étape de chaque page, par rang d'origine. */
  stepIds: Record<number, string>;
  /** Identifiant de la bulle de chaque page (démo guidée), par rang d'origine. */
  hotspots: Record<number, string>;
  /** Pages déposées : chemin du fichier, liens refusés par le serveur, enregistrement vivant. */
  files: Record<
    number,
    {
      /** Empreinte du contenu déposé : si la page a changé depuis (donnée masquée entre deux essais), on la redépose. */
      sig: string;
      path: string;
      blocked: string[];
      live: { livePath: string; live: unknown } | null;
    }
  >;
  /** Pages dont l'étape (et la bulle) est arrivée. */
  done: number[];
}

const HTML_KEY = 'fd.htmlSendPlan';

export async function loadHtmlPlan(orders: number[]): Promise<HtmlSendPlan | null> {
  const plan = (await browser.storage.local.get(HTML_KEY))[HTML_KEY] as HtmlSendPlan | undefined;
  if (!plan || !Array.isArray(plan.pages)) return null;
  plan.hotspots ??= {};
  // Un plan ne vaut que pour les mêmes pages : une page retirée ou ajoutée change les liens entre elles
  const same = plan.pages.length === orders.length && plan.pages.every((o, i) => o === orders[i]);
  if (!same) {
    await clearHtmlPlan();
    return null;
  }
  return plan;
}

export async function saveHtmlPlan(plan: HtmlSendPlan): Promise<void> {
  await browser.storage.local.set({ [HTML_KEY]: plan });
}

export async function clearHtmlPlan(): Promise<void> {
  await browser.storage.local.remove(HTML_KEY);
}

// ===== Vidéo =====

/**
 * Plan d'un envoi de vidéo : une démo, une étape. La vidéo déjà déposée n'est pas renvoyée, sauf si elle a
 * changé entre deux essais (masque ajouté à la vérification) : elle part alors sous un nouveau nom.
 */
export interface VideoSendPlan {
  demoId: string;
  newDemo: boolean;
  stepId: string;
  /** Fichiers déposés : empreinte du contenu et chemin. */
  video: { sig: string; path: string } | null;
  webcam: { sig: string; path: string } | null;
  /** Images des repères déposées, par identifiant de pause. */
  frames: Record<string, { sig: string; path: string }>;
}

const VIDEO_KEY = 'fd.videoSendPlan';

export async function loadVideoPlan(): Promise<VideoSendPlan | null> {
  const plan = (await browser.storage.local.get(VIDEO_KEY))[VIDEO_KEY] as VideoSendPlan | undefined;
  return plan && typeof plan.demoId === 'string' ? plan : null;
}

export async function saveVideoPlan(plan: VideoSendPlan): Promise<void> {
  await browser.storage.local.set({ [VIDEO_KEY]: plan });
}

export async function clearVideoPlan(): Promise<void> {
  await browser.storage.local.remove(VIDEO_KEY);
}

/** Empreinte d'un fichier : sa taille et un condensé de son début et de sa fin (suffit à voir un changement). */
export async function blobSig(blob: Blob): Promise<string> {
  const edge = 64 * 1024;
  const parts = blob.size <= 2 * edge ? [blob] : [blob.slice(0, edge), blob.slice(blob.size - edge)];
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return `${blob.size}:${Array.from(hash.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Empreinte courte d'un contenu (longueur et somme) : sert seulement à savoir s'il a changé. */
export function contentSig(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${text.length}:${h >>> 0}`;
}

// ===== Ce qui est déjà arrivé =====

/** La ligne existe déjà (identifiant déjà inséré par un essai précédent). */
export function rowExists(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

/** Le fichier existe déjà à ce chemin (envoyé par un essai précédent). */
export function fileExists(error: { message?: string; statusCode?: string } | null): boolean {
  if (!error) return false;
  return error.statusCode === '409' || /already exists|duplicate/i.test(error.message ?? '');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** L'identifiant d'une capture sert d'identifiant d'étape s'il en a la forme. */
export const isUuid = (id: string) => UUID.test(id);
