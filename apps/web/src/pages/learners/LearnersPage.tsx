import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BellRing,
  Download,
  Eye,
  GraduationCap,
  Link2Off,
  Mail,
  Plus,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import type { Json } from '@flowdsiml/supabase-types';
import { Alert, Button, EmptyState } from '@flowdsiml/ui';
import { LoadError } from '../../components/Skeleton';
import {
  deactivateShareLink,
  grantQuizAttempt,
  learnerShareLink,
  learnersProgress,
  recordReminders,
  saveWorkspaceSettings,
} from './api';
import { check, useAction } from '../../lib/useAction';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { useToast } from '../../components/Toast';
import { Menu, type MenuItem } from '../../components/Menu';
import { PathsDialog } from './PathsDialog';
import { ReminderDialog, type Reminder } from './ReminderDialog';
import {
  applyFilters,
  buildRows,
  canRemind,
  REMINDER_HOURS,
  learnerCounts,
  type Filters,
  type LearnerRow,
  type LearnerStatus,
  type ProgressData,
  type SortKey,
} from './progress';
import './learners.css';
import { AppPageHeader } from '../../components/AppPage';
import { ExportDialog } from './LearnersExportDialog';
import { EraseDialog } from './EraseDialog';
import { LearnerDrawer } from './LearnerDrawer';
import { FormationView } from './FormationView';
import { StructuresView } from './StructuresView';
import { ListView } from './ListView';
import { useScrollFade } from '../../components/useScrollFade';

type Overlay =
  | { kind: 'fiche'; id: string }
  | { kind: 'export'; preset?: { path?: string; learner?: string } }
  | { kind: 'erase'; id: string }
  | { kind: 'paths'; create?: boolean }
  | null;

