import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import { Select } from '@flowdsiml/ui';
import { useToast } from '../../components/Toast';
import type { CenterDraft } from './centerDraft';
import { UrlField } from './UrlField';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** L14-08 : carte « Pied de page » du centre (liens d'accessibilité, d'aide et de mentions). */
export function CenterFooterCard({
  draft,
  loaded,
  update,
}: {
  draft: CenterDraft;
  /** Clé des champs non contrôlés : ils reprennent la valeur chargée. */
  loaded: boolean;
  update: (patch: Partial<CenterDraft>) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <section className="fd-card" aria-labelledby="c-foot">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <FileText {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-foot">
          {t('center.footer')}
        </h2>
      </div>
      <div className="two">
        <div className="fd-field">
          <label className="fd-label" htmlFor="c-a11y">
            {t('center.a11y')}
          </label>
          <Select
            id="c-a11y"
            aria-describedby="c-a11y-h"
            value={draft.a11y ?? 'non_evalue'}
            onChange={(e) => update({ a11y: e.target.value as CenterDraft['a11y'] })}
          >
            {(['non_evalue', 'partiel', 'total'] as const).map((a) => (
              <option key={a} value={a}>
                {t(`center.a11y_${a}`)}
              </option>
            ))}
          </Select>
          <span className="fd-help" id="c-a11y-h">
            {/* A8 : sans audit, un Catalogue affiche « non conforme » (jamais « partiellement ») */}
            {t(draft.kind === 'demo' ? 'center.a11yHelpDemo' : 'center.a11yHelp')}
          </span>
        </div>
        <UrlField
          id="c-a11y-url"
          label={t('center.a11yUrl')}
          optional={t('center.optional')}
          placeholder="https://"
          value={draft.a11yUrl ?? ''}
          onSave={(v) => update({ a11yUrl: v })}
          invalid={t('center.urlInvalid')}
        />
      </div>
      <div className="two">
        <div className="fd-field">
          <label className="fd-label" htmlFor="c-help">
            {t('center.help')}
          </label>
          <input
            id="c-help"
            className="fd-input"
            maxLength={200}
            placeholder={t('center.helpPlaceholder')}
            defaultValue={draft.help ?? ''}
            key={`help-${loaded}`}
            aria-describedby="c-help-h"
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v === '' || /^https:\/\/\S+$/.test(v) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))
                update({ help: v });
              else toast(t('center.helpInvalid'));
            }}
          />
          <span className="fd-help" id="c-help-h">
            {t('center.helpHint')}
          </span>
        </div>
        <UrlField
          id="c-privacy"
          label={t('center.privacyUrl')}
          optional={t('center.optional')}
          placeholder="https://"
          value={draft.privacyUrl ?? ''}
          onSave={(v) => update({ privacyUrl: v })}
          invalid={t('center.urlInvalid')}
        />
      </div>
      {/* r119 : mention « Créé avec TutoClick », pour les deux types de centre (affichée par défaut) */}
      <label className="cat-made">
        <input
          type="checkbox"
          checked={draft.madeWith !== false}
          onChange={(e) => update({ madeWith: e.target.checked })}
        />
        <span>{t('catalog.madeWith')}</span>
      </label>
    </section>
  );
}
