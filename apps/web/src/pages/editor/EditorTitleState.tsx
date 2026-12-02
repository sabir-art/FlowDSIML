import { useTranslation } from 'react-i18next';
import { CloudCheck, CloudOff, LoaderCircle, Pencil } from 'lucide-react';
import type { SaveState } from './useDemoEditor';

/**
 * Lot 3 : bloc titre de l'en-tête de l'éditeur. Titre modifiable sur place (crayon), puis auteur, statut et
 * enregistrement sur une ligne de 12 px (§18.6 : 19 + 15 px, maquette du lot 3).
 */
export function EditorTitleState({
  title,
  status,
  unpublished,
  author,
  saveState,
  readOnly,
  narrowBar,
  onTitle,
}: {
  title: string;
  status: string;
  /** Démo modifiée après sa publication (ou jamais publiée). */
  unpublished: boolean;
  /** Auteur de la démo, quand son nom est connu. */
  author: string | null;
  saveState: SaveState;
  readOnly: boolean;
  /** Sous 1 280 px. */
  narrowBar: boolean;
  onTitle: (title: string) => void;
}) {
  const { t } = useTranslation();
  const saveSt = saveState === 'idle' ? 'saved' : saveState;
  const SaveIcon = saveSt === 'saving' ? LoaderCircle : saveSt === 'error' ? CloudOff : CloudCheck;
  const pubLabel = unpublished
    ? status === 'published'
      ? t('editor.unpublishedChanges')
      : t('editor.notPublished')
    : t(`status.${status}`);
  return (
    <div className="ed-tt" data-gap-exempt="">
      <label className="ed-tt__h">
        <input
          className="ed-title"
          aria-label={t('editor.demoTitle')}
          maxLength={160}
          disabled={readOnly}
          value={title}
          /* Titre tronqué par « … » quand la place manque : l'infobulle le donne en entier */
          title={title}
          /* Le champ suit la longueur du titre : le crayon reste collé au texte */
          size={Math.max(4, Math.min(48, title.length + 1))}
          onChange={(e) => onTitle(e.target.value)}
        />
        {!readOnly && <Pencil className="ed-tt__pen" size={16} aria-hidden="true" />}
      </label>
      {/* L48-E §6 : état en texte : auteur · statut · « Enregistré » */}
      <span className="ed-state" data-gap-exempt="">
        {author && (
          <>
            <span className="ed-state__author">{author}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span
          className={`ed-state__st${status === 'published' && !unpublished ? ' is-pub' : ''}`}
          data-tip={narrowBar ? pubLabel : undefined}
        >
          <i aria-hidden="true" />
          <span className="ed-state__st-txt">{pubLabel}</span>
        </span>
        <span aria-hidden="true">·</span>
        {/* SAVE-01 : l'état d'enregistrement n'est jamais coupé ni masqué ; icône d'état ; en échec, texte
            court à l'écran, texte entier annoncé (sr-only) et en infobulle */}
        <span
          className={`ed-save ed-save--${saveSt}`}
          data-tip={saveSt === 'error' ? t('editor.save_error') : undefined}
        >
          <SaveIcon className="ed-save__ic" size={14} aria-hidden="true" />
          <span role="status" aria-live="polite">
            {saveSt === 'error' ? (
              <>
                <span aria-hidden="true">{t('editor.save_errorShort')}</span>
                <span className="sr-only">{t('editor.save_error')}</span>
              </>
            ) : (
              t(`editor.save_${saveSt}`)
            )}
          </span>
        </span>
      </span>
    </div>
  );
}
