import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  BellRing,
  CircleCheck,
  CircleX,
  Download,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, Select } from '@flowdsiml/ui';
import { learnerDetail, setLearnerStructure, setShareLinkCohort } from './api';
import { formatDate, formatDateTime } from '../../lib/format';
import { initials } from '../../lib/initials';
import { canRemind, type LearnerRow, type ProgressData, type RawLearner } from './progress';
import { COHORT_MAX, cohorts } from '../share/linksCsv';
import { NNBSP, LearnerBadge, ProgressBar } from './learnersParts';
import { useOverlayFocus } from './useOverlayFocus';

// ---------------------------------------------------------------------------
// L13-02 : fiche d'un apprenant
// ---------------------------------------------------------------------------
/** Icône d'un événement de l'activité ; sans icône (module ouvert, formulaire, relance), le point de la frise reste. */
type EventIcon = 'done' | 'failed' | 'identified';
const EVENT_ICONS: Record<EventIcon, LucideIcon> = {
  done: CircleCheck,
  failed: CircleX,
  identified: UserCheck,
};

interface Detail {
  events: Array<{ type: string; demoId: string; stepIndex: number | null; at: string }>;
  attempts: Array<{
    demoId: string;
    score: number;
    passed: boolean;
    correct: number;
    total: number;
    at: string;
  }>;
  reminders: string[];
}

