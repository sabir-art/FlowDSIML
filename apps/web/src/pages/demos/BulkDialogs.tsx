/**
 * r107 (spec mes-demos-selection-vignettes §4 et §6) : fenêtres des actions groupées de Mes démos.
 * - Supprimer et Archiver (avec au moins une publiée) : confirmation MODAL-01, focus sur « Annuler ».
 * - Déplacer vers… : choix du dossier ; un dossier restreint dit combien de membres ne verront plus les démos.
 * - Étiquettes : une case à trois états par étiquette (toutes, certaines, aucune) ; « Appliquer » ne touche que
 *   les étiquettes changées.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tables } from '@flowdsiml/supabase-types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TagChip, type WorkspaceTags } from '../../components/Tags';
import { Select } from '@flowdsiml/ui';
import type { useBulkDemoActions } from './useBulkDemoActions';

type Demo = Tables<'demos'>;
type FolderRow = Tables<'folders'>;
type Bulk = ReturnType<typeof useBulkDemoActions>;

/** Titres listés dans la fenêtre de suppression avant « … et N autres ». */
const LISTED = 5;

export function BulkDialogs({
  bulk,
  folders,
  hidden,
  tagStore,
}: {
  bulk: Bulk;
  folders: FolderRow[];
  /** Membres qui ne voient pas chaque dossier restreint. */
  hidden: Record<string, number>;
  tagStore: WorkspaceTags;
}) {
  const { t } = useTranslation();
  const list = bulk.dialog ? bulk.picked() : [];
  const n = list.length;
  const published = list.filter((d) => d.status === 'published').length;
  return (
    <>
      <ConfirmDialog
        open={bulk.dialog === 'delete'}
        alert
        danger
        title={t('demos.sel.deleteTitle', { count: n })}
        body={
          <>
            <ul className="sel-titles">
              {list.slice(0, LISTED).map((d) => (
                <li key={d.id}>{d.title}</li>
              ))}
              {n > LISTED && <li>{t('demos.sel.deleteMore', { count: n - LISTED })}</li>}
            </ul>
            <p>{t('demos.sel.deleteBody')}</p>
          </>
        }
        confirmLabel={t('demos.sel.deleteConfirm', { count: n })}
        onClose={bulk.close}
        onConfirm={bulk.confirm.delete}
      />
      <ConfirmDialog
        open={bulk.dialog === 'archive'}
        title={t('demos.sel.archiveTitle', { count: n })}
        body={t('demos.sel.archiveBody', { count: published })}
        confirmLabel={t('demos.sel.archiveConfirm', { count: n })}
        onClose={bulk.close}
        onConfirm={bulk.confirm.archive}
      />
      {bulk.dialog === 'move' && (
        <MoveDialog
          demos={list}
          folders={folders}
          hidden={hidden}
          onClose={bulk.close}
          onMove={bulk.confirm.move}
        />
      )}
      {bulk.dialog === 'tags' && (
        <TagsBulkDialog demos={list} store={tagStore} onClose={bulk.close} onApply={bulk.confirm.tags} />
      )}
    </>
  );
}

// ===== Déplacer vers… =====

function MoveDialog({
  demos,
  folders,
  hidden,
  onClose,
  onMove,
}: {
  demos: Demo[];
  folders: FolderRow[];
  hidden: Record<string, number>;
  onClose: () => void;
  onMove: (folder: string | null) => Promise<void>;
}) {
  const { t } = useTranslation();
  const one = demos.length === 1 ? demos[0] : undefined;
  const from = one?.folder_id ?? '';
  const [target, setTarget] = useState(from);
  const lost = target && target !== from ? (hidden[target] ?? 0) : 0;
  return (
    <ConfirmDialog
      open
      title={
        one ? t('demos.moveOne', { title: one.title }) : t('demos.sel.moveTitle', { count: demos.length })
      }
      body={
        <>
          <Select
            aria-label={t('demos.sel.moveFolder')}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          >
            <option value="">{t('demos.noFolder')}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
          {/* L27-09 : un dossier restreint cache les démos à des membres */}
          {lost > 0 && (
            <p className="fd-help">
              {t(one ? 'folderAccess.moveWarn' : 'demos.sel.moveWarn', { count: lost })}
            </p>
          )}
        </>
      }
      confirmLabel={t('demos.sel.moveConfirm')}
      onClose={onClose}
      // Une seule démo, dossier inchangé : rien à déplacer
      onConfirm={() => (one && target === from ? onClose() : onMove(target || null))}
    />
  );
}

// ===== Étiquettes en groupe =====

type Tri = 'all' | 'some' | 'none';

function TagsBulkDialog({
  demos,
  store,
  onClose,
  onApply,
}: {
  demos: Demo[];
  store: WorkspaceTags;
  onClose: () => void;
  onApply: (changes: Map<string, boolean>) => Promise<void>;
}) {
  const { t } = useTranslation();
  /** État de départ de chaque étiquette sur la sélection. */
  const start = (tagId: string): Tri => {
    const k = demos.filter((d) => store.links.some((l) => l.demo_id === d.id && l.tag_id === tagId)).length;
    return k === 0 ? 'none' : k === demos.length ? 'all' : 'some';
  };
  const [state, setState] = useState<Record<string, Tri>>({});
  useEffect(() => store.setError(null), []); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = (id: string) => state[id] ?? start(id);
  // Partiel → coché → vide → coché
  const next = (s: Tri): Tri => (s === 'all' ? 'none' : 'all');
  const changes = new Map<string, boolean>();
  for (const [id, s] of Object.entries(state))
    if (s !== start(id) && s !== 'some') changes.set(id, s === 'all');
  return (
    <ConfirmDialog
      open
      title={t('demos.sel.tagsTitle', { count: demos.length })}
      body={
        <>
          <p className="fd-help">{t('demos.sel.tagsHelp')}</p>
          <div className="sel-tags">
            {store.tags.map((x) => {
              const s = cur(x.id);
              return (
                <label key={x.id} className="tg-opt">
                  <input
                    type="checkbox"
                    checked={s === 'all'}
                    ref={(el) => {
                      if (el) el.indeterminate = s === 'some';
                    }}
                    aria-checked={s === 'some' ? 'mixed' : s === 'all'}
                    onChange={() => setState({ ...state, [x.id]: next(s) })}
                  />
                  <TagChip tag={x} />
                </label>
              );
            })}
          </div>
        </>
      }
      confirmLabel={t('demos.sel.tagsApply')}
      confirmDisabled={changes.size === 0}
      onClose={onClose}
      onConfirm={() => onApply(changes)}
    />
  );
}
