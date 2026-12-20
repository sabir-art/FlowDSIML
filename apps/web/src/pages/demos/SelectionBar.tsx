/**
 * r107 (spec mes-demos-selection-vignettes §3) : barre d'actions de la sélection, flottante en bas, centrée.
 * À 390 px : le compteur, Supprimer, « ⋯ » (les autres actions, avec libellés) et la fermeture.
 * Plus large (recette UX ec3f7515) : toujours une ligne, dans la largeur de la liste. Le compteur, Supprimer et la
 * fermeture restent ; les actions qui ne tiennent pas passent dans « ⋯ » (ordre OVERFLOW).
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, ArchiveRestore, CheckSquare, Copy, FolderInput, Link2, Tag, Trash2, X } from 'lucide-react';
import { Menu, type MenuItem } from '../../components/Menu';
import { useMediaQuery } from '../../lib/useMediaQuery';

/** Ordre de passage dans « ⋯ » quand la barre ne tient pas ; « Tout sélectionner » en tout dernier recours. */
const OVERFLOW = ['links', 'move', 'dup', 'tags', 'arch', 'unarch', 'all'];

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
  /** Nombre d'éléments passés dans « ⋯ » (dans l'ordre OVERFLOW), recalculé quand la largeur change. */
  const [folded, setFolded] = useState(0);
  /** Largeur de la liste relue : la mesure reprend (même si rien n'était replié). */
  const [measure, setMeasure] = useState(0);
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
      setFolded(0);
      setMeasure((n) => n + 1);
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
  const showAll = count < total;
  const foldable = OVERFLOW.filter((k) => (k === 'all' ? showAll : items.some((x) => x.key === k)));
  const foldedKeys = new Set(narrow ? [] : foldable.slice(0, folded));
  const shown = items.filter((x) => !foldedKeys.has(x.key));
  const inMenu = narrow ? items : items.filter((x) => foldedKeys.has(x.key));
  const menuItems: Array<MenuItem | 'separator'> = [
    // « Tout sélectionner » replié : en tête, séparé des actions (action de sélection, recette UX)
    ...(foldedKeys.has('all')
      ? [
          {
            label: t('demos.sel.selectAll', { count: total }),
            icon: <CheckSquare />,
            onSelect: actions.selectAll,
          },
          'separator' as const,
        ]
      : []),
    ...inMenu.map((x) => ({ label: x.label, icon: x.icon, onSelect: x.on })),
  ];
  // Autres actions (archivées, publiées) ou autre nombre : mesure reprise depuis le début
  const itemsKey = `${items.map((x) => x.key).join()}|${showAll}|${count}`;
  useEffect(() => setFolded(0), [itemsKey]);
  // Contenu plus large que la barre : un élément de plus passe dans « ⋯ », jusqu'à ce que tout tienne sur une ligne
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || narrow) return;
    if (el.scrollWidth > el.clientWidth + 1 && folded < foldable.length) setFolded(folded + 1);
  }, [narrow, folded, foldable.length, measure, itemsKey]);
  return (
    <div ref={bar} className="sel-bar" role="toolbar" aria-label={t('demos.sel.toolbar')}>
      <span className="sel-count" aria-live="polite">
        {t(narrow ? 'demos.sel.countShort' : 'demos.sel.count', { count })}
      </span>
      {showAll && !narrow && !foldedKeys.has('all') && (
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
          {shown.map((x) => (
            <button key={x.key} type="button" className="fd-btn fd-btn--ghost fd-btn--sm" onClick={x.on}>
              <span className="fd-btn__icon" aria-hidden="true">
                {x.icon}
              </span>
              {x.label}
            </button>
          ))}
          {menuItems.length > 0 && <Menu label={t('demos.sel.more')} items={menuItems} />}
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
