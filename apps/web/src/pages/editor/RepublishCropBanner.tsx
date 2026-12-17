import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { demosCropToRepublish } from './api';

/**
 * Bandeau « Vos recadrages ne sont pas encore en ligne » (spec docs/ux/specs/bandeau-republier-recadrage.md).
 * La version en ligne d'une démo publiée avant le découpage au cadre (16/12) garde des captures entières : les parties
 * coupées restent lisibles. Le bandeau s'affiche tant qu'elle n'est pas republiée. « Republier la démo » ouvre la
 * fenêtre de publication existante ; « Plus tard » le masque jusqu'à la prochaine ouverture de l'éditeur, sans rien
 * enregistrer. Sans le droit de publier : pas de boutons, une autre phrase.
 */
/** La version en ligne de la démo garde-t-elle des captures entières ? Relu après chaque publication. */
export function useCropToRepublish(
  ws: string | undefined,
  demoId: string | undefined,
  versionId: string | null,
) {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let live = true;
    if (!ws || !demoId || !versionId) {
      setStale(false);
      return;
    }
    void demosCropToRepublish({ p_ws: ws, p_demo: demoId }).then(({ data }) => {
      if (live) setStale((data ?? []).length > 0);
    });
    return () => {
      live = false;
    };
  }, [ws, demoId, versionId]);
  return stale;
}

export function RepublishCropBanner({
  stale,
  canPublish,
  onRepublish,
}: {
  stale: boolean;
  canPublish: boolean;
  onRepublish: () => void;
}) {
  const { t } = useTranslation();
  const [later, setLater] = useState(false);
  if (!stale || later) return null;
  return (
    <div className="publish-crop" role="status">
      <TriangleAlert className="publish-crop__ic" aria-hidden="true" />
      <div className="publish-crop__tx">
        <p className="publish-crop__title">{t('editor.republishCrop.title')}</p>
        <p className="publish-crop__body">
          {t(canPublish ? 'editor.republishCrop.body' : 'editor.republishCrop.bodyNoPublish')}
        </p>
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
