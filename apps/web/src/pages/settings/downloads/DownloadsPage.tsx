/**
 * L27 (c) : Paramètres › Espace › Téléchargements (spec docs/ux/specs/l27-journal-telechargements.md, commit UX
 * 47f2afbd ; §8 536056f0). Balisage et CSS de la maquette docs/ux/maquettes/refonte/l27-journal (D13).
 * Propriétaires et administrateurs seulement : la route renvoie les autres rôles vers Paramètres.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, Download, Search, SearchX } from 'lucide-react';
import { EmptyState } from '@flowdsiml/ui';
import { useAuth } from '../../../auth/AuthProvider';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { Menu, type MenuItem } from '../../../components/Menu';
import { LoadError, Sk } from '../../../components/Skeleton';
import { useToast } from '../../../components/Toast';
import { SettingsShell } from '../SettingsShell';
import {
  loadLogActors,
  loadLogPage,
  logCsvTicket,
  type LogActor,
  type LogFormat,
  type LogQuery,
  type LogResult,
  type LogRow,
  type Period,
} from './api';
import { logCsv, logCsvName } from './logFormat';
import { LogRowView } from './LogRowView';
import './downloads.css';
import { ChoiceList } from '../../../components/ChoiceList';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const PERIODS: Period[] = [7, 30, 90, 365];
const FORMATS: LogFormat[] = ['pdf', 'html', 'scorm', 'mp4', 'gif', 'csv', 'offline'];
const RESULTS: LogResult[] = ['ok', 'refused', 'failed'];
const PAGE = 50;

// ===== Filtres dans l'adresse (spec §3 : un lien copié rouvre la même vue) =====

function readQuery(sp: URLSearchParams): LogQuery {
  const days = Number(sp.get('periode'));
  const format = sp.get('format') as LogFormat | null;
  const result = sp.get('resultat') as LogResult | null;
  const actor = sp.get('membre');
  return {
    days: PERIODS.includes(days as Period) ? (days as Period) : 30,
    format: format && FORMATS.includes(format) ? format : null,
    result: result && RESULTS.includes(result) ? result : null,
    actor: actor && /^[uk]:[\w-]{1,64}$/.test(actor) ? actor : null,
    search: sp.get('recherche') ?? '',
  };
}

/** Déclencheur de filtre de la maquette (« Libellé : valeur », chevron), sans icône. */
function Filter({
  label,
  value,
  active,
  items,
  search,
}: {
  label: string;
  value: string;
  active: boolean;
  items: MenuItem[];
  search?: { label: string; empty: string; keep?: number };
}) {
  return (
    <Menu
      label={label}
      align="start"
      search={items.length > 9 ? search : undefined}
      custom={{
        className: `fd-btn fd-filter${active ? ' fd-filter--active' : ''}`,
        content: (
          <>
            <span className="fd-filter__label">
              {label}
              <span className="fd-filter__colon">{' '}: </span>
            </span>
            <span className="fd-filter__value">{value}</span>
            <ChevronDown className="fd-filter__chev" aria-hidden="true" />
          </>
        ),
      }}
      items={items}
    />
  );
}

