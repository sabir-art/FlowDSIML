/** AG3-6 : étape supprimée à la main, dans l'Historique. Vignette, titre, auteur et date, puis « Rétablir ». */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { signedUrl } from '../api';
import { formatDate } from '../../../lib/format';
import { manualOf, targetOf, timeFr, type LogRow } from './historyModel';
import { RestoreButton, RestoreNotes, type RestoreProps } from './RestoreParts';

export function ManualDeletion({
  row,
  mine,
  name,
  rs,
}: {
  row: LogRow;
  /** Faite par la personne connectée. */
  mine: boolean;
  /** Nom de son auteur. */
  name: string;
  rs: RestoreProps;
}) {
  const { t } = useTranslation();
  const m = manualOf(row)!;
  const count = targetOf(row.summary_params).count ?? 1;
  const purged = rs.stateOf(row).kind === 'purged';
  const [open, setOpen] = useState(false);
  const listId = `hi-diff-${row.id}`;
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!m.image || purged) return;
    let live = true;
    // Image purgée ou illisible : l'icône reste
    void signedUrl('captures', m.image, 3600).then(({ data }) => live && setSrc(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [m.image, purged]);
  const title =
    count > 1
      ? t('history.manual.many', { count })
      : t('history.manual.one', { title: m.title || t('editor.untitled') });
  return (
    <section className="hi-run">
      <ul className="hi-its hi-its--manual">
        <li className={`hi-it${purged ? ' is-purged' : ''}`}>
          <span className="hi-iti hi-iti--thumb">
            {src ? <img src={src} alt="" onError={() => setSrc(null)} /> : <Trash2 aria-hidden="true" />}
          </span>
          <span className="hi-itx">
            <b>{title}</b>
            <small>
              {t(mine ? 'history.manual.byYou' : 'history.manual.by', {
                name,
                date: formatDate(row.at, { day: 'numeric', month: 'short' }),
                time: timeFr(row.at),
              })}
            </small>
            <RestoreNotes row={row} rs={rs} />
            {/* Plusieurs étapes : deux boutons, sous le texte (la colonne est étroite) */}
            {count > 1 && (
              <span className="hi-acts">
                <RestoreButton row={row} rs={rs} what={title} text={t('history.restoreAll', { count })} />
                {m.items.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-expanded={open}
                    aria-label={t(open ? 'history.hideOf' : 'history.viewOf', { what: title })}
                    aria-controls={listId}
                    onClick={() => setOpen((o) => !o)}
                  >
                    {t(open ? 'history.hide' : 'history.view')}
                  </button>
                )}
              </span>
            )}
          </span>
          {count === 1 && <RestoreButton row={row} rs={rs} what={title} />}
        </li>
        {open && (
          <li className="hi-diff" id={listId}>
            {m.items.map((x) => (
              <p key={x.step} className="hi-set">
                {t('history.manual.item', { n: x.step, title: x.title || t('editor.untitled') })}
              </p>
            ))}
          </li>
        )}
      </ul>
    </section>
  );
}
