import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { demosDataToUpdate, demosToReview } from './api';

export interface DemoReview {
  /** La version en ligne garde des captures entières malgré un recadrage. */
  crops: boolean;
  /** Ses images masquées ont un rendu d'avant la version actuelle. */
  masks: boolean;
  /** Son contenu publié est à mettre à jour (image importée, webcam, variables). */
  data: boolean;
  /** Étapes vidéo à vérifier (spec §7), publiées ou non. */
  videos: string[];
}
const NONE: DemoReview = { crops: false, masks: false, data: false, videos: [] };

/** Ce qui est à revoir dans la démo (spec bandeau-republier-recadrage). Relu après chaque publication. */
export function useDemoReview(
  ws: string | undefined,
  demoId: string | undefined,
  versionId: string | null,
): DemoReview {
  const [review, setReview] = useState(NONE);
  useEffect(() => {
    let live = true;
    if (!ws || !demoId) {
      setReview(NONE);
      return;
    }
    const args = { p_ws: ws, p_demo: demoId };
    void Promise.all([demosToReview(args), demosDataToUpdate(args)]).then(([review, update]) => {
      const r = review.data?.[0];
      if (live)
        setReview({
          crops: !!r && r.crops > 0,
          masks: !!r?.masks,
          data: !!update.data?.length,
          videos: r?.videos ?? [],
        });
    });
    return () => {
      live = false;
    };
  }, [ws, demoId, versionId]);
  return review;
}

/**
 * Bandeau « Vos recadrages ne sont pas encore en ligne » (spec docs/ux/specs/bandeau-republier-recadrage.md) : la version en
 * ligne a un recadrage, un masquage ou des données d'avant la mise à jour. Il s'affiche tant qu'elle n'est pas republiée. « Republier la
 * démo » ouvre la fenêtre de publication existante ; « Plus tard » le masque jusqu'à la prochaine ouverture de l'éditeur,
 * sans rien enregistrer. Sans le droit de publier : pas de boutons, une autre phrase.
 */
export function RepublishCropBanner({
  review,
  canPublish,
  onRepublish,
}: {
  review: DemoReview;
  canPublish: boolean;
  onRepublish: () => void;
}) {
  const { t } = useTranslation();
  const [later, setLater] = useState(false);
  if (!(review.crops || review.masks || review.data) || later) return null;
  const why = review.crops && review.masks ? 'both' : review.masks ? 'mask' : review.crops ? null : 'data';
  const key = (part: 'title' | 'body') =>
    `editor.republishCrop.${why ? why + (part === 'title' ? 'Title' : 'Body') : part}`;
  return (
    <div className="publish-crop" role="status">
      <TriangleAlert className="publish-crop__ic" aria-hidden="true" />
      <div className="publish-crop__tx">
        <p className="publish-crop__title">{t(key('title'))}</p>
        <p className="publish-crop__body">{t(canPublish ? key('body') : `${key('body')}NoPublish`)}</p>
      </div>
      {canPublish && (
        <div className="publish-crop__acts">
          <button type="button" className="fd-btn fd-btn--sm" onClick={onRepublish}>
            {t('editor.republishCrop.republish')}
          </button>
          <button type="button" className="publish-crop__later" onClick={() => setLater(true)}>
            {t('editor.republishCrop.later')}
          </button>
        </div>
      )}
    </div>
  );
}
