import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import { consoleItem, consoleUpdateItem } from './api';
import { formatRecordDate, formatRecordDateTime } from '../../lib/format';
import { useToast } from '../../components/Toast';
import { ARTICLES } from '../../help/articles';
import {
  GITHUB_RE,
  PRIORITIES,
  STATUSES,
  WriteButton,
  articleTitle,
  rpcError,
  ticketNumber,
  useConsoleRole,
  type Item,
  type ItemStatus,
  type Priority,
} from './shared';
import { Status, Select } from '@flowdsiml/ui';
import { ChoiceList } from '../../components/ChoiceList';

interface ItemDetail extends Item {
  announcedAt: string | null;
  feedbackList: Array<{ id: string; article: string; workspace: string; at: string; text: string | null }>;
  history: Array<{ status: ItemStatus; at: string; actor: string }>;
}

export function ItemDrawer({
  id,
  onClose,
  onChanged,
  onMove,
  onAnnounce,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
  onMove: (it: Item, s: ItemStatus) => void;
  onAnnounce: (it: Item) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const admin = useConsoleRole() === 'admin';
  const [d, setD] = useState<ItemDetail | null>(null);
  const [saved, setSaved] = useState(true);
  const [ghErr, setGhErr] = useState(false);
  const timer = useRef<number>(undefined);
  const load = useCallback(() => {
    void consoleItem({ p_id: id }).then(({ data }) => {
      const r = data as unknown as
        | (Item & {
            feedback: ItemDetail['feedbackList'];
            announcedAt: string | null;
            history: ItemDetail['history'];
          })
        | null;
      if (r) setD({ ...r, feedback: r.feedback.length, feedbackList: r.feedback });
    });
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  // Enregistrement automatique (600 ms après la dernière frappe)
  const patch = (p: Partial<Item>) => {
    if (!d || !admin) return;
    setD({ ...d, ...p });
    if ('githubUrl' in p) {
      const bad = !!p.githubUrl && !GITHUB_RE.test(p.githubUrl);
      setGhErr(bad);
      if (bad) return;
    }
    setSaved(false);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      const { error } = await consoleUpdateItem({ p_id: id, p_patch: p as never });
      if (error) return toast(rpcError(t, error.message));
      setSaved(true);
      onChanged();
    }, 600);
  };
  if (!d) return null;
  const n = ticketNumber(d.githubUrl);
  return (
    <div
      className="modal-backdrop console-drawer-back"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside className="modal console-drawer" role="dialog" aria-modal="true" aria-labelledby="dr-t">
        <div className="modal-head">
          <Status size="sm">{t(`console.status.${d.status}`)}</Status>
          <h2 id="dr-t">{t('console.bl.item')}</h2>
          <span className="fd-muted" role="status">
            {saved ? t('console.bl.saved') : t('console.bl.saving')}
          </span>
          <button
            type="button"
            className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body fd-stack fd-stack--group">
          <div className="field">
            <label htmlFor="it-title">{t('console.bl.title')}</label>
            <input
              id="it-title"
              className="input"
              maxLength={120}
              readOnly={!admin}
              value={d.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </div>
          <fieldset className="field">
            <legend>{t('console.bl.status')}</legend>
            <ChoiceList
              label={t('console.bl.status')}
              value={d.status}
              disabled={!admin}
              onChange={(s) => d.status !== s && onMove(d, s)}
              options={STATUSES.map((x) => ({ value: x, label: t(`console.status.${x}`) }))}
            >
              <div className="fd-segmented console-status-group">
                {STATUSES.map((s) => (
                  <WriteButton
                    key={s}
                    className=""
                    pressed={d.status === s}
                    onClick={() => d.status !== s && onMove(d, s)}
                  >
                    {t(`console.status.${s}`)}
                  </WriteButton>
                ))}
              </div>
            </ChoiceList>
            {d.status === 'rejected' && d.rejectReason && (
              <p className="help">{t('console.bl.reason', { reason: d.rejectReason })}</p>
            )}
          </fieldset>
          <div className="field">
            <label htmlFor="it-prio">{t('console.bl.priority')}</label>
            <Select
              id="it-prio"
              disabled={!admin}
              value={d.priority}
              onChange={(e) => patch({ priority: e.target.value as Priority })}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t(`console.priority.${p}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className="field">
            <label htmlFor="it-art">{t('console.bl.article')}</label>
            <Select
              id="it-art"
              disabled={!admin}
              value={d.article ?? ''}
              onChange={(e) => patch({ article: e.target.value || null })}
            >
              <option value="">{t('console.bl.noArticle')}</option>
              {ARTICLES.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.title}
                </option>
              ))}
            </Select>
          </div>
          <div className="field">
            <label htmlFor="it-gh">
              {t('console.bl.ticket')} <span className="opt">{t('plans.optional')}</span>
            </label>
            <input
              id="it-gh"
              className="input"
              type="url"
              inputMode="url"
              readOnly={!admin}
              value={d.githubUrl ?? ''}
              aria-invalid={ghErr || undefined}
              aria-describedby="it-gh-h"
              onChange={(e) => patch({ githubUrl: e.target.value.trim() || null })}
            />
            <span className="help" id="it-gh-h">
              {ghErr ? t('console.bl.ticketInvalid') : t('console.bl.ticketHelp')}
            </span>
            {n && !ghErr && (
              <a className="link-button" href={d.githubUrl!} target="_blank" rel="noopener noreferrer">
                {t('console.bl.openTicket', { n })}
                <ExternalLink aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="field">
            <label htmlFor="it-note">{t('console.bl.note')}</label>
            <textarea
              id="it-note"
              className="input"
              rows={3}
              maxLength={2000}
              readOnly={!admin}
              value={d.note}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </div>
          {d.status === 'done' && !d.announced && (
            <WriteButton className="fd-btn" onClick={() => onAnnounce(d)}>
              <Megaphone aria-hidden="true" />
              {t('console.bl.announce')}
            </WriteButton>
          )}
          <section aria-labelledby="it-fb">
            <h3 id="it-fb" className="console-h3">
              {t('console.bl.grouped', { count: d.feedbackList.length })}
            </h3>
            <ul className="console-mini">
              {d.feedbackList.map((f) => (
                <li key={f.id}>
                  <span className="fd-muted">
                    {articleTitle(f.article)} · {f.workspace || t('console.fb.deletedSpace')} ·{' '}
                    {formatRecordDate(f.at)}
                  </span>
                  <p>{f.text ?? t('console.bl.commentDeleted')}</p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="it-hist">
            <h3 id="it-hist" className="console-h3">
              {t('console.bl.history')}
            </h3>
            <ul className="console-mini">
              {d.history.map((h, i) => (
                <li key={i}>
                  {t(`console.status.${h.status}`)} · {h.actor} · {formatRecordDateTime(h.at)}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </aside>
    </div>
  );
}
