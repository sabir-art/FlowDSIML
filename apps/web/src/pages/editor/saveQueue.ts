/**
 * File d'écriture de l'éditeur (persistance optimiste de useDemoEditor) : les patchs sont fusionnés par
 * ligne (`table:id`), puis écrits en base par `flush()`.
 *
 * Aucune écriture n'est perdue :
 *  - en cas d'échec, l'écriture refusée et celles qui n'ont pas encore été envoyées sont remises dans la file ;
 *  - une écriture plus récente sur la même clé, arrivée pendant l'envoi, garde la priorité : seuls les champs
 *    qu'elle ne touche pas reprennent la valeur refusée ;
 *  - les envois ne se chevauchent jamais (un `flush()` attend le précédent), pour qu'une valeur ancienne ne
 *    puisse pas être écrite après une plus récente ;
 *  - la reprise a lieu au prochain `flush()` (prochaine modification, action de structure, sortie de page), au
 *    retour du réseau (`online`, branché par le hook), et seule après un échec : nouvel essai après 5 s, 15 s,
 *    30 s, puis toutes les 30 s (un refus du serveur sans coupure réseau repart aussi). La minuterie est
 *    annulée dès qu'une écriture passe, et pour de bon quand la page est quittée (`dispose()`).
 */

export type Patch = Record<string, unknown>;
export interface Pending<T extends string = string> {
  table: T;
  id: string;
  patch: Patch;
}
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface SaveQueue<T extends string = string> {
  /** Ajoute un patch (fusionné avec celui en attente pour la même ligne). */
  add(table: T, id: string, patch: Patch): void;
  /** Écrit tout ce qui est en attente. Rend `true` si tout est enregistré. */
  flush(): Promise<boolean>;
  /** Écritures en attente (copie), pour les tests et le diagnostic. */
  pending(): Pending<T>[];
  /** Reste-t-il une écriture, en attente ou en route ? Vrai du premier patch ajouté à la dernière réponse d'une série. */
  busy(): boolean;
  /** Page quittée : arrête la minuterie de nouvel essai, et n'en relance plus (le dernier flush reste permis). */
  dispose(): void;
  /** Page (re)montée : réarme la minuterie après un `dispose()` (StrictMode démonte puis remonte). */
  resume(): void;
}

/** Délais des nouveaux essais après un échec ; le dernier se répète. */
export const RETRY_DELAYS_MS = [5000, 15000, 30000];
/**
 * Échecs de suite à partir desquels l'échec est définitif pour la personne (décision du chef, 08/12) : l'écriture
 * puis 3 nouveaux essais automatiques ratés (à 5 s, 20 s et 50 s). Avant, l'état « nouvel essai automatique »
 * suffit ; ensuite, bandeau et « Réessayer ». Les essais continuent toutes les 30 s.
 */
export const GIVE_UP_AFTER = 4;

const keyOf = (table: string, id: string) => `${table}:${id}`;

/** Remet des écritures refusées dans la file, sous les écritures plus récentes de la même ligne. */
export function requeue<T extends string>(file: Map<string, Pending<T>>, failed: Pending<T>[]): void {
  for (const item of failed) {
    const key = keyOf(item.table, item.id);
    const newer = file.get(key);
    file.set(key, { ...item, patch: { ...item.patch, ...(newer?.patch ?? {}) } });
  }
}

export function createSaveQueue<T extends string>(opts: {
  write: (item: Pending<T>) => Promise<void>;
  onState?: (s: SaveState) => void;
  /** Écriture refusée ; `failures` : échecs de suite, celui-ci compris (définitif à partir de GIVE_UP_AFTER). */
  onError?: (e: unknown, failures: number) => void;
  retryDelays?: number[];
}): SaveQueue<T> {
  const file = new Map<string, Pending<T>>();
  let running: Promise<boolean> = Promise.resolve(true);
  const delays = opts.retryDelays ?? RETRY_DELAYS_MS;
  /** Écritures sorties de la file, dont la réponse n'est pas encore là. */
  let sending = 0;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const stopRetry = () => {
    if (retry !== undefined) clearTimeout(retry);
    retry = undefined;
  };

  const run = async (): Promise<boolean> => {
    const items = [...file.values()];
    file.clear();
    if (!items.length) return true;
    sending = items.length;
    opts.onState?.('saving');
    for (let i = 0; i < items.length; i++) {
      try {
        await opts.write(items[i]!);
        sending--;
      } catch (e) {
        requeue(file, items.slice(i));
        sending = 0;
        failures++;
        opts.onError?.(e, failures);
        opts.onState?.('error');
        stopRetry();
        if (delays.length && !disposed) {
          const wait = delays[Math.min(failures - 1, delays.length - 1)]!;
          retry = setTimeout(() => {
            retry = undefined;
            void queue.flush();
          }, wait);
        }
        return false;
      }
    }
    failures = 0;
    stopRetry();
    // Une modification arrivée pendant l'envoi reste « en cours » : son propre flush dira la suite
    opts.onState?.(file.size ? 'saving' : 'saved');
    return true;
  };

  const queue: SaveQueue<T> = {
    add(table, id, patch) {
      const key = keyOf(table, id);
      const prev = file.get(key);
      file.set(key, { table, id, patch: { ...(prev?.patch ?? {}), ...patch } });
    },
    flush() {
      running = running.then(run, run);
      return running;
    },
    pending: () => [...file.values()].map((p) => ({ ...p, patch: { ...p.patch } })),
    busy: () => file.size > 0 || sending > 0,
    dispose() {
      disposed = true;
      stopRetry();
    },
    resume() {
      disposed = false;
    },
  };
  return queue;
}
