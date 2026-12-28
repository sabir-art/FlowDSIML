import type { AnchorWhy } from './anchor';
import type { ClickKind, RelRect, Viewport, PxRect } from './geometry';
import type { PiiType } from './pii';
import type { PageBox } from './fullpage';
import type { Frame } from './frame';
import type { RawTarget } from './targets';

/** Zone à vérifier sur une capture (coordonnées relatives 0–1). */
export interface PendingZone {
  id: string;
  type: PiiType;
  rect: RelRect;
  /** Extrait masqué, affiché localement ; jamais envoyé. */
  excerpt: string;
  /** Sera floutée dans les pixels à l'envoi (coché par défaut). */
  blur: boolean;
  /** Zone tracée à la main sur l'écran de vérification. */
  manual?: boolean;
  /**
   * 0.4.33 : la page bougeait pendant la capture, la zone couvre toutes les places de la donnée. `wide` est cette
   * zone agrandie, `tight` la place de la donnée à la dernière image vue ; `rect` vaut l'une ou l'autre, au choix
   * de l'auteur (« Réduire la zone »).
   */
  grown?: { wide: RelRect; tight: RelRect };
}

/** Capture gardée dans le navigateur jusqu'à la validation (spec f1-formation §1). */
export interface PendingCapture {
  id: string;
  order: number;
  image: Blob;
  width: number;
  height: number;
  viewport: Viewport;
  dpr: number;
  url: string;
  title: string;
  label: string;
  /** Lot 15 (P4) : genre de l'élément cliqué, pour la bulle d'un clic sans nom. */
  kind?: ClickKind;
  /** L64 §3 : titre et texte proposés par la rédaction automatique (à relire dans l'éditeur). */
  ai?: { title: string; text: string };
  selector: string;
  tag: string;
  element: PxRect | null;
  click: { x: number; y: number };
  /** 0.4.30 : la cible du clic était cachée (couverte, invisible) : bulle à placer dans l'éditeur (lib/anchor.ts). */
  anchorWhy?: AnchorWhy;
  zones: PendingZone[];
  /** AGENT-01 : éléments interactifs visibles au clic (pixels de la fenêtre), filtrés à l'envoi. */
  targets?: RawTarget[];
  /** L25-01 : onglet de la capture (numéro d'ordre et titre), quand plusieurs onglets sont suivis. */
  tab?: { n: number; title: string };
  /**
   * EXT-02 §5 : cadre gardé (recadrage non destructif posé à l'envoi). L'image reste entière : le cadre
   * se change à la vérification. `zone` : zone tracée au moment du clic (pixels de la fenêtre).
   */
  frame?: Frame;
  zone?: PxRect | null;
  /**
   * L25-01 : capture de la page entière (animation de défilement). Ses zones sont repérées sur tout
   * le document et floutées à l'envoi, sauf celles décochées sur la capture du viewport.
   */
  full?: {
    image: Blob;
    width: number;
    height: number;
    page: PageBox;
    zones: { type: PiiType; rect: RelRect }[];
  };
}

const DB = 'fd-pending';
const STORE = 'captures';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    t.onerror = () => reject(t.error);
  });
}

export const pending = {
  put: (c: PendingCapture) => tx('readwrite', (s) => s.put(c)),
  all: async () =>
    (await tx<PendingCapture[]>('readonly', (s) => s.getAll())).sort((a, b) => a.order - b.order),
  clear: () => tx('readwrite', (s) => s.clear()),
  /** L60 §2 : « Annuler » de la carte « Étape n capturée ». */
  remove: (id: string) => tx('readwrite', (s) => s.delete(id)),
  count: () => tx<number>('readonly', (s) => s.count()),
};
