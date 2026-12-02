/**
 * L41 §6 : Backlog en colonnes (À trier, Planifié, En cours, Fait ; Rejetés repliés), fiche d'un élément
 * en tiroir (enregistrement automatique), création d'un élément, et « Annoncer cette amélioration ? »
 * au passage à Fait. Ticket GitHub : lien seulement, aucun appel.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useToast } from '../../components/Toast';
import { Menu } from '../../components/Menu';
import { consoleChanged } from './ConsolePage';
import { NewsEditor } from './ConsoleNews';
import {
  STATUSES,
  WriteButton,
  articleTitle,
  exportCsv,
  rpcError,
  ticketNumber,
  useConsoleRole,
  type Item,
  type ItemStatus,
} from './shared';
import { Status } from '@flowdsiml/ui';
import { ItemDialog, RejectDialog } from './BacklogDialogs';
import { ItemDrawer } from './BacklogItemDrawer';

const COLUMNS: ItemStatus[] = ['triage', 'planned', 'in_progress', 'done'];

export function Backlog() {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const { itemId } = useParams();
  const [items, setItems] = useState<Item[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<Item | null>(null);
  const [writing, setWriting] = useState<Item | null>(null);
  const [rejecting, setRejecting] = useState<Item | null>(null);
  const load = useCallback(() => {
    void supabase.rpc('console_items').then(({ data }) => setItems((data as unknown as Item[]) ?? []));
  }, []);
  useEffect(load, [load]);

  const move = async (it: Item, status: ItemStatus, rejectReason?: string) => {
    if (status === 'rejected' && !rejectReason) return setRejecting(it);
    const { error } = await supabase.rpc('console_update_item', {
      p_id: it.id,
      p_patch: { status, ...(rejectReason ? { rejectReason } : {}) },
    });
    if (error) return toast(rpcError(t, error.message));
    load();
    consoleChanged();
    if (status === 'done' && !it.announced) setAnnounce({ ...it, status });
  };

  if (!items)
    return (
      <p className="sr-only" role="status">
        {t('console.loading')}
      </p>
    );
  const rejected = items.filter((i) => i.status === 'rejected');
  return (
    <div className="console-stack">
      <h2 className="sr-only">{t('console.tabs.backlog')}</h2>
      <div className="console-card-head">
        <WriteButton className="fd-btn fd-btn--primary fd-btn--sm" onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
          {t('console.bl.new')}
        </WriteButton>
        <button
          type="button"
          className="fd-btn fd-btn--sm"
          onClick={() =>
            exportCsv(
              'backlog',
              'export.backlog',
              [
                'titre',
                'statut',
                'priorite',
                'article',
                'retours',
                'ticket',
                'motif_rejet',
                'cree',
                'modifie',
                'note',
              ],
              items.map((i) => [
                i.title,
                i.status,
                i.priority,
                i.article ?? '',
                i.feedback,
                i.githubUrl ?? '',
                i.rejectReason ?? '',
                i.createdAt,
                i.updatedAt,
                i.note,
              ]),
            )
          }
        >
          <Download aria-hidden="true" />
          {t('console.export')}
        </button>
      </div>
      {items.length === 0 ? (
        <div className="fd-card console-empty">
          <p>{t('console.bl.empty')}</p>
        </div>
      ) : (
        <div className="console-cols">
          {COLUMNS.map((col) => {
            const list = items.filter((i) => i.status === col);
            return (
              <section key={col} className="console-col" aria-labelledby={`col-${col}`}>
                <h2 id={`col-${col}`} className="console-col__t">
                  {t(`console.status.${col}`)} <span className="fd-muted">{list.length}</span>
                </h2>
                <ul className="console-col__list">
                  {list.map((it) => (
                    <li key={it.id}>
                      <Card
                        item={it}
                        fresh={fresh === it.id}
                        onOpen={() => navigate(`/console/backlog/${it.id}`)}
                        onMove={(s) => void move(it, s)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {rejected.length > 0 && (
        <details className="fd-card console-rejected">
          <summary>{t('console.bl.rejected', { count: rejected.length })}</summary>
          <ul>
            {rejected.map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => navigate(`/console/backlog/${it.id}`)}
                >
                  {it.title}
                </button>{' '}
                <span className="fd-muted">· {it.rejectReason}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {creating && (
        <ItemDialog
          comments={[]}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setFresh(id);
            load();
            consoleChanged();
          }}
        />
      )}
      {itemId && (
        <ItemDrawer
          id={itemId}
          onClose={() => navigate('/console/backlog')}
          onChanged={load}
          onMove={(it, s) => void move(it, s)}
          onAnnounce={(it) => setWriting(it)}
        />
      )}
      {rejecting && (
        <RejectDialog
          onClose={() => setRejecting(null)}
          onConfirm={(reason) => {
            const it = rejecting;
            setRejecting(null);
            void move(it, 'rejected', reason);
          }}
        />
      )}
      {announce && (
        <div className="modal-backdrop">
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="an-t"
            aria-describedby="an-b"
          >
            <div className="modal-head">
              <h2 id="an-t">{t('console.bl.announceTitle')}</h2>
            </div>
            <div className="modal-body">
              <p id="an-b">{t('console.bl.announceBody')}</p>
            </div>
            <div className="modal-foot">
              <button type="button" className="fd-btn" autoFocus onClick={() => setAnnounce(null)}>
                {t('console.bl.later')}
              </button>
              <button
                type="button"
                className="fd-btn fd-btn--primary"
                onClick={() => {
                  setWriting(announce);
                  setAnnounce(null);
                }}
              >
                {t('console.bl.write')}
              </button>
            </div>
          </div>
        </div>
      )}
      {writing && (
        <NewsEditor
          news={null}
          item={writing}
          onClose={() => setWriting(null)}
          onSaved={() => {
            setWriting(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function Card({
  item,
  fresh,
  onOpen,
  onMove,
}: {
  item: Item;
  fresh: boolean;
  onOpen: () => void;
  onMove: (s: ItemStatus) => void;
}) {
  const { t } = useTranslation();
  const admin = useConsoleRole() === 'admin';
  const n = ticketNumber(item.githubUrl);
  return (
    <div className={`console-card${fresh ? ' is-fresh' : ''}`}>
      <button type="button" className="console-card__open" onClick={onOpen}>
        <b>
          {item.title}
          <span className="sr-only">{`, ${t(`console.status.${item.status}`)}, ${t('console.bl.priorityOf')} `}</span>
        </b>
        <span className="console-card__meta">
          <span className={`badge console-prio console-prio--${item.priority}`}>
            {t(`console.priority.${item.priority}`)}
          </span>
          <span>{t('console.bl.feedbackN', { count: item.feedback })}</span>
          {n && <span>#{n}</span>}
          {item.announced && (
            <Status size="sm" tone="brand">
              {t('console.bl.announced')}
            </Status>
          )}
        </span>
        {item.article && <span className="console-card__art fd-muted">{articleTitle(item.article)}</span>}
      </button>
      {admin && (
        <Menu
          label={t('console.bl.cardMenu', { title: item.title })}
          items={STATUSES.filter((s) => s !== item.status).map((s) => ({
            label: t('console.bl.moveTo', { status: t(`console.status.${s}`) }),
            onSelect: () => onMove(s),
          }))}
        />
      )}
    </div>
  );
}