export function DownloadsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { current, can } = useWorkspace();
  const toast = useToast();
  const ws = current?.id ?? null;
  const allowed = can('workspace.settings');
  const [sp, setSp] = useSearchParams();
  const q = readQuery(sp);
  const key = `${q.days}|${q.format}|${q.result}|${q.actor}|${q.search.trim()}`;

  const [rows, setRows] = useState<LogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [refused, setRefused] = useState(0);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  /** Journal vide sur 12 mois, sans filtre : état « premier usage » (null tant qu'on ne sait pas). */
  const [hasAny, setHasAny] = useState<boolean | null>(null);
  const [actors, setActors] = useState<LogActor[]>([]);
  const [typed, setTyped] = useState(q.search);
  const [busyCsv, setBusyCsv] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  /** Première ligne ajoutée par « Afficher 50 de plus » (le focus s'y place). */
  const [firstNew, setFirstNew] = useState<number | null>(null);
  const firstNewRef = useRef<HTMLTableRowElement>(null);

  const set = useCallback(
    (patch: Record<string, string | null>) =>
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === '') next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      ),
    [setSp],
  );

  // ----- Chargement -----
  const load = useCallback(async () => {
    if (!ws || !allowed) return;
    setPhase('loading');
    setFirstNew(null);
    try {
      const [page, any] = await Promise.all([
        loadLogPage(ws, q, 0, PAGE),
        hasAny === null
          ? loadLogPage(ws, { days: 365, format: null, result: null, actor: null, search: '' }, 0, 1)
          : null,
      ]);
      setRows(page.rows);
      setTotal(page.total);
      setRefused(page.refused);
      if (any) setHasAny(any.total > 0);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la requête est décrite par `key`
  }, [ws, allowed, key]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!ws || !allowed) return;
    loadLogActors(ws).then(setActors, () => setActors([]));
  }, [ws, allowed]);

  // Recherche : l'adresse suit la saisie après une courte pause
  useEffect(() => {
    if (typed === q.search) return;
    const id = window.setTimeout(() => set({ recherche: typed.trim() || null }), 250);
    return () => window.clearTimeout(id);
  }, [typed, q.search, set]);

  // §2 : ⌘K (ou Ctrl K) place le focus dans la recherche, comme Équipe
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (firstNew !== null) firstNewRef.current?.focus();
  }, [firstNew]);

  async function more() {
    if (!ws) return;
    try {
      const page = await loadLogPage(ws, q, rows.length, PAGE);
      setFirstNew(rows.length);
      setRows((r) => [...r, ...page.rows]);
      setTotal(page.total);
    } catch {
      setPhase('error');
    }
  }

  // ----- Export CSV (spec §2 : lignes filtrées ; l'export est lui-même tracé) -----
  async function exportCsv() {
    if (!ws || !current || !hasAny || busyCsv) return;
    setBusyCsv(true);
    try {
      const all = await loadLogPage(ws, q, 0, 5000);
      await logCsvTicket(ws);
      const blob = new Blob([logCsv(t, all.rows)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = logCsvName(current.name);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      void load();
    } catch {
      toast(t('downloads.csvError'));
    } finally {
      setBusyCsv(false);
    }
  }

  if (!allowed) return <Navigate to="/settings" replace />;

  const filtered = !!(q.format || q.result || q.actor || q.search.trim());
  const actorName = (id: string | null) => {
    const a = actors.find((x) => x.id === id);
    return a ? (a.key ? t('downloads.key', { name: a.name }) : a.name) : t('downloads.filter.all');
  };
  const pick = <V extends string>(values: V[], label: (v: V) => string, cur: V | null, param: string) => [
    {
      label: t('downloads.filter.all'),
      onSelect: () => set({ [param]: null }),
      end: cur === null ? <Check aria-hidden="true" /> : undefined,
    },
    ...values.map((v) => ({
      label: label(v),
      onSelect: () => set({ [param]: v }),
      end: cur === v ? <Check aria-hidden="true" /> : undefined,
    })),
  ];
  const clearAll = () => {
    setTyped('');
    set({ format: null, membre: null, resultat: null, recherche: null, periode: null });
  };
  const firstUse = hasAny === false;

  return (
    <SettingsShell
      legacy={false}
      search={
        <label className="stg-search">
          <span className="sr-only">{t('downloads.searchLabel')}</span>
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            placeholder={t('downloads.search')}
            aria-keyshortcuts="Control+K Meta+K"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <kbd aria-hidden="true">{IS_MAC ? '⌘ K' : 'Ctrl K'}</kbd>
        </label>
      }
      actions={
        <button
          type="button"
          className="fd-btn fd-btn--secondary jt-csv"
          aria-disabled={!hasAny || busyCsv || undefined}
          data-tip={!hasAny ? t('downloads.exportEmpty') : undefined}
          onClick={() => void exportCsv()}
        >
          <span className="fd-btn__icon" aria-hidden="true">
            <Download />
          </span>
          <span className="jt-csv__txt">{t('downloads.exportCsv')}</span>
        </button>
      }
    >
      <section className="stg-sec jt" aria-labelledby="jt-title">
        {firstUse ? (
          // EMPTY-01, sorte 1 : premier usage, avec aperçu ; ni filtres, ni bouton
          <EmptyState illustration={3} title={t('downloads.empty.title')} body={t('downloads.empty.body')} />
        ) : (
          <>
            <div className="jt-tools">
              <div className="jt-filters">
                <Filter
                  label={t('downloads.filter.format')}
                  value={q.format ? t(`downloads.fmt.${q.format}`) : t('downloads.filter.all')}
                  active={!!q.format}
                  items={pick(FORMATS, (f) => t(`downloads.fmt.${f}`), q.format, 'format')}
                />
                <Filter
                  label={t('downloads.filter.member')}
                  value={actorName(q.actor)}
                  active={!!q.actor}
                  items={pick(
                    actors.map((a) => a.id),
                    actorName,
                    q.actor,
                    'membre',
                  )}
                  search={{
                    label: t('downloads.filter.memberSearch'),
                    empty: t('downloads.filter.memberNone'),
                    keep: 1,
                  }}
                />
                <Filter
                  label={t('downloads.filter.result')}
                  value={q.result ? t(`downloads.result.${q.result}`) : t('downloads.filter.all')}
                  active={!!q.result}
                  items={pick(RESULTS, (r) => t(`downloads.result.${r}`), q.result, 'resultat')}
                />
              </div>
              <ChoiceList
                label={t('downloads.period.label')}
                value={q.days}
                onChange={(p) => set({ periode: p === 30 ? null : String(p) })}
                options={PERIODS.map((x) => ({ value: x, label: t(`downloads.period.${x}`) }))}
              >
                <div className="fd-segmented" role="radiogroup" aria-label={t('downloads.period.label')}>
                  {PERIODS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={q.days === p}
                      className={q.days === p ? 'is-active active' : undefined}
                      onClick={() => set({ periode: p === 30 ? null : String(p) })}
                    >
                      {t(`downloads.period.${p}`)}
                    </button>
                  ))}
                </div>
              </ChoiceList>
            </div>

            {phase === 'error' ? (
              <LoadError
                title={t('downloads.loadError')}
                body={t('loading.errorBody')}
                onRetry={() => void load()}
              />
            ) : phase === 'ready' && total === 0 ? (
              // EMPTY-01, sorte 2 : aucun résultat ; « Effacer les filtres » remet aussi la période à 30 j
              <EmptyState
                live
                icon={<SearchX />}
                title={t('downloads.none.title')}
                body={t('downloads.none.body')}
                action={
                  <button type="button" className="fd-btn fd-btn--secondary" onClick={clearAll}>
                    {t('downloads.none.clear')}
                  </button>
                }
              />
            ) : (
              <>
                <div className="stg-sec__head" aria-live="polite">
                  <div>
                    <h2 id="jt-title">{t(`downloads.periodTitle.${q.days}`)}</h2>
                    <p>
                      {phase !== 'ready' ? (
                        <Sk w={280} h={14} />
                      ) : filtered ? (
                        t('downloads.summaryFiltered', { count: total })
                      ) : (
                        <>
                          {t('downloads.summary', { count: total })}
                          {refused > 0 ? t('downloads.summaryRefused', { count: refused }) : ''}.{' '}
                          {t('downloads.retention')}
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <table className="stg-table jt-table">
                  <caption className="sr-only">{t('downloads.caption')}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="jt-c-date">
                        {t('downloads.col.date')}
                      </th>
                      <th scope="col" className="jt-c-who">
                        {t('downloads.col.member')}
                      </th>
                      <th scope="col" className="jt-c-demo">
                        {t('downloads.col.demo')}
                      </th>
                      <th className="jt-sub" aria-hidden="true" />
                      <th scope="col" className="jt-c-fmt">
                        {t('downloads.col.format')}
                      </th>
                      <th scope="col" className="jt-c-res">
                        {t('downloads.col.result')}
                      </th>
                    </tr>
                  </thead>
                  <tbody data-gap-exempt="">
                    {phase !== 'ready'
                      ? Array.from({ length: 5 }, (_, i) => (
                          <tr key={i} className="jt-skel" aria-hidden="true">
                            <td colSpan={6}>
                              <Sk h={16} />
                            </td>
                          </tr>
                        ))
                      : rows.map((r, i) => (
                          <LogRowView
                            key={r.id}
                            row={r}
                            me={user?.id ?? null}
                            rowRef={i === firstNew ? firstNewRef : undefined}
                          />
                        ))}
                  </tbody>
                </table>
                {phase === 'ready' && rows.length < total && (
                  <div className="jt-more">
                    <button type="button" className="fd-btn fd-btn--ghost" onClick={() => void more()}>
                      {t('downloads.more')}
                    </button>
                    <small>{t('downloads.count', { shown: rows.length, total })}</small>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>
    </SettingsShell>
  );
}
