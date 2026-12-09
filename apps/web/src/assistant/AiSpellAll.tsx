import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles, X } from 'lucide-react';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import { useToast } from '../components/Toast';
import { AiRequestError, aiBlock, callAi, lostVariables, useAiStatus } from '../lib/ai';
import { markAiApplied, useBlockText } from './AiWrite';
import { usePhaseFocus } from './usePhaseFocus';
import './ai.css';

type Row = { id: string; n: number; before: string; after: string; done?: boolean };

/** L30-02 « Pour toutes les étapes » : corriger l'orthographe de toutes les bulles, aperçu par ligne. */
export function AiSpellAll({
  editor,
  ws,
  lang,
  onClose,
  onQuota,
}: {
  editor: DemoEditor;
  ws: string;
  lang: string;
  onClose: () => void;
  /** Quota du mois épuisé (refus du serveur) : l'appelant ouvre « Limite atteinte ». */
  onQuota?: (renewsOn: string | null) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const blockText = useBlockText();
  const { status, ready } = useAiStatus(ws);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [state, setState] = useState<'busy' | 'ready' | 'error' | 'blocked'>('busy');
  const [message, setMessage] = useState('');
  const ctrl = useRef<AbortController | null>(null);
  // L30 §0 7 bis : Arrêter dès l'ouverture, puis le 1er « Appliquer », ou Réessayer / Fermer
  const box = useRef<HTMLDivElement>(null);
  usePhaseFocus(state, box, { busy: 'stop', ready: 'result', error: 'main', blocked: 'main' }, true);

  const sources = editor.steps.flatMap((st, i) =>
    editor.hotspots
      .filter((h) => h.step_id === st.id && h.body.trim())
      .sort((a, b) => a.position - b.position)
      .map((h) => ({ id: h.id, n: i + 1, text: h.body })),
  );

  const run = async () => {
    // L30 §0 7 bis : déjà « en cours » à l'ouverture, puis attente du statut (null : erreur, le serveur décide)
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState('busy');
    const s = await ready();
    if (c.signal.aborted) return;
    const b = s && aiBlock(s, 'write');
    if (b) {
      setMessage(blockText(b, s));
      return setState('blocked');
    }
    try {
      const r = await callAi<{ items: Array<{ id: string; text: string }> }>(
        ws,
        'write_all',
        lang,
        { items: sources.slice(0, 100).map((s) => ({ id: s.id, text: s.text })) },
        c.signal,
      );
      const byId = new Map(r.items.map((i) => [i.id, i.text]));
      setRows(
        sources
          .filter((s) => byId.has(s.id) && byId.get(s.id) !== s.text)
          .map((s) => ({ id: s.id, n: s.n, before: s.text, after: byId.get(s.id)! })),
      );
      setState('ready');
    } catch (e) {
      if (e instanceof AiRequestError && e.code === 'ABORTED') return onClose();
      // 7 ter : statut inconnu au départ, le refus du serveur décide du message
      if (e instanceof AiRequestError && e.code === 'AI_DISABLED') {
        setMessage(blockText('disabled', s));
        return setState('blocked');
      }
      // L48-B §5 : quota du mois épuisé, « Limite atteinte » ouverte par l'Assistant
      if (e instanceof AiRequestError && e.code === 'AI_QUOTA_WORKSPACE' && onQuota) {
        onQuota(e.renewsOn);
        return onClose();
      }
      if (e instanceof AiRequestError && (e.code === 'AI_QUOTA_WORKSPACE' || e.code === 'AI_QUOTA_USER')) {
        setMessage(blockText(e.code === 'AI_QUOTA_USER' ? 'userQuota' : 'quota', s ?? status));
        return setState('blocked');
      }
      setState('error');
    }
  };

  // Lancée à l'ouverture : run() attend le statut, et part aussi s'il est en erreur (7 ter). Le nettoyage
  // ci-dessous annule une demande en double (montage répété en développement) avant qu'elle ne parte.
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const applyRows = (list: Row[]) => {
    if (!list.length) return;
    editor.batch(() => {
      for (const r of list) {
        markAiApplied(`hs:${r.id}:body`, r.after);
        editor.updateHotspot(r.id, { body: r.after });
      }
    });
    setRows((rs) => rs?.map((r) => (list.some((l) => l.id === r.id) ? { ...r, done: true } : r)) ?? rs);
    toast(t('ai.applied'), {
      label: t('ai.undo'),
      durationMs: 8000,
      onClick: () => editor.batch(() => list.forEach((r) => editor.updateHotspot(r.id, { body: r.before }))),
    });
  };
  const pending = rows?.filter((r) => !r.done) ?? [];

  return createPortal(
    <div className="mk">
      <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={box} className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="ai-all-t">
          <div className="modal-head">
            <h2 id="ai-all-t">{t('ai.write.allTitle')}</h2>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label={t('common.close')}
              data-focus={state === 'error' ? undefined : 'main'}
              onClick={onClose}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="modal-body" aria-busy={state === 'busy'}>
            <span className="sr-only" role="status">
              {state === 'ready' ? t('ai.ready') : ''}
            </span>
            {state === 'busy' && (
              <div className="ai-preview">
                <p className="ai-after">{t('ai.busy')}</p>
                <div className="ai-progress" aria-hidden="true" />
                <div className="ai-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    data-focus="stop"
                    onClick={() => ctrl.current?.abort()}
                  >
                    {t('ai.stop')}
                  </button>
                </div>
              </div>
            )}
            {state === 'blocked' && (
              <p className="ai-after" role="alert">
                {message}
              </p>
            )}
            {state === 'error' && (
              <div className="ai-preview">
                <p className="ai-after" role="alert">
                  {aiBlock(status, 'write') === 'unavailable' ? t('ai.unavailable') : t('ai.error')}
                </p>
                <div className="ai-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    data-focus="main"
                    onClick={() => void run()}
                  >
                    {t('ai.retry')}
                  </button>
                </div>
              </div>
            )}
            {state === 'ready' && rows && rows.length === 0 && <p>{t('ai.write.none')}</p>}
            {state === 'ready' &&
              rows?.map((r) => (
                <div
                  key={r.id}
                  className="ai-preview"
                  role="group"
                  aria-label={t('ai.write.step', { n: r.n })}
                >
                  <h4>{t('ai.write.step', { n: r.n })}</h4>
                  <p className="ai-before">
                    <span className="sr-only">{t('ai.beforeSr')} </span>
                    {r.before}
                  </p>
                  <p className="ai-after">
                    <span className="sr-only">{t('ai.afterSr')} </span>
                    {r.after}
                  </p>
                  {lostVariables(r.before, r.after).map((v) => (
                    <p key={v} className="alert alert-warning" role="alert">
                      {t('ai.lostVar', { name: `{{${v}}}` })}
                    </p>
                  ))}
                  <div className="ai-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      data-focus="result"
                      disabled={r.done}
                      onClick={() => applyRows([r])}
                    >
                      {r.done ? t('ai.applied') : t('ai.apply')}
                    </button>
                  </div>
                </div>
              ))}
          </div>
          {state === 'ready' && rows && rows.length > 0 && (
            <div className="modal-foot">
              <p className="ai-mention">
                <Sparkles aria-hidden="true" />
                {t('ai.mention')}
              </p>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                {t('ai.ignore')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!pending.length}
                onClick={() => applyRows(pending)}
              >
                {t('ai.write.applyAll')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
