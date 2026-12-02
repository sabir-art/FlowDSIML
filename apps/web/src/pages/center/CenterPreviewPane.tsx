import { useTranslation } from 'react-i18next';
import { initials } from '../../lib/initials';
import type { CenterDraft } from './centerDraft';
import type { VisibleCourse } from './VisibleCoursesCard';

/** L14-08 : aperçu du centre, mis à jour en direct (décoratif, masqué aux lecteurs d'écran). */
export function CenterPreviewPane({
  draft,
  visible,
  canPublish,
  logoUrl,
  brand,
  wsName,
}: {
  draft: CenterDraft;
  visible: VisibleCourse[];
  canPublish: boolean;
  logoUrl: string | null;
  brand: string;
  wsName: string | undefined;
}) {
  const { t } = useTranslation();
  return (
    <aside className="pvw" aria-hidden="true">
      <div className="cap">
        <span>{t('center.preview')}</span>
        <span>{t('center.previewLive')}</span>
      </div>
      <div className={`frame frame--${draft.style ?? 'workspace'}`}>
        <div className="m-top">
          {logoUrl ? (
            <img className="ctr-logo" src={logoUrl} alt="" />
          ) : (
            <span
              className="ctr-logo"
              style={{
                background: draft.style === 'sober' || draft.style === 'contrast' ? '#12161B' : brand,
              }}
            >
              {initials(wsName ?? '')}
            </span>
          )}
          <b>{wsName}</b>
        </div>
        <div className="m-in">
          <div className="m-h">{draft.title || wsName}</div>
          {draft.intro && <div className="m-p">{draft.intro}</div>}
          {canPublish ? (
            <>
              <div className="m-s" />
              <div className="m-g">
                {visible
                  .filter((x) => x.visible && x.info!.published > 0)
                  .slice(0, 4)
                  .map((x) => (
                    <div
                      className="m-c"
                      key={x.id}
                      /* §18.6 : vignette illustrative (traits de texte simulés) */ data-gap-exempt=""
                    >
                      <div className="cv" />
                      <div className="tt">{x.info!.title}</div>
                      <div className="ln" />
                      <div className="ln" />
                      <div
                        className="bt"
                        style={{
                          background:
                            draft.style === 'sober' || draft.style === 'contrast' ? '#12161B' : brand,
                        }}
                      />
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <div className="m-empty">{t('center.emptyPreview')}</div>
          )}
        </div>
      </div>
    </aside>
  );
}