/** L13 : suivi des apprenants (liste, fiche, vue par formation, export CSV, suppression RGPD). */
export function LearnersPage() {
  const { t } = useTranslation();
  // r109 A4 : fondu aux bords et onglet actif ramené dans la vue
  const tabRow = useScrollFade<HTMLDivElement>();
  const { current, can, reload: refresh } = useWorkspace();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<ProgressData | null>(null);
  // ERR-01 n° 5 : lecture en échec, LoadError à la place des onglets et du contenu
  const [loadError, setLoadError] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { error, run } = useAction();
  const now = useMemo(() => Date.now(), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const allowed = can('leads.view');

  const load = useCallback(async () => {
    if (!current) return;
    const { data: d, error: e } = await learnersProgress(current.id);
    if (e) return setLoadError(true);
    setLoadError(false);
    setData(d as unknown as ProgressData);
  }, [current]);
  useEffect(() => {
    if (allowed) void load();
  }, [allowed, load]);

  const TABS = ['liste', 'formation', 'structures'] as const;
  const tab = TABS.find((x) => x !== 'liste' && x === params.get('tab')) ?? 'liste';
  // Recette UX 872a8fef (P3) : à 390 px, la barre défile jusqu'à l'onglet actif
  useEffect(() => {
    document.getElementById(`l13-tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab]);
  const filters: Filters = {
    path: params.get('formation') ?? '',
    status: (['done', 'active', 'stale', 'quiz'].includes(params.get('statut') ?? '')
      ? params.get('statut')
      : '') as LearnerStatus | '',
    structure: params.get('structure') ?? '',
    group: params.get('groupe') ?? '',
    q: params.get('q') ?? '',
    module: params.get('module') ?? '',
  };
  const setParam = (patch: Record<string, string | null>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        n.delete('page');
        return n;
      },
      { replace: true },
    );

  const rows = useMemo(() => (data ? buildRows(data, now) : []), [data, now]);
  const filtered = useMemo(() => applyFilters(rows, filters), [rows, JSON.stringify(filters)]); // eslint-disable-line react-hooks/exhaustive-deps

  // L46-bis : « Préparer la relance » avant la messagerie (variables communes à tous)
  const [reminding, setReminding] = useState<string[] | null>(null);
  function remind(ids: string[]) {
    const list = rows.filter((r) => ids.includes(r.raw.id) && canRemind(r.raw, now));
    if (!list.length) return toast(t('learners.remind.none'));
    setReminding(ids);
  }
  async function sendReminder(ids: string[], text: Reminder, keep: Reminder | null) {
    const list = rows.filter((r) => ids.includes(r.raw.id) && canRemind(r.raw, now));
    await run(async () => {
      if (keep) {
        const settings = {
          ...((current!.settings as Record<string, unknown> | null) ?? {}),
          reminder: { subject: keep.subject, body: keep.body },
        } as NonNullable<Json>;
        check(await saveWorkspaceSettings(current!.id, settings));
        await refresh();
      }
      const kept = check(await recordReminders(list.map((r) => r.raw.id))) ?? [];
      const emails = list.filter((r) => kept.includes(r.raw.id)).map((r) => r.raw.email!);
      if (emails.length) {
        const subject = encodeURIComponent(text.subject);
        const body = encodeURIComponent(text.body);
        window.location.href = `mailto:?bcc=${emails.map(encodeURIComponent).join(',')}&subject=${subject}&body=${body}`;
      }
      const skipped = ids.length - emails.length;
      toast(
        // Deux nombres, donc deux phrases : chacune a son singulier et son pluriel
        [
          t('learners.remind.done', { count: emails.length }),
          ...(skipped > 0 ? [t('learners.remind.skipped', { count: skipped })] : []),
        ].join(' '),
      );
      await load();
    });
  }

  async function grant(r: LearnerRow) {
    const m =
      r.raw.modules.find((x) => x.hasQuiz && x.status === 'failed') ??
      r.raw.modules.find((x) => x.hasQuiz && x.status !== 'not_started' && x.status !== 'validated');
    if (!m) return toast(t('learners.grant.none'));
    await run(async () => {
      check(await grantQuizAttempt(r.raw.id, m.demoId));
      toast(t('learners.grant.done', { name: r.label }));
      await load();
    });
  }

  async function revoke(r: LearnerRow) {
    if (!r.raw.id) return;
    await run(async () => {
      const { data: l } = await learnerShareLink(r.raw.id);
      if (!l?.share_link_id) return;
      check(await deactivateShareLink(l.share_link_id));
      toast(t('learners.revoke.done', { name: r.label }));
    });
  }

  const actionItems = (r: LearnerRow): MenuItem[] => [
    {
      label: t('learners.actions.view'),
      icon: <Eye />,
      onSelect: () => setOverlay({ kind: 'fiche', id: r.raw.id }),
    },
    {
      label: t('learners.actions.remind'),
      icon: <BellRing />,
      disabled: !canRemind(r.raw, now),
      hint: canRemind(r.raw, now)
        ? undefined
        : r.raw.email
          ? t('menuWhy.reminded', { hours: REMINDER_HOURS })
          : t('menuWhy.noEmail'),
      onSelect: () => remind([r.raw.id]),
    },
    {
      label: t('learners.actions.grant'),
      icon: <RefreshCw />,
      disabled: !r.raw.modules.some(
        (m) => m.hasQuiz && m.status !== 'not_started' && m.status !== 'validated',
      ),
      hint: r.raw.modules.some((m) => m.hasQuiz && m.status !== 'not_started' && m.status !== 'validated')
        ? undefined
        : t('menuWhy.noQuiz'),
      onSelect: () => void grant(r),
    },
    {
      label: t('learners.actions.revoke'),
      icon: <Link2Off />,
      disabled: r.raw.source !== 'link',
      hint: r.raw.source !== 'link' ? t('menuWhy.notLink') : undefined,
      onSelect: () => void revoke(r),
    },
  ];

  if (!allowed)
    return (
      <div className="pg">
        <Head data={null} />
        <div className="pg-body mk l13" id="main-learners">
          <Alert kind="warning">{t('learners.forbidden')}</Alert>
        </div>
      </div>
    );

  const fiche =
    overlay?.kind === 'fiche' || overlay?.kind === 'erase' ? rows.find((r) => r.raw.id === overlay.id) : null;

  return (
    <div className="pg">
      <Head
        data={data}
        onExport={() => setOverlay({ kind: 'export' })}
        onPaths={() => setOverlay({ kind: 'paths' })}
      />
      <div className="pg-body mk l13">
        {reminding && current && (
          <ReminderDialog
            ws={current}
            count={reminding.length}
            canSave={can('workspace.settings')}
            onClose={() => setReminding(null)}
            onSend={(text, keep) => {
              const ids = reminding;
              setReminding(null);
              void sendReminder(ids, text, keep);
            }}
          />
        )}
        {error && !loadError && <Alert kind="error">{error}</Alert>}
        {loadError ? (
          // LoadError reste affiché jusqu'à la réponse : le contenu le remplace à son arrivée (focus, ERR-01)
          <LoadError
            title={t('learners.loadError')}
            body={t('loading.errorBody')}
            onRetry={() => void load()}
          />
        ) : (
          <>
            <div
              className="tabs l13-tabs fd-scroll-x"
              data-scroll-x
              ref={tabRow}
              role="tablist"
              aria-label={t('learners.tabs.label')}
            >
              {TABS.map((id, i) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  id={`l13-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={data && tab === id ? `l13-panel-${id}` : undefined}
                  tabIndex={tab === id ? 0 : -1}
                  onClick={() => setParam({ tab: id === 'liste' ? null : id })}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                      const n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]!;
                      setParam({ tab: n === 'liste' ? null : n });
                      document.getElementById(`l13-tab-${n}`)?.focus();
                    }
                  }}
                >
                  {t(`learners.tabs.${id}`)}
                </button>
              ))}
            </div>

            {!data ? (
              <p className="fd-muted">{t('common.loading')}</p>
            ) : data.paths.length === 0 ? (
              // r109 A1 : « Créer une formation » ouvre la fenêtre des formations sur le champ de la nouvelle
              <section id={`l13-panel-${tab}`} role="tabpanel" aria-labelledby={`l13-tab-${tab}`}>
                <EmptyState
                  illustration={3}
                  title={t('learners.empty.noPath')}
                  body={can('members.manage') ? t('learners.empty.noPathHint') : t('learners.empty.askAdmin')}
                  action={
                    can('members.manage') && (
                      <Button
                        variant="primary"
                        icon={<Plus />}
                        onClick={() => setOverlay({ kind: 'paths', create: true })}
                      >
                        {t('learners.paths.create')}
                      </Button>
                    )
                  }
                />
              </section>
            ) : tab === 'liste' ? (
              <ListView
                data={data}
                rows={rows}
                filtered={filtered}
                filters={filters}
                setParam={setParam}
                page={Number(params.get('page') ?? '1') || 1}
                setPage={(p) => setParams((x) => (x.set('page', String(p)), x), { replace: true })}
                sort={(params.get('tri') as SortKey) || 'last'}
                asc={params.get('ordre') !== 'desc'}
                setSort={(k, asc) => setParam({ tri: k === 'last' ? null : k, ordre: asc ? null : 'desc' })}
                selected={selected}
                setSelected={setSelected}
                onOpen={(id) => setOverlay({ kind: 'fiche', id })}
                onRemind={(ids) => remind(ids)}
                onExport={() => setOverlay({ kind: 'export' })}
                actions={actionItems}
              />
            ) : tab === 'structures' ? (
              <StructuresView
                data={data}
                selectedPath={filters.path || data.paths[0]!.id}
                onList={(patch) => setParam({ tab: null, ...patch })}
              />
            ) : (
              <FormationView
                data={data}
                rows={rows}
                selectedPath={filters.path || data.paths[0]!.id}
                filters={filters}
                setParam={setParam}
                onPick={(id) => setParam({ formation: id })}
                onList={(patch) => setParam({ tab: null, ...patch })}
                onExport={(path) => setOverlay({ kind: 'export', preset: { path } })}
              />
            )}
          </>
        )}

        {fiche && (
          <LearnerDrawer
            row={fiche}
            data={data!}
            now={now}
            canErase={can('members.manage')}
            inert={overlay?.kind === 'erase'}
            onClose={() => setOverlay(null)}
            onRemind={() => remind([fiche.raw.id])}
            onGrant={() => void grant(fiche)}
            onExport={() => setOverlay({ kind: 'export', preset: { learner: fiche.raw.id } })}
            onErase={() => setOverlay({ kind: 'erase', id: fiche.raw.id })}
            onChanged={load}
          />
        )}
        {overlay?.kind === 'erase' && fiche && (
          <EraseDialog
            row={fiche}
            onCancel={() => setOverlay({ kind: 'fiche', id: fiche.raw.id })}
            onErased={async () => {
              setOverlay(null);
              toast(t('learners.erase.done'));
              setSelected(new Set());
              await load();
            }}
          />
        )}
        {overlay?.kind === 'export' && data && current && (
          <ExportDialog
            data={data}
            wsId={current.id}
            rows={rows}
            filtered={filtered}
            filterLabel={filterSummary(t, data, filters)}
            selected={rows.filter((r) => selected.has(r.raw.id))}
            preset={overlay.preset}
            onClose={() => setOverlay(null)}
            onDone={(n) => {
              setOverlay(null);
              toast(t('learners.export.done', { count: n }));
            }}
          />
        )}
        {overlay?.kind === 'paths' && current && (
          <PathsDialog
            wsId={current.id}
            create={overlay.create}
            counts={learnerCounts(rows)}
            onClose={() => {
              setOverlay(null);
              void load();
            }}
          />
        )}
      </div>
    </div>
  );

  function Head({
    data: d,
    onExport,
    onPaths,
  }: {
    data: ProgressData | null;
    onExport?: () => void;
    onPaths?: () => void;
  }) {
    const nav = useNavigate();
    const firstModules = (d?.paths ?? []).filter((p) => p.modules.length);
    return (
      // PAGE-01 : barre « Apprenants », le compte à côté du titre, les actions à droite
      <AppPageHeader
        title={t('learners.title')}
        after={
          d && (
            <>
              <span>
                {t('learners.sub', {
                  learners: t('learners.count', { count: d.learners.length }),
                  paths: t('learners.pathCount', { count: d.paths.length }),
                })}
              </span>
              {filters.group && (
                <span className="l13-scope">
                  {t('learners.groupScope', {
                    group: filters.group === 'none' ? t('learners.noGroup') : filters.group,
                  })}
                </span>
              )}
            </>
          )
        }
        actions={
          d && (
            <>
              {can('members.manage') && (
                <Button icon={<Settings2 />} onClick={onPaths}>
                  {t('learners.paths.manage')}
                </Button>
              )}
              {/* r109 C3 : grisé sans apprenant, mais atteignable : sa raison est en info-bulle */}
              <Button
                icon={<Download />}
                onClick={() => d.learners.length > 0 && onExport?.()}
                aria-disabled={!d.learners.length || undefined}
                data-tip={d.learners.length ? undefined : t('learners.exportNone')}
                aria-description={d.learners.length ? undefined : t('learners.exportNone')}
              >
                {t('learners.exportCsv')}
              </Button>
              {firstModules.length > 0 && (
                <Menu
                  label={t('learners.invite')}
                  custom={{
                    className: 'fd-btn fd-btn--primary',
                    content: (
                      <>
                        <span className="fd-btn__icon" aria-hidden="true">
                          <Mail />
                        </span>
                        {t('learners.invite')}
                      </>
                    ),
                  }}
                  items={firstModules.map((p) => ({
                    label: p.title || t('learners.untitled'),
                    icon: <GraduationCap />,
                    onSelect: () => nav(`/demos/${p.modules[0]!.demoId}/edit?share=perso`),
                  }))}
                />
              )}
            </>
          )
        }
      />
    );
  }
}

type TFn = ReturnType<typeof useTranslation>['t'];

function filterSummary(t: TFn, d: ProgressData, f: Filters): string {
  const parts: string[] = [];
  if (f.path) parts.push(d.paths.find((p) => p.id === f.path)?.title ?? '');
  if (f.status) parts.push(t(`learners.status.${f.status}`));
  if (f.structure)
    parts.push(
      f.structure === 'none'
        ? t('learners.noStructure')
        : (d.structures.find((s) => s.id === f.structure)?.name ?? ''),
    );
  if (f.group) parts.push(f.group === 'none' ? t('learners.noGroup') : f.group);
  if (f.module) parts.push(d.paths.flatMap((p) => p.modules).find((m) => m.demoId === f.module)?.title ?? '');
  if (f.q.trim()) parts.push(`«\u202f${f.q.trim()}\u202f»`);
  return parts.filter(Boolean).join(', ');
}