export function LearnerDrawer({
  row,
  data,
  now,
  canErase,
  inert,
  onClose,
  onRemind,
  onGrant,
  onExport,
  onErase,
  onChanged,
}: {
  row: LearnerRow;
  data: ProgressData;
  now: number;
  canErase: boolean;
  inert: boolean;
  onClose: () => void;
  onRemind: () => void;
  onGrant: () => void;
  onExport: () => void;
  onErase: () => void;
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const ref = useOverlayFocus(onClose, !inert);
  const [detail, setDetail] = useState<Detail | null>(null);
  const l = row.raw;
  useEffect(() => {
    let alive = true;
    void learnerDetail(l.id).then(({ data: d }) => alive && setDetail(d as unknown as Detail));
    return () => {
      alive = false;
    };
  }, [l.id, row]);
  const title = (demoId: string) =>
    data.paths.flatMap((p) => p.modules).find((m) => m.demoId === demoId)?.title ?? '';
  const structure = data.structures.find((s) => s.id === l.structureId)?.name;
  const display = l.name.trim() || l.email || t('learners.anonymousLink');
  const timeline: Array<{ at: string; text: string; icon?: EventIcon }> = [
    ...(detail?.events ?? []).map((e) => ({
      at: e.at,
      text: t(`learners.fiche.ev.${e.type}`, { title: title(e.demoId) }),
      icon: e.type === 'demo_complete' ? ('done' as const) : undefined,
    })),
    ...(detail?.reminders ?? []).map((at) => ({ at, text: t('learners.fiche.ev.reminder') })),
    ...(detail?.attempts ?? []).map((a) => ({
      at: a.at,
      text: t(a.passed ? 'learners.fiche.ev.quizPassed' : 'learners.fiche.ev.quizFailed', {
        title: title(a.demoId),
        score: `${a.score}${NNBSP}%`,
      }),
      icon: a.passed ? ('done' as const) : ('failed' as const),
    })),
    { at: l.createdAt, text: t(`learners.fiche.ev.identified_${l.source}`), icon: 'identified' as const },
  ]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 30);
  const quizMods = row.paths.flatMap((s) =>
    s.path.modules
      .filter((m) => m.hasQuiz)
      .map((m) => ({ s, m, x: l.modules.find((mm) => mm.demoId === m.demoId) })),
  );

  return createPortal(
    <div className="mk l13-layer">
      <div className="l13-scrim" aria-hidden="true" onClick={onClose} />
      <aside
        className="l13-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="l13-dr-t"
        ref={ref as React.RefObject<HTMLElement>}
        inert={inert}
      >
        <header>
          <span className="avatar" aria-hidden="true">
            {initials(display)}
          </span>
          <div className="grow">
            <h2 id="l13-dr-t" tabIndex={-1} data-autofocus>
              {display}
            </h2>
            <p>
              {[
                l.email && l.name.trim() ? l.email : null,
                structure,
                t(`learners.fiche.since_${l.source}`, { date: formatDate(l.createdAt) }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <LearnerBadge status={row.status}>
              {row.status === 'stale'
                ? t('learners.fiche.inactive', { count: row.inactiveDays })
                : t(`learners.status.${row.status}`)}
            </LearnerBadge>
          </div>
          <Button
            size="sm"
            variant="ghost"
            icon={<X />}
            aria-label={t('learners.fiche.close')}
            onClick={onClose}
          />
        </header>
        <div className="body">
          <label className="fd-field l13-structure">
            <span className="fd-label">{t('learners.filters.structure')}</span>
            <Select
              size="sm"
              value={l.structureId ?? ''}
              onChange={async (e) => {
                await setLearnerStructure(l.id, e.target.value || null);
                await onChanged();
              }}
            >
              <option value="">{t('learners.noStructure')}</option>
              {data.structures.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </label>
          {/* L38-3 : groupe porté par le lien personnalisé de l'apprenant */}
          {l.linkId && (
            <GroupField
              learner={l}
              groups={cohorts(data.learners.map((x) => x.group))}
              onChanged={onChanged}
            />
          )}
          <section>
            <h3>{t('learners.fiche.paths')}</h3>
            {row.paths.length === 0 ? (
              <p className="fd-muted">{t('learners.notStarted')}</p>
            ) : (
              <ul className="l13-mods">
                {row.paths.map((s) => (
                  <li key={s.path.id}>
                    <span>
                      <b>{s.path.title || t('learners.untitled')}</b>
                      <small>
                        {s.done
                          ? t('learners.fiche.pathDone', {
                              count: s.path.modules.length,
                              date: formatDate(s.doneAt),
                            })
                          : t('learners.fiche.pathAt', {
                              n: s.current!.index + 1,
                              total: s.path.modules.length,
                              title: s.current!.title,
                            })}
                      </small>
                    </span>
                    <ProgressBar value={s.pct} />
                    <LearnerBadge status={s.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          {quizMods.length > 0 && (
            <section>
              <h3>{t('learners.fiche.quiz')}</h3>
              <ul className="l13-quiz">
                {quizMods.map(({ s, m, x }) => {
                  const tries = (detail?.attempts ?? []).filter((a) => a.demoId === m.demoId);
                  const left = x?.max != null ? Math.max(0, x.max - x.used) : null;
                  return (
                    <li key={s.path.id + m.demoId}>
                      <span>
                        {s.path.title} · {m.title}
                        {NNBSP}:{' '}
                        {!x || x.used === 0 ? (
                          <b>
                            {t('learners.fiche.quizNotTried', {
                              count: left ?? 0,
                              context: left === null ? 'unlimited' : undefined,
                            })}
                          </b>
                        ) : (
                          <b>
                            {t('learners.fiche.quizBest', {
                              score: `${x.best ?? 0}${NNBSP}%`,
                              count: x.used,
                              max: x.max ?? '∞',
                            })}
                          </b>
                        )}
                      </span>
                      {tries.length > 0 && (
                        <details>
                          <summary>{t('learners.fiche.attempts', { count: tries.length })}</summary>
                          <ol>
                            {tries.map((a) => (
                              <li key={a.at}>
                                {t('learners.fiche.attempt', {
                                  score: `${a.score}${NNBSP}%`,
                                  correct: a.correct,
                                  total: a.total,
                                  date: formatDateTime(a.at),
                                })}{' '}
                                {a.passed ? t('learners.fiche.passed') : t('learners.fiche.failed')}
                              </li>
                            ))}
                          </ol>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          <section>
            <h3>{t('learners.fiche.activity')}</h3>
            {!detail ? (
              <p className="fd-muted">{t('common.loading')}</p>
            ) : (
              <ol className="l13-timeline">
                {timeline.map((e, i) => {
                  const Icon = e.icon && EVENT_ICONS[e.icon];
                  return (
                    <li key={i} className={e.icon && `l13-ev l13-ev--${e.icon}`}>
                      {Icon && <Icon aria-hidden="true" />}
                      {e.text}
                      <small>{formatDateTime(e.at)}</small>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
          <p className="fd-help">{t('learners.fiche.privacy')}</p>
        </div>
        <footer>
          <Button
            variant="primary"
            size="sm"
            icon={<BellRing />}
            onClick={onRemind}
            disabled={!canRemind(l, now)}
          >
            {t('learners.actions.remind')}
          </Button>
          <Button
            size="sm"
            icon={<RefreshCw />}
            onClick={onGrant}
            disabled={
              !l.modules.some((m) => m.hasQuiz && m.status !== 'not_started' && m.status !== 'validated')
            }
          >
            {t('learners.actions.grant')}
          </Button>
          <Button size="sm" icon={<Download />} onClick={onExport}>
            {t('learners.fiche.exportOne')}
          </Button>
          {canErase && (
            <Button
              size="sm"
              variant="ghost"
              className="btn-danger-ghost push"
              icon={<Trash2 />}
              onClick={onErase}
            >
              {t('learners.fiche.erase')}
            </Button>
          )}
        </footer>
        {!canRemind(l, now) && l.email && (
          <p className="fd-help l13-foot-hint">
            {t('learners.fiche.remindedRecently', { date: formatDateTime(l.lastReminder) })}
          </p>
        )}
      </aside>
    </div>,
    document.body,
  );
}

/** L38-3 : groupe de l'apprenant (lien personnalisé), enregistré en quittant le champ ou avec Entrée. */
function GroupField({
  learner,
  groups,
  onChanged,
}: {
  learner: RawLearner;
  groups: string[];
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(learner.group ?? '');
  const [saved, setSaved] = useState(false);
  useEffect(() => setValue(learner.group ?? ''), [learner.group]);
  const save = async () => {
    const v = value.trim().replace(/\s+/g, ' ').slice(0, COHORT_MAX);
    if (v === (learner.group ?? '')) return;
    const { error } = await setShareLinkCohort(learner.linkId!, v);
    if (!error) {
      setSaved(true);
      await onChanged();
    }
  };
  return (
    <label className="fd-field l13-structure">
      <span className="fd-label">{t('learners.filters.group')}</span>
      <input
        className="fd-input fd-input--sm"
        list="l13-groups"
        maxLength={COHORT_MAX}
        value={value}
        placeholder={t('learners.groupPlaceholder')}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void save();
          }
        }}
      />
      <datalist id="l13-groups">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <span className="fd-help" role="status">
        {saved ? t('learners.groupSaved') : ''}
      </span>
    </label>
  );
}
