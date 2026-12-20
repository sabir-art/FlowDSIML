/**
 * r107 (spec mes-demos-selection-vignettes §3) : barre d'actions de la sélection, flottante en bas, centrée.
 * À 390 px : le compteur, Supprimer, « ⋯ » (les autres actions, avec libellés) et la fermeture.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, ArchiveRestore, Copy, FolderInput, Link2, Tag, Trash2, X } from 'lucide-react';
import { Menu, type MenuItem } from '../../components/Menu';
import { useMediaQuery } from '../../lib/useMediaQuery';

export interface SelectionActions {
  duplicate: () => void;
  move: () => void;
  tags: () => void;
  archive: () => void;
  unarchive: () => void;
  copyLinks: () => void;
  delete: () => void;
  clear: () => void;
  selectAll: () => void;
}

export function SelectionBar({
  count,
  total,
  allArchived,
  anyPublished,
  canDelete,
  actions,
}: {
  count: number;
  /** Démos du filtre en cours. */
  total: number;
  allArchived: boolean;
  anyPublished: boolean;
  canDelete: boolean;
  actions: SelectionActions;
}) {
  const { t } = useTranslation();
  const narrow = !useMediaQuery('(min-width: 640px)');
  const bar = useRef<HTMLDivElement>(null);
  // Centrée sur la liste des démos, à droite de la colonne Dossiers qu'elle ne recouvre jamais (recette UX 15dfec6b) ;
  // sans la liste, sur la zone de contenu. Relu quand la zone change de largeur
  useLayoutEffect(() => {
    const el = bar.current;
    const zone = document.querySelector<HTMLElement>('.demos-section') ?? document.getElementById('main');
    if (!el || !zone) return;
    const sync = () => {
      const r = zone.getBoundingClientRect();
      el.style.setProperty('--sel-x', `${Math.round(r.left + r.width / 2)}px`);
      el.style.setProperty('--sel-w', `${Math.round(r.width)}px`);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(zone);
    return () => ro.disconnect();
  }, []);
  const items: Array<{ key: string; icon: ReactNode; label: string; on: () => void }> = [
    { key: 'dup', icon: <Copy />, label: t('demos.sel.duplicate'), on: actions.duplicate },
    { key: 'move', icon: <FolderInput />, label: t('demos.sel.move'), on: actions.move },
    { key: 'tags', icon: <Tag />, label: t('demos.sel.tags'), on: actions.tags },
    allArchived
      ? { key: 'unarch', icon: <ArchiveRestore />, label: t('demos.sel.unarchive'), on: actions.unarchive }
      : { key: 'arch', icon: <Archive />, label: t('demos.sel.archive'), on: actions.archive },
    ...(anyPublished
      ? [{ key: 'links', icon: <Link2 />, label: t('demos.sel.copyLinks'), on: actions.copyLinks }]
      : []),
  ];
  const del = canDelete && (
    <button type="button" className="fd-btn fd-btn--ghost fd-btn--sm sel-del" onClick={actions.delete}>
      <span className="fd-btn__icon" aria-hidden="true">
        <Trash2 />
      </span>
      {t('demos.sel.delete')}
    </button>
  );
  const menuItems: MenuItem[] = items.map((x) => ({ label: x.label, icon: x.icon, onSelect: x.on }));
  return (
    <div ref={bar} className="sel-bar" role="toolbar" aria-label={t('demos.sel.toolbar')}>
      <span className="sel-count" aria-live="polite">
        {t(narrow ? 'demos.sel.countShort' : 'demos.sel.count', { count })}
      </span>
      {count < total && !narrow && (
        <button type="button" className="sel-all" onClick={actions.selectAll}>
          {t('demos.sel.selectAll', { count: total })}
        </button>
      )}
      {narrow ? (
        // À 390 px (spec §3) : le compteur, Supprimer, « ⋯ » (les autres actions), la fermeture
        <>
          {del}
          <Menu label={t('demos.sel.more')} items={menuItems} />
        </>
      ) : (
        <>
          {items.map((x) => (
            <button key={x.key} type="button" className="fd-btn fd-btn--ghost fd-btn--sm" onClick={x.on}>
              <span className="fd-btn__icon" aria-hidden="true">
                {x.icon}
              </span>
              {x.label}
            </button>
          ))}
          {canDelete && <span className="sel-sep" aria-hidden="true" />}
          {del}
        </>
      )}
      <button
        type="button"
        className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm sel-close"
        aria-label={t('demos.sel.clear')}
        onClick={actions.clear}
      >
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
