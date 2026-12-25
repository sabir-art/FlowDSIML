/**
 * r107 (spec mes-demos-selection-vignettes §4 et §5) : actions groupées de Mes démos.
 * Un toast unique résume, avec « Annuler » pendant 10 s ; un résultat partiel passe en attention, dit la raison en
 * mots, et laisse les démos refusées sélectionnées (elles seules). La sélection est vidée après une action réussie,
 * sauf après Étiquettes.
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tables } from '@flowdsiml/supabase-types';
import { DEMO_TAG_LIMIT, type WorkspaceTags } from '../../components/Tags';
import { useToast } from '../../components/Toast';
import { publicDemoUrl } from '../../lib/embed';
import { demosBulk, demosStatusRestore, duplicateDemo } from './api';
import type { DemoSelection } from './useDemoSelection';

type Demo = Tables<'demos'>;
type FolderRow = Tables<'folders'>;
type Bulk = {
  done: Array<{ id: string; was: string; folder: string | null }>;
  refused: Array<{ id: string; reason: string }>;
};

export const MAX_BULK = 200;
export const MAX_DUPLICATE = 20;
const UNDO_MS = 10_000;

const asBulk = (v: unknown): Bulk => {
  const b = (v ?? {}) as Partial<Bulk>;
  return { done: b.done ?? [], refused: b.refused ?? [] };
};

/** La carte archivée, supprimée ou déplacée emporte le focus avec elle : il va au titre de la liste. */
export function focusListIfLost() {
  requestAnimationFrame(() => {
    const at = document.activeElement;
    if (!at || at === document.body)
      document.getElementById('demos-list-title')?.focus({ preventScroll: true });
  });
}

