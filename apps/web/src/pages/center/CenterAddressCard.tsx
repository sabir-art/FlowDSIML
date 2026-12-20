import { useTranslation } from 'react-i18next';
import { CircleAlert, CircleCheck, Copy, Globe, Info, LoaderCircle } from 'lucide-react';
import { Button } from '@flowdsiml/ui';
import { PLAYER_URL } from '../../lib/env';
import { useToast } from '../../components/Toast';
import { centerUrl, type CenterDraft } from './centerDraft';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** État de la vérification en direct de l'adresse du centre. */
export type SlugState = 'ok' | 'taken' | 'invalid' | 'checking' | 'checkError';

/** Centre › Adresse : adresse publique (vérifiée en direct) et visibilité dans les moteurs de recherche. */
export function CenterAddressCard({
  slug,
  slugState,
  onSlug,
  draft,
  update,
}: {
  slug: string;
  slugState: SlugState;
  /** Nouvelle adresse saisie, déjà mise en minuscules et nettoyée. */
  onSlug: (v: string) => void;
  draft: CenterDraft;
  update: (patch: Partial<CenterDraft>) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <section className="fd-card" aria-labelledby="c-url">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <Globe {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-url">
          {t('center.address')}
        </h2>
      </div>
      <div className="fd-field">
        <label className="fd-label" htmlFor="c-slug">
          {t('center.addressLabel')}
        </label>
        <div className="url-row">
          <div className="url-f" /* §18.6 : préfixe soudé au champ */ data-gap-exempt="">
            <span>{centerUrl(PLAYER_URL, '').replace(/^https?:\/\//, '')}</span>
            <input
              id="c-slug"
              type="text"
              value={slug}
              spellCheck={false}
              aria-describedby="c-slug-h"
              aria-invalid={slugState === 'taken' || slugState === 'invalid' || undefined}
              onChange={(e) =>
                onSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[^a-z0-9-]/g, '-')
                    .slice(0, 48),
                )
              }
            />
          </div>
          <Button
            icon={<Copy />}
            aria-label={t('center.copy')}
            onClick={() =>
              void navigator.clipboard
                ?.writeText(centerUrl(PLAYER_URL, slug))
                .then(() => toast(t('center.copied')))
            }
          />
        </div>
        <span
          className={
            slugState === 'ok'
              ? 'ok-line'
              : slugState === 'checkError' || slugState === 'checking'
                ? 'info-line'
                : 'err-line'
          }
          id="c-slug-h"
          role="status"
        >
          {slugState === 'ok' ? (
            <CircleCheck aria-hidden="true" />
          ) : slugState === 'checkError' ? (
            <Info aria-hidden="true" />
          ) : slugState === 'checking' ? (
            // r123 : vérification en cours, texte atténué avec une petite roue (ni vert ni rouge)
            <LoaderCircle className="spin" aria-hidden="true" />
          ) : (
            <CircleAlert aria-hidden="true" />
          )}
          {slugState === 'checkError' ? t('center.slugCheckError') : t(`center.slug_${slugState}`)}
        </span>
      </div>
      <label className="fd-switch">
        <span>
          {t('center.indexable')}
          <span className="fd-help cfg-help">{t('center.indexableHelp')}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={!!draft.indexable}
          onChange={(e) => update({ indexable: e.target.checked })}
        />
        <span className="fd-switch__track" aria-hidden="true" />
      </label>
    </section>
  );
}
