import { useTranslation } from 'react-i18next';
import { initials } from '../../lib/initials';
import type { CenterDraft } from './centerDraft';
import type { VisibleCourse } from './VisibleCoursesCard';
import type { DraftSection } from './centerSections';

/** L14-08 : aperçu du centre, mis à jour en direct (décoratif, masqué aux lecteurs d'écran). */
export function CenterPreviewPane({
  draft,
  visible,
  sections,
  canPublish,
  logoUrl,
  brand,
  wsName,
  catalogDemos = [],
}: {
  draft: CenterDraft;
  visible: VisibleCourse[];
  /** Lot 2 : sections dans l'ordre (les parcours prennent leur titre dans `visible`). */
  sections: DraftSection[];
  canPublish: boolean;
  logoUrl: string | null;
  brand: string;
  wsName: string | undefined;
  /** r119 : démos montrables dans le Catalogue, dans l'ordre du serveur. */
  catalogDemos?: Array<{ id: string; title: string }>;
}) {
  const { t } = useTranslation();
  // Recette r119 : en type Catalogue, titre de la page, accroche et 3 premières démos affichées
  const catalog = draft.kind === 'demo';
  const shown = catalog
    ? Array.isArray(draft.demos)
      ? draft.demos.flatMap((id) => catalogDemos.filter((d) => d.id === id))
      : catalogDemos
    : [];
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
          <div className="m-h">{(catalog && draft.heroTitle) || draft.title || wsName}</div>
          {catalog
            ? draft.heroSubtitle && <div className="m-p">{draft.heroSubtitle}</div>
            : draft.intro && <div className="m-p">{draft.intro}</div>}
          {catalog ? (
            shown.length > 0 ? (
              <>
                <div className="m-s" />
                <div className="m-g">
                  {shown.slice(0, 3).map((x) => (
                    <div
                      className="m-c"
                      key={x.id}
                      /* §18.6 : vignette illustrative (traits de texte simulés) */ data-gap-exempt=""
                    >
                      <div className="cv" />
                      <div className="tt">{x.title}</div>
                      <div className="ln" />
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="m-empty">{t('center.emptyPreview')}</div>
            )
          ) : canPublish ? (
            <>
              <div className="m-s" />
              <div className="m-g">
                {sections
                  .flatMap((sec) => {
                    if (!sec.visible) return [];
                    if (sec.type !== 'path') return [{ id: sec.id, title: sec.title }];
                    const v = visible.find((x) => x.id === sec.pathId);
                    return v?.info && v.info.published > 0 ? [{ id: sec.id, title: v.info.title }] : [];
                  })
                  .slice(0, 4)
                  .map((x) => (
                    <div
                      className="m-c"
                      key={x.id}
                      /* §18.6 : vignette illustrative (traits de texte simulés) */ data-gap-exempt=""
                    >
                      <div className="cv" />
                      <div className="tt">{x.title}</div>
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
