import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, GraduationCap, GripVertical, Settings2 } from 'lucide-react';
import { Button, EmptyState } from '@flowdsiml/ui';
import { CenterPreview } from '../../components/EmptyPreviews';
import { LoadError } from '../../components/Skeleton';
import type { CenterDraft, PathSummary } from './centerDraft';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Formation du brouillon, avec son résumé (absente si la formation a été supprimée). */
export type VisibleCourse = { id: string; visible: boolean; info?: PathSummary };

/** L14-09 : carte « Formations visibles » du centre (ordre, visibilité, « Gérer les formations »). */
export function VisibleCoursesCard({
  draft,
  visible,
  counts,
  update,
  onManage,
  failed = false,
  onRetry,
}: {
  draft: CenterDraft;
  visible: VisibleCourse[];
  counts: { paths: Record<string, number> };
  update: (patch: Partial<CenterDraft>) => void;
  onManage: () => void;
  /** ERR-01 §1.6 : formations non lues, LoadError à la place de « Aucune formation à afficher ». */
  failed?: boolean;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const dragFrom = useRef<number | null>(null);
  function move(i: number, d: -1 | 1) {
    const list = [...(draft.paths ?? [])];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    update({ paths: list });
  }
  return (
    <section className="fd-card" aria-labelledby="c-vis">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <GraduationCap {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-vis">
          {t('center.visible')}
        </h2>
        {/* EMPTY-01 : l'action reste dans la barre de la section, même vide */}
        <Button size="sm" icon={<Settings2 />} onClick={onManage}>
          {t('learners.paths.manage')}
        </Button>
      </div>
      {failed ? (
        <LoadError title={t('loading.pageError')} body={t('loading.errorBody')} onRetry={onRetry} />
      ) : visible.length === 0 ? (
        <EmptyState
          level={3}
          preview={<CenterPreview />}
          title={t('center.visibleEmpty')}
          body={t('center.visibleEmptyHelp')}
        />
      ) : (
        <>
          <ul className="vis" aria-label={t('center.visibleOrder')}>
            {visible.map((x, i) => {
              const p = x.info!;
              const parts = [
                t('learners.fo.modules', { count: p.published }),
                p.ordered ? t('center.ordered') : null,
                p.protectedCount ? t('center.protected', { count: p.protectedCount }) : null,
                p.expiredCount ? t('center.expired', { count: p.expiredCount }) : null,
                p.published === 0 ? t('center.noPublished') : null,
                !x.visible ? t('center.hidden') : null,
                p.tags.length ? p.tags.join(', ') : null,
              ].filter(Boolean);
              return (
                <li
                  key={x.id}
                  className={x.visible ? undefined : 'off'}
                  draggable
                  onDragStart={() => (dragFrom.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    const from = dragFrom.current;
                    dragFrom.current = null;
                    if (from === null || from === i) return;
                    const list = [...(draft.paths ?? [])];
                    const [it] = list.splice(from, 1);
                    list.splice(i, 0, it!);
                    update({ paths: list });
                  }}
                >
                  <span className="grip" title={t('center.dragHint')} aria-hidden="true">
                    <GripVertical />
                  </span>
                  <input
                    type="checkbox"
                    checked={x.visible}
                    aria-label={t('center.show', { title: p.title })}
                    aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                    onChange={(e) =>
                      update({
                        paths: (draft.paths ?? []).map((y) =>
                          y.id === x.id ? { ...y, visible: e.target.checked } : y,
                        ),
                      })
                    }
                    onKeyDown={(e) => {
                      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                        e.preventDefault();
                        move(i, e.key === 'ArrowUp' ? -1 : 1);
                        const el = e.currentTarget;
                        requestAnimationFrame(() => el.focus());
                      }
                    }}
                  />
                  <span>
                    <b>{p.title || t('learners.untitled')}</b>
                    <small>{parts.join(' · ')}</small>
                  </span>
                  <span className="fd-help">{t('learners.count', { count: counts.paths[p.id] ?? 0 })}</span>
                  {/* L34 (WCAG 2.5.7) : réordonner sans glisser, d'un clic */}
                  <span className="vis-move">
                    <button
                      type="button"
                      className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                      aria-label={t('center.moveUp', { title: p.title || t('learners.untitled') })}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                      aria-label={t('center.moveDown', { title: p.title || t('learners.untitled') })}
                      disabled={i === (draft.paths ?? []).length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown aria-hidden="true" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="fd-help cfg-help">{t('center.visibleHelp')}</p>
        </>
      )}
    </section>
  );
}
