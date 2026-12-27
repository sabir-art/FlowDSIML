import type { AnchorWhy } from './anchor';
import type { ClickKind, RelRect, TypedKind } from './geometry';
import type { HtmlCapture } from './htmlCapture';

/**
 * A8 : pages capturées en HTML, gardées dans le navigateur (IndexedDB de l'extension) jusqu'à
 * l'écran de vérification : rien n'est envoyé avant « Envoyer ».
 */
export interface PendingHtmlPage extends HtmlCapture {
  order: number;
  /** Identifiant de l'étape, fixé à la capture : il ne change pas d'un essai d'envoi à l'autre (r013). */
  stepId?: string;
  /** Clic fait sur cette page avant la page suivante (lien proposé vers l'étape suivante). */
  clickSel?: string;
  clickLabel?: string;
  /** Lot 15 (P4) : genre de l'élément cliqué, pour la bulle d'un clic sans nom. */
  clickKind?: ClickKind;
  /** r080 : texte tapé dans le champ `clickSel` (étape de saisie) ; '' : valeur cachée. Absent : un clic. */
  clickTyped?: string;
  /** r080 : genre de la saisie (mot de passe, donnée personnelle, recherche sans nom). */
  clickTypedKind?: TypedKind;
  /** Lot B : place de l'élément cliqué, position de secours de la bulle d'une démo guidée. */
  clickRect?: RelRect;
  /** 0.4.30 : la cible du clic était cachée sur l'écran copié : bulle à placer dans l'éditeur (lib/anchor.ts). */
  clickAnchor?: AnchorWhy;
  /**
   * La page ouverte juste avant celle-ci n'a pas été copiée (quittée avant la fin de sa copie) : son adresse,
   * courte et sans paramètres (`shortAddress`). L'écran de vérification le dit à cette étape.
   */
  skippedBefore?: string;
}

const DB = 'fd-html';
const STORE = 'pages';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'order' });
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

export const htmlStore = {
  all: () => tx<PendingHtmlPage[]>('readonly', (s) => s.getAll() as IDBRequest<PendingHtmlPage[]>),
  count: () => tx<number>('readonly', (s) => s.count()),
  put: (p: PendingHtmlPage) => tx('readwrite', (s) => s.put(p)),
  clear: () => tx('readwrite', (s) => s.clear()),
  /** L60 §2 : « Annuler » de la carte « Étape n capturée » (dernière page). */
  remove: (order: number) => tx('readwrite', (s) => s.delete(order)),
  async last(): Promise<PendingHtmlPage | null> {
    const all = await htmlStore.all();
    return all.sort((a, b) => b.order - a.order)[0] ?? null;
  },
};