export function useBulkDemoActions({
  demos,
  selection,
  folders,
  tagStore,
  reload,
}: {
  demos: Demo[];
  selection: DemoSelection;
  folders: FolderRow[];
  tagStore: WorkspaceTags;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  /** Fenêtre ouverte : confirmation de suppression ou d'archivage, choix du dossier, étiquettes. */
  const [dialog, setDialog] = useState<'delete' | 'archive' | 'move' | 'tags' | null>(null);
  const [busy, setBusy] = useState(false);
  /** r113 : Archiver depuis le menu d'une carte vise cette démo seule, sans toucher à la sélection. */
  const single = useRef<Demo | null>(null);
  const picked = () => (single.current ? [single.current] : demos.filter((d) => selection.has(d.id)));

  /** Toast du résultat : réussite (« Annuler » 10 s) ou résultat partiel (attention, refusées gardées). */
  function report(
    key: string,
    r: Bulk,
    undo: (() => Promise<void>) | null,
    vars: Record<string, unknown> = {},
    keepSelection = false,
  ) {
    const doneText = t(`demos.sel.${key}`, { count: r.done.length, ...vars });
    const action = undo
      ? {
          label: t('demos.sel.undo'),
          durationMs: UNDO_MS,
          onClick: () =>
            void undo().then(async () => {
              await reload();
              toast(t('demos.sel.undone'));
            }),
        }
      : undefined;
    if (single.current) {
      // Démo seule : le toast dit le résultat, la sélection ne change pas
      if (r.refused.length)
        failed(
          r.refused.map((x) => x.id),
          r.refused[0]!.reason,
        );
      else toast(doneText, action);
    } else if (r.refused.length) {
      toast(
        `${doneText}. ${t('demos.sel.refused', { count: r.refused.length, reason: reasonOf(r.refused[0]!.reason) })}`,
        action,
        {
          tone: 'warning',
        },
      );
      selection.set(r.refused.map((x) => x.id));
    } else {
      toast(doneText, action);
      if (!keepSelection) selection.clear();
    }
  }
  /** Raison d'un refus, en mots (spec §5). */
  const reasonOf = (code: string) =>
    t(
      `demos.sel.reason_${code === 'forbidden' || code === 'limit' || code === 'network' ? code : 'not_found'}`,
    );
  const failed = (ids: string[], code = 'network') => {
    toast(t('demos.sel.refused', { count: ids.length, reason: reasonOf(code) }), undefined, {
      tone: 'warning',
    });
  };
  const tooMany = (n: number, max: number) => {
    if (n <= max) return false;
    toast(t(max === MAX_DUPLICATE ? 'demos.sel.limitDuplicate' : 'demos.sel.limit'), undefined, {
      tone: 'warning',
    });
    return true;
  };

  async function bulk(ids: string[], action: string, folder?: string | null) {
    const { data, error } = await demosBulk({
      p_ids: ids,
      p_action: action,
      ...(folder !== undefined ? { p_folder: folder ?? undefined } : {}),
    });
    if (error) throw error;
    return asBulk(data);
  }
  const run = async (fn: () => Promise<void>, ids: string[]) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      failed(ids);
    } finally {
      setBusy(false);
      single.current = null;
      await reload();
      focusListIfLost();
    }
  };

  // ===== Actions =====

  const restoreStatus = (r: Bulk) => async () => {
    await demosStatusRestore({ p_items: r.done.map((x) => ({ id: x.id, status: x.was })) });
  };

  const close = () => {
    setDialog(null);
    single.current = null;
  };

  async function doArchive() {
    const ids = picked()
      .filter((d) => d.status !== 'archived')
      .map((d) => d.id);
    setDialog(null);
    await run(async () => {
      const r = await bulk(ids, 'archive');
      report('archived', r, restoreStatus(r));
    }, ids);
  }

  async function doDelete() {
    const ids = picked().map((d) => d.id);
    setDialog(null);
    await run(async () => {
      const r = await bulk(ids, 'delete');
      // Annuler : suppression douce levée, la démo et sa publication reviennent telles quelles
      report(
        'deleted',
        r,
        async () =>
          void (await bulk(
            r.done.map((x) => x.id),
            'restore',
          )),
      );
    }, ids);
  }

  async function doMove(folderId: string | null) {
    const ids = picked().map((d) => d.id);
    setDialog(null);
    const name = folderId ? (folders.find((f) => f.id === folderId)?.name ?? '') : t('demos.noFolder');
    await run(async () => {
      const r = await bulk(ids, 'move', folderId);
      report(
        'moved',
        r,
        async () => {
          // Chaque démo retourne dans son dossier d'avant
          const byFolder = new Map<string | null, string[]>();
          for (const x of r.done) byFolder.set(x.folder, [...(byFolder.get(x.folder) ?? []), x.id]);
          for (const [f, list] of byFolder) await bulk(list, 'move', f);
        },
        { folder: name },
      );
    }, ids);
  }

  /**
   * §6 : étiquettes en groupe. `changes` : étiquettes changées seulement (true : ajoutée à toutes, false : retirée de
   * toutes). Une démo qui a déjà 5 étiquettes est refusée pour l'ajout (raison dite).
   */
  async function doTags(changes: Map<string, boolean>) {
    const list = picked();
    setDialog(null);
    await run(
      async () => {
        const done = new Set<string>();
        const refused = new Map<string, string>();
        for (const d of list) {
          const own = new Set(tagStore.tagsOf(d.id).map((x) => x.id));
          let count = own.size;
          for (const [tagId, on] of changes) {
            if (on === own.has(tagId)) continue;
            if (on && count >= DEMO_TAG_LIMIT) {
              refused.set(d.id, 'limit');
              continue;
            }
            const ok = await tagStore.toggle(d.id, tagId, on);
            if (!ok) refused.set(d.id, 'forbidden');
            else {
              count += on ? 1 : -1;
              done.add(d.id);
            }
          }
        }
        tagStore.setError(null);
        await tagStore.reload();
        report(
          'tagged',
          {
            done: [...done].filter((id) => !refused.has(id)).map((id) => ({ id, was: '', folder: null })),
            refused: [...refused].map(([id, reason]) => ({ id, reason })),
          },
          null,
          {},
          true,
        );
      },
      list.map((d) => d.id),
    );
  }

  return {
    dialog,
    close,
    busy,
    picked,
    actions: {
      archive: () => {
        const list = picked();
        if (tooMany(list.length, MAX_BULK)) return;
        // Une fenêtre seulement si au moins une démo publiée perd son lien
        if (list.some((d) => d.status === 'published')) setDialog('archive');
        else void doArchive();
      },
      /** r113 : menu « ⋯ » d'une carte, une démo seule (même règle que le groupe). */
      archiveOne: (d: Demo) => {
        single.current = d;
        if (d.status === 'published') setDialog('archive');
        else void doArchive();
      },
      /** Menu « ⋯ » d'une carte : même fenêtre que le groupe, ouverte sur le dossier de la démo. */
      moveOne: (d: Demo) => {
        single.current = d;
        setDialog('move');
      },
      unarchiveOne: (d: Demo) => {
        single.current = d;
        void run(async () => {
          const r = await bulk([d.id], 'unarchive');
          report('unarchived', r, restoreStatus(r));
        }, [d.id]);
      },
      unarchive: () => {
        const ids = picked().map((d) => d.id);
        if (tooMany(ids.length, MAX_BULK)) return;
        void run(async () => {
          const r = await bulk(ids, 'unarchive');
          report('unarchived', r, restoreStatus(r));
        }, ids);
      },
      delete: () => {
        if (!tooMany(picked().length, MAX_BULK)) setDialog('delete');
      },
      move: () => {
        if (!tooMany(picked().length, MAX_BULK)) setDialog('move');
      },
      tags: () => {
        if (!tooMany(picked().length, MAX_BULK)) setDialog('tags');
      },
      duplicate: () => {
        const list = picked();
        if (tooMany(list.length, MAX_DUPLICATE)) return;
        void run(
          async () => {
            const copies: string[] = [];
            const refused: Bulk['refused'] = [];
            for (const d of list) {
              const { data, error } = await duplicateDemo({ p_demo: d.id });
              if (error || typeof data !== 'string') refused.push({ id: d.id, reason: 'forbidden' });
              else copies.push(data);
            }
            report(
              'duplicated',
              { done: copies.map((id) => ({ id, was: 'draft', folder: null })), refused },
              // Annuler supprime les copies
              async () => void (await bulk(copies, 'delete')),
            );
          },
          list.map((d) => d.id),
        );
      },
      copyLinks: () => {
        const urls = picked()
          .filter((d) => d.status === 'published')
          .map((d) => publicDemoUrl(d.id));
        void navigator.clipboard?.writeText(urls.join('\n')).then(() => {
          toast(t('demos.sel.linksCopied', { count: urls.length }));
        });
      },
    },
    confirm: { archive: doArchive, delete: doDelete, move: doMove, tags: doTags },
  };
}
