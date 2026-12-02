import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../components/Toast';
import { ARTICLES } from '../../help/articles';
import { GITHUB_RE, PRIORITIES, rpcError, type Comment, type Priority } from './shared';
import { Select } from '@flowdsiml/ui';

/** « Créer un élément » (depuis un commentaire) et « Nouvel élément ». */
export function ItemDialog({
  comments,
  onClose,
  onCreated,
}: {
  comments: Comment[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const first = comments[0];
  const [title, setTitle] = useState(first ? first.text.slice(0, 120) : '');
  const [priority, setPriority] = useState<Priority>('medium');
  const [article, setArticle] = useState(first?.article ?? '');
  const [gh, setGh] = useState('');
  const [busy, setBusy] = useState(false);
  const ghBad = !!gh.trim() && !GITHUB_RE.test(gh.trim());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || ghBad) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('console_create_item', {
      p_title: title.trim(),
      p_priority: priority,
      p_article: article || null,
      p_github_url: gh.trim() || null,
      p_comments: comments.map((c) => c.id),
    });
    setBusy(false);
    if (error) return toast(rpcError(t, error.message));
    toast(comments.length ? t('console.bl.createdLinked') : t('console.bl.created'));
    onCreated(data as string);
  }
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="ni-t" onSubmit={submit}>
        <div className="modal-head">
          <h2 id="ni-t">{comments.length ? t('console.fb.createItem') : t('console.bl.new')}</h2>
        </div>
        <div className="modal-body fd-stack">
          <div className="field">
            <label htmlFor="ni-title">{t('console.bl.title')}</label>
            <input
              id="ni-title"
              className="input"
              required
              maxLength={120}
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="ni-prio">{t('console.bl.priority')}</label>
            <Select id="ni-prio" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t(`console.priority.${p}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className="field">
            <label htmlFor="ni-art">{t('console.bl.article')}</label>
            <Select id="ni-art" value={article} onChange={(e) => setArticle(e.target.value)}>
              <option value="">{t('console.bl.noArticle')}</option>
              {ARTICLES.map((a) => (
                <option key={a.slug} value={a.slug}>
                  {a.title}
                </option>
              ))}
            </Select>
          </div>
          <div className="field">
            <label htmlFor="ni-gh">
              {t('console.bl.ticket')} <span className="opt">{t('plans.optional')}</span>
            </label>
            <input
              id="ni-gh"
              className="input"
              type="url"
              value={gh}
              aria-invalid={ghBad || undefined}
              aria-describedby="ni-gh-h"
              onChange={(e) => setGh(e.target.value)}
            />
            <span className="help" id="ni-gh-h">
              {ghBad ? t('console.bl.ticketInvalid') : t('console.bl.ticketHelp')}
            </span>
          </div>
          {first && (
            <blockquote className="console-quote">
              <span className="fd-muted">{t('console.bl.attached')}</span>
              {first.text}
            </blockquote>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="fd-btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="fd-btn fd-btn--primary" disabled={busy || !title.trim() || ghBad}>
            {t('console.bl.create')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function RejectDialog({
  onClose,
  onConfirm,
}: {
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rj-t"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) onConfirm(reason.trim());
        }}
      >
        <div className="modal-head">
          <h2 id="rj-t">{t('console.bl.rejectTitle')}</h2>
        </div>
        <div className="modal-body">
          <div className="field">
            <label htmlFor="rj-r">{t('console.bl.rejectReason')}</label>
            <textarea
              id="rj-r"
              className="input"
              rows={3}
              required
              maxLength={280}
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="fd-btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="fd-btn fd-btn--danger" disabled={!reason.trim()}>
            {t('console.bl.reject')}
          </button>
        </div>
      </form>
    </div>
  );
}
