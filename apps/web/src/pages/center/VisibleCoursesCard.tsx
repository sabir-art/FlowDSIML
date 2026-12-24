import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FolderOpen,
  GripVertical,
  Layers,
  PenLine,
  Plus,
  Route,
  Settings2,
  Tag,
  Trash2,
  Type,
} from 'lucide-react';
import { Button, EmptyState } from '@flowdsiml/ui';
import { LoadError } from '../../components/Skeleton';
import { Menu, type MenuItem } from '../../components/Menu';
import type { PathSummary } from './centerDraft';
import { AUTO_DEFAULT, moveSection, type DraftSection, type ModuleSection } from './centerSections';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Formation du brouillon, avec son résumé (absente si la formation a été supprimée). */
export type VisibleCourse = { id: string; visible: boolean; info?: PathSummary };

/**
 * L14-09, lot 2 (F4 §3) : carte « Sections » du centre. Parcours, Collection et Automatique dans l'ordre de la page,
 * réordonnables (poignée, Alt + flèches, boutons), avec leur badge et un menu ⋯ (Renommer, Modifier, Masquer,
 * Supprimer). Un Parcours se gère dans « Gérer les formations » ; il ne se supprime pas d'ici, il se masque.
 */
export function VisibleCoursesCard({
  sections,
  paths,
  tagNames,
  counts,
  onChange,
  onManage,
  onCreate,
  onAdd,
  onEdit,
  onRename,
  onDelete,
  failed = false,
  onRetry,
}: {
  sections: DraftSection[];
  paths: PathSummary[];
  tagNames: Map<string, string>;
  counts: { paths: Record<string, number> };
  onChange: (next: DraftSection[]) => void;
  onManage: () => void;
  /** r109 A1 : « Créer une formation » de l'état vide (fenêtre des formations, sur le champ de la nouvelle). */
  onCreate: () => void;
  onAdd: (type: 'collection' | 'auto') => void;
  onEdit: (s: ModuleSection) => void;
  onRename: (s: ModuleSection) => void;
  onDelete: (s: ModuleSection) => void;
  /** ERR-01 §1.6 : formations non lues, LoadError à la place de « Aucune formation à afficher ». */
  failed?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const dragFrom = useRef<number | null>(null);
  // Parcours d'une formation supprimée : pas de ligne (le brouillon est recalé au chargement)
  const rows = sections.filter((s) => s.type !== 'path' || paths.some((p) => p.id === s.pathId));
  const move = (i: number, to: number) => {
    const from = sections.indexOf(rows[i]!);
    const dest = sections.indexOf(rows[to]!);
    if (from < 0 || dest < 0) return;
    onChange(moveSection(sections, from, dest));
  };
  const toggle = (s: DraftSection, visible: boolean) =>
    onChange(sections.map((x) => (x.id === s.id ? { ...x, visible } : x)));
  const titleOf = (s: DraftSection) =>
    s.type === 'path'
      ? paths.find((p) => p.id === s.pathId)?.title || t('learners.untitled')
      : s.title || t('learners.untitled');
  const metaOf = (s: DraftSection) => {
    if (s.type === 'collection') return [t('center.sections.metaCollection', { count: s.demoIds.length })];
    if (s.type === 'auto')
      return [
        s.rule.by === 'recent'
          ? t('center.sections.metaRecent', { count: s.rule.days })
          : t('center.sections.metaTags', {
              tags: s.rule.tagIds.map((id) => tagNames.get(id) ?? '?').join(', '),
            }),
        t('center.sections.metaLimit', { count: s.limit ?? AUTO_DEFAULT.limit }),
      ];
    const p = paths.find((x) => x.id === s.pathId)!;
    return [
      t('learners.fo.modules', { count: p.published }),
      p.ordered ? t('center.ordered') : null,
      p.protectedCount ? t('center.protected', { count: p.protectedCount }) : null,
      p.expiredCount ? t('center.expired', { count: p.expiredCount }) : null,
      p.published === 0 ? t('center.noPublished') : null,
      p.tags.length ? p.tags.join(', ') : null,
      // Recette UX 837d3a6d (P3) : le nombre d'apprenants est dans la méta
      t('learners.count', { count: counts.paths[s.pathId] ?? 0 }),
    ];
  };
  const menuOf = (s: DraftSection): MenuItem[] => {
    const vis: MenuItem = s.visible
      ? { label: t('center.sections.hide'), icon: <EyeOff />, onSelect: () => toggle(s, false) }
      : { label: t('center.sections.show'), icon: <Eye />, onSelect: () => toggle(s, true) };
    if (s.type === 'path')
      return [{ label: t('center.sections.edit'), icon: <PenLine />, onSelect: onManage }, vis];
    return [
      { label: t('center.sections.rename'), icon: <Type />, onSelect: () => onRename(s) },
      { label: t('center.sections.edit'), icon: <PenLine />, onSelect: () => onEdit(s) },
      vis,
      { label: t('center.sections.delete'), icon: <Trash2 />, danger: true, onSelect: () => onDelete(s) },
    ];
  };

  return (
    <section className="fd-card" aria-labelledby="c-vis">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <Layers {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-vis">
          {t('center.sections.title')}
        </h2>
        {/* EMPTY-01 : les actions restent dans la barre de la section, même vide */}
        <span className="sec14-acts">
          <Button size="sm" variant="ghost" icon={<Settings2 />} onClick={onManage}>
            {t('learners.paths.manage')}
          </Button>
          <Menu
            label={t('center.sections.add')}
            trigger={{ icon: <Plus />, text: t('center.sections.add') }}
            items={[
              {
                label: t('center.sections.addCollection'),
                icon: <FolderOpen />,
                end: <span className="fd-help">{t('center.sections.addCollectionHint')}</span>,
                onSelect: () => onAdd('collection'),
              },
              {
                label: t('center.sections.addAuto'),
                icon: <Tag />,
                end: <span className="fd-help">{t('center.sections.addAutoHint')}</span>,
                onSelect: () => onAdd('auto'),
              },
            ]}
          />
        </span>
      </div>
      {failed ? (
        <LoadError title={t('loading.pageError')} body={t('loading.errorBody')} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState
          level={3}
          illustration={3}
          title={t('center.visibleEmpty')}
          body={t('center.visibleEmptyHelp')}
          action={
            <Button variant="primary" icon={<Plus />} onClick={onCreate}>
              {t('center.guide.create')}
            </Button>
          }
        />
      ) : (
        <>
          <ul className="vis" aria-label={t('center.sections.order')}>
            {rows.map((s, i) => {
              const title = titleOf(s);
              const parts = [...metaOf(s), !s.visible ? t('center.hidden') : null].filter(Boolean);
              return (
                <li
                  key={s.id}
                  className={s.visible ? undefined : 'off'}
                  data-type={s.type}
                  draggable
                  onDragStart={() => (dragFrom.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    const from = dragFrom.current;
                    dragFrom.current = null;
                    if (from !== null && from !== i) move(from, i);
                  }}
                >
                  <span className="grip" title={t('center.dragHint')} aria-hidden="true">
                    <GripVertical />
                  </span>
                  <input
                    type="checkbox"
                    checked={s.visible}
                    aria-label={t('center.show', { title })}
                    aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                    onChange={(e) => toggle(s, e.target.checked)}
                    onKeyDown={(e) => {
                      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                        e.preventDefault();
                        move(i, i + (e.key === 'ArrowUp' ? -1 : 1));
                        const el = e.currentTarget;
                        requestAnimationFrame(() => el.focus());
                      }
                    }}
                  />
                  <span>
                    <b>{title}</b>
                    <small>{parts.join(' · ')}</small>
                  </span>
                  <span className="vis-end">
                    <span className="fd-badge vis-type">
                      {s.type === 'path' ? (
                        <Route {...ICON} />
                      ) : s.type === 'collection' ? (
                        <FolderOpen {...ICON} />
                      ) : (
                        <Tag {...ICON} />
                      )}
                      {t(`center.sections.type_${s.type}`)}
                    </span>
                    {/* L34 (WCAG 2.5.7) : réordonner sans glisser, d'un clic ; flèches et ⋯ restent ensemble */}
                    <span className="vis-acts">
                      <span className="vis-move">
                        <button
                          type="button"
                          className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                          aria-label={t('center.moveUp', { title })}
                          disabled={i === 0}
                          onClick={() => move(i, i - 1)}
                        >
                          <ArrowUp aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                          aria-label={t('center.moveDown', { title })}
                          disabled={i === rows.length - 1}
                          onClick={() => move(i, i + 1)}
                        >
                          <ArrowDown aria-hidden="true" />
                        </button>
                      </span>
                      <Menu label={t('center.sections.more', { title })} items={menuOf(s)} />
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="fd-help cfg-help">{t('center.visibleHelp')}</p>
          <p className="fd-help cfg-help">{t('center.sections.help')}</p>
        </>
      )}
    </section>
  );
}
