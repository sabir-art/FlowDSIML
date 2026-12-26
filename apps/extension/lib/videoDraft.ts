import { browser } from 'wxt/browser';
import type { PendingVideo } from './videoStore';
import { videoStore } from './videoStore';
import { joinWebm } from './webmJoin';

/**
 * Enregistrement vidéo gardé au fil de l'eau (passage « tout va mal », décision du chef du 25/12). La vidéo
 * n'existait qu'en mémoire jusqu'à « Terminer » : un navigateur fermé ou une extension mise à jour pendant
 * l'enregistrement la faisait disparaître sans un mot.
 * Ici : chaque morceau produit par l'enregistreur (un par seconde) est rangé dans l'IndexedDB de l'extension,
 * avec l'état qui permet de retrouver la vidéo (repères, données à flouter, destination). À la réouverture,
 * `recoverVideo` assemble ce qui a été gardé et le range comme une vidéo à vérifier (lib/videoStore.ts).
 * Rien ne quitte le navigateur ; tout est effacé après « Terminer », l'abandon, ou la reprise.
 */

/** Ce qu'il faut pour retrouver la vidéo, sans ses données : tout PendingVideo sauf la vidéo et la webcam. */
export type DraftState = Omit<PendingVideo, 'blob' | 'webcam'> & {
  camMime: string;
  /** Morceaux de débit : départ en temps enregistré (comme à l'assemblage normal). */
  segments: Array<{ startMs: number; bps: number }>;
  /**
   * Dernier morceau que cet état couvre. Les données à flouter arrivent de la page avec un léger retard :
   * l'état est rangé un peu après le morceau, et la reprise ne garde que les morceaux qu'il couvre. Aucune
   * image n'est ainsi reprise sans les zones à flouter qui vont avec.
   */
  upTo: number;
};
type Chunk = { seq?: number; seg: number; cam: boolean; blob: Blob };

const DB = 'fd-video-draft';
const CHUNKS = 'chunks';
const STATE = 'state';
/** Posé quand une vidéo interrompue n'a pas pu être retrouvée : le popup le dit une fois, puis l'efface. */
export const VIDEO_LOST_KEY = 'fd.videoLost';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(CHUNKS, { keyPath: 'seq', autoIncrement: true });
      req.result.createObjectStore(STATE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  stores: string[],
  mode: IDBTransactionMode,
  fn: (t: IDBTransaction) => IDBRequest<T> | null,
): Promise<T | undefined> {
  const db = await open();
  return new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = fn(t);
    t.oncomplete = () => {
      db.close();
      resolve(req?.result);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
    t.onabort = () => {
      db.close();
      reject(t.error);
    };
  });
}

export const videoDraft = {
  /** Range un morceau ; rend son numéro d'ordre. */
  addChunk: async (c: Chunk): Promise<number> =>
    Number(await tx<IDBValidKey>([CHUNKS], 'readwrite', (t) => t.objectStore(CHUNKS).add(c))),
  saveState: (s: DraftState) => tx([STATE], 'readwrite', (t) => t.objectStore(STATE).put(s)),
  state: () => tx<DraftState | undefined>([STATE], 'readonly', (t) => t.objectStore(STATE).get('current')),
  chunks: async (): Promise<Required<Chunk>[]> =>
    ((await tx<Required<Chunk>[]>([CHUNKS], 'readonly', (t) => t.objectStore(CHUNKS).getAll())) ?? []).sort(
      (a, b) => a.seq - b.seq,
    ),
  clear: () =>
    tx([CHUNKS, STATE], 'readwrite', (t) => {
      t.objectStore(CHUNKS).clear();
      t.objectStore(STATE).clear();
      return null;
    }),
};

/**
 * Vidéo interrompue avant « Terminer » : la retrouve dans ce qui a été gardé et la range comme une vidéo à
 * vérifier. À n'appeler que hors enregistrement.
 *  - 'none' : rien n'était gardé (ou « Terminer » avait déjà rangé la vidéo) ;
 *  - 'recovered' : la vidéo attend à l'écran de vérification, comme après « Terminer » ;
 *  - 'lost' : un enregistrement a été interrompu, mais rien d'utilisable n'en reste ; c'est noté pour être dit.
 * Dans tous les cas, les morceaux gardés sont effacés.
 */
export async function recoverVideo(): Promise<'none' | 'recovered' | 'lost'> {
  let state: DraftState | undefined;
  let chunks: Required<Chunk>[] = [];
  try {
    [state, chunks] = await Promise.all([videoDraft.state(), videoDraft.chunks()]);
  } catch {
    return 'none';
  }
  if (!state && !chunks.length) return 'none';
  const lost = async () => {
    await videoDraft.clear().catch(() => undefined);
    await browser.storage.local.set({ [VIDEO_LOST_KEY]: true });
    return 'lost' as const;
  };
  // « Terminer » a rangé la vidéo, mais n'a pas eu le temps d'effacer les morceaux : elle fait foi
  if (await videoStore.get().catch(() => undefined)) {
    await videoDraft.clear().catch(() => undefined);
    return 'none';
  }
  if (!state) return lost();
  const kept = chunks.filter((c) => c.seq <= state.upTo);
  const type = (m: string) => m.split(';')[0];
  const parts = state.segments
    .map((s, i) => ({
      startMs: s.startMs,
      blobs: kept.filter((c) => !c.cam && c.seg === i).map((c) => c.blob),
    }))
    .filter((p) => p.blobs.length);
  if (!parts.length) return lost();
  try {
    const blob =
      parts.length === 1
        ? new Blob(parts[0]!.blobs, { type: type(state.mime) })
        : new Blob(
            [
              joinWebm(
                await Promise.all(
                  parts.map(async (p) => new Uint8Array(await new Blob(p.blobs).arrayBuffer())),
                ),
                parts.map((p) => Math.round(p.startMs - parts[0]!.startMs)),
              ),
            ],
            { type: type(state.mime) },
          );
    const cam = kept.filter((c) => c.cam).map((c) => c.blob);
    const { camMime, segments: _segments, upTo: _upTo, ...video } = state;
    void _segments;
    void _upTo;
    await videoStore.put({
      ...video,
      blob,
      webcam: cam.length ? new Blob(cam, { type: type(camMime) }) : null,
    });
  } catch {
    return lost();
  }
  await videoDraft.clear().catch(() => undefined);
  return 'recovered';
}
