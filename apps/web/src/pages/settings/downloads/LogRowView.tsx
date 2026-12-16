/**
 * L27 (c) : une ligne du journal des téléchargements (spec l27-journal-telechargements.md §4, balisage de la maquette
 * docs/ux/maquettes/refonte/l27-journal, commit UX 47f2afbd). Sous 600 px, la ligne devient une carte (downloads.css).
 */
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Info, KeyRound } from 'lucide-react';
import { StatusBadge, type StatusTone } from '@flowdsiml/ui';
import { AvatarPhoto } from '../../../components/AvatarPhoto';
import { initials } from '../../../lib/initials';
import type { LogRow } from './api';
import { logDate, logDateLong, logDemo, logSize, logWho, logWhy } from './logFormat';

const TONE: Record<LogRow['result'], StatusTone> = { ok: 'success', refused: 'danger', failed: 'attention' };

export function LogRowView({
  row,
  me,
  rowRef,
}: {
  row: LogRow;
  me: string | null;
  rowRef?: Ref<HTMLTableRowElement>;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const who = logWho(t, row);
  const why = logWhy(t, row);
  const dateTip = `${logDateLong(row.created_at, lang)} · ${t(
    row.origin === 'server' ? 'downloads.origin.server' : 'downloads.origin.browser',
  )}`;

  // ----- Membre, clé d'accès ou ancien membre -----
  const whoCell = row.api_key_id ? (
    <span className="jt-key">
      <span className="jt-key__ic" aria-hidden="true">
        <KeyRound />
      </span>
      <span className="stg-who__name">{who}</span>
    </span>
  ) : (
    <span className="stg-who">
      <span className="avatar" aria-hidden="true">
        {initials(who)}
        {row.actor_id && <AvatarPhoto userId={row.actor_id} />}
      </span>
      {/* Recette UX (P2) : « Vous » et « Ancien membre » sous le nom, en 12 px gris, comme la version sous la démo */}
      <span className="jt-who">
        <span className="jt-who__name">{who}</span>
        {row.actor_id && row.actor_id === me ? (
          <small className="jt-ver">{t('downloads.you')}</small>
        ) : (!row.actor_member || !row.actor_id) && (row.actor_name || row.actor_email) ? (
          <small className="jt-ver">{t('downloads.formerMember')}</small>
        ) : null}
      </span>
    </span>
  );

  // ----- Démo : lien vers l'éditeur, démo supprimée, ou export du journal -----
  const demoCell =
    row.format === 'csv' ? (
      <span>{logDemo(t, row)}</span>
    ) : row.demo_live && row.demo_id ? (
      <>
        <Link className="jt-demo" to={`/demos/${row.demo_id}/edit`}>
          {logDemo(t, row)}
        </Link>
        <small className="jt-ver">
          {row.version_number ? t('downloads.version', { n: row.version_number }) : t('downloads.draft')}
        </small>
      </>
    ) : (
      <span className="jt-gone">{t('downloads.deletedDemo')}</span>
    );

  return (
    <tr ref={rowRef} tabIndex={rowRef ? -1 : undefined}>
      <td className="jt-c-date">
        <time className="jt-date" dateTime={row.created_at} data-tip={dateTip}>
          {logDate(row.created_at, lang)}
        </time>
      </td>
      <td className="jt-c-who">{whoCell}</td>
      <td className="jt-c-demo">{demoCell}</td>
      {/* Carte étroite : le nom se tronque, la date reste d'un bloc (dette du 16/12, recette L27 c P3) */}
      <td className="jt-sub">
        <span className="jt-sub__who">{who}</span>{' '}
        <span className="jt-sub__date">· {logDate(row.created_at, lang, true)}</span>
      </td>
      <td className="jt-c-fmt">
        <span className="jt-fmt">
          <span className="stg-pill">{t(`downloads.fmt.${row.format}`)}</span>
          {row.origin === 'server' && row.size_bytes !== null && (
            <small className="jt-size">{logSize(row.size_bytes, lang)}</small>
          )}
        </span>
      </td>
      <td className="jt-c-res">
        <span className="jt-res">
          <StatusBadge tone={TONE[row.result]}>{t(`downloads.result.${row.result}`)}</StatusBadge>
          {why && (
            <button type="button" className="stg-info-btn jt-res__info" aria-label={why}>
              <Info aria-hidden="true" />
            </button>
          )}
        </span>
      </td>
    </tr>
  );
}
