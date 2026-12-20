import { useTranslation } from 'react-i18next';
import { LayoutTemplate } from 'lucide-react';
import { CENTER_STYLES, type CenterDraft, type CenterStyle } from './centerDraft';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Centre › Style : préréglage d'apparence de la page du centre. */
export function CenterStyleCard({
  draft,
  update,
}: {
  draft: CenterDraft;
  update: (patch: Partial<CenterDraft>) => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="fd-card" aria-labelledby="c-style">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <LayoutTemplate {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-style">
          {t('center.style')}
        </h2>
      </div>
      <div className="presets" role="radiogroup" aria-labelledby="c-style">
        {CENTER_STYLES.map((s) => (
          <label key={s}>
            <input
              type="radio"
              name="c-style"
              checked={(draft.style ?? 'workspace') === s}
              onChange={() => update({ style: s as CenterStyle })}
            />
            <span className={`pv pv--${s}`} aria-hidden="true">
              <i />
              <b />
              <u />
            </span>
            {t(`center.style_${s}`)}
          </label>
        ))}
      </div>
      <p className="fd-help cfg-help">{t('center.styleHelp')}</p>
    </section>
  );
}
