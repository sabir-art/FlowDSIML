import { useTranslation } from 'react-i18next';
import { CloudCheck, CloudOff, LoaderCircle, Pencil } from 'lucide-react';
import { StatusBadge } from '@flowdsiml/ui';
import { DEMO_STATUS_TONE } from '../demos/demoStatus';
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
  saveGaveUp = false,
  readOnly,
  onTitle,
}: {
  title: string;
  status: keyof typeof DEMO_STATUS_TONE;
  /** Démo modifiée après sa publication (ou jamais publiée). */
  unpublished: boolean;
  /** Auteur de la démo, quand son nom est connu. */
  author: string | null;
  saveState: SaveState;
  /** Échec définitif (essais automatiques épuisés) : « Non enregistré » en rouge (recette UX). */
  saveGaveUp?: boolean;
  readOnly: boolean;
  onTitle: (title: string) => void;
}) {
  const { t } = useTranslation();
  const saveSt = saveState === 'idle' ? 'saved' : saveState;
  const SaveIcon = saveSt === 'saving' ? LoaderCircle : saveSt === 'error' ? CloudOff : CloudCheck;
  // D3 (BADGE-01) : statut en pastille, mêmes tons et libellés que la liste des démos
  const pubKey = unpublished && status === 'published' ? 'modified' : status;
  const pubHint = pubKey === 'modified' ? t('status.modifiedHint') : undefined;
  const badge = (
    <StatusBadge
      tone={DEMO_STATUS_TONE[pubKey]}
      className="ed-state__st"
      title={pubHint}
      aria-description={pubHint}
    >
      {t(`status.${pubKey}`)}
    </StatusBadge>
  );
  const field = (
    <label className="ed-tt__h">
      {/* Le champ prend la largeur de son texte (copie invisible dans la même case de grille) : le crayon reste à
          4 px du titre dans tous les navigateurs (field-sizing ne donne pas la même largeur partout) */}
      <span className="ed-tt__field">
        <span className="ed-tt__mirror" aria-hidden="true">
          {title || ' '}
        </span>
        <input
          className="ed-title"
          aria-label={t('editor.demoTitle')}
          maxLength={160}
          disabled={readOnly}
          value={title}
          /* Titre tronqué par « … » quand la place manque : l'infobulle le donne en entier */
          title={title}
          size={1}
          onChange={(e) => onTitle(e.target.value)}
        />
      </span>
      {!readOnly && <Pencil className="ed-tt__pen" size={16} aria-hidden="true" />}
    </label>
  );
  return (
    <div className="ed-tt" data-gap-exempt="">
      {/* D3 : la pastille est sur la ligne d'état (auteur · pastille · Enregistré). Repli, quand la colonne est trop
          étroite pour cette ligne (requête de conteneur, shell.css) : la pastille monte sur la ligne du titre et
          l'auteur disparaît, pour que « Enregistrement… » reste entier (SAVE-01). Une seule des deux est affichée. */}
      <div className="ed-tt__line">
        {field}
        <span className="ed-tt__badge">{badge}</span>
      </div>
      {/* L48-E §6 : état en texte : auteur · statut · « Enregistré » */}
      <span className="ed-state" data-gap-exempt="">
        {author && (
          <>
            <span className="ed-state__author">{author}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        {/* Même ligne d'état que .ed-state (display: contents) : mêmes écarts de 4 px, même exemption */}
        <span className="ed-state__pub" data-gap-exempt="">
          {badge}
          <span aria-hidden="true">·</span>
        </span>
        {/* SAVE-01 : l'état d'enregistrement n'est jamais coupé ni masqué ; icône d'état ; en échec, texte
            court à l'écran, texte entier annoncé (sr-only) et en infobulle */}
        <span
          className={`ed-save ed-save--${saveSt}${saveSt === 'error' && saveGaveUp ? ' ed-save--failed' : ''}`}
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
