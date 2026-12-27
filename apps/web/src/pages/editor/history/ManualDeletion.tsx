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
          </span>
          <RestoreButton row={row} rs={rs} what={title} />
        </li>
      </ul>
    </section>
  );
}
