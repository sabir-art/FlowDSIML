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
 *  - la reprise a lieu au prochain `flush()` (prochaine modification, action de structure, sortie de page) ou au
 *    retour du réseau (`online`, branché par le hook).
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
}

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
  onError?: (e: unknown) => void;
}): SaveQueue<T> {
  const file = new Map<string, Pending<T>>();
  let running: Promise<boolean> = Promise.resolve(true);

  const run = async (): Promise<boolean> => {
    const items = [...file.values()];
    file.clear();
    if (!items.length) return true;
    opts.onState?.('saving');
    for (let i = 0; i < items.length; i++) {
      try {
        await opts.write(items[i]!);
      } catch (e) {
        requeue(file, items.slice(i));
        opts.onError?.(e);
        opts.onState?.('error');
        return false;
      }
    }
    // Une modification arrivée pendant l'envoi reste « en cours » : son propre flush dira la suite
    opts.onState?.(file.size ? 'saving' : 'saved');
    return true;
  };

  return {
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
  };
}
