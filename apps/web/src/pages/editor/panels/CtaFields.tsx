import { useTranslation } from 'react-i18next';
import type { Cta } from '@flowdsiml/manifest';
import { VarTextField } from '../vars/VarTextField';
import { previewValues, type CatalogItem } from '../../../lib/varCatalog';
import { ArrowRight } from 'lucide-react';
import { SectionTitle } from '../../../components/inspector/Inspector';

/** Bouton d'appel à l'action (libellé + URL), habillage maquette (.setting / .switch / .field). */
export function CtaFields({
  idPrefix,
  value,
  onChange,
  disabled,
  label,
  catalog,
  preview = false,
  target,
}: {
  /** Recette du 01/12 : objet réglé, sous l'interrupteur (« Sur : Hotspot 2 »). */
  target?: string;
  idPrefix: string;
  value: Cta | null;
  onChange: (v: Cta | null) => void;
  disabled?: boolean;
  /** L46-bis : variables du libellé et de l'adresse (encodée dans le lien). */
  catalog: CatalogItem[];
  /** Libellé de l'interrupteur (par défaut « Bouton d'action (CTA) »). */
  label?: string;
  /**
   * INSPECTOR-01 v1.1 (panneau Bouton d'action) : aperçu du bouton sous l'interrupteur, puis la section « Bouton »
   * en lignes « Libellé | Lien ». Les variables y prennent leur valeur d'exemple.
   */
  preview?: boolean;
}) {
  const { t } = useTranslation();
  const ex = previewValues(catalog, 'examples');
  const shown = (v: string) => v.replace(/\{\{\s*([\w.-]+)[^}]*\}\}/g, (_m, k: string) => ex[k] ?? k);
  return (
    <div className="cta-fields">
      <div className="setting">
        <label className="t-label" htmlFor={`${idPrefix}-cta-on`}>
          {label ?? t('editor.cta')}
        </label>
        <span className="switch">
          <input
            id={`${idPrefix}-cta-on`}
            type="checkbox"
            checked={!!value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked ? { label: t('editor.ctaDefault'), url: '' } : null)}
          />
          <span />
        </span>
      </div>
      {target && (
        <p className="insp-cta-target">
          <span className="label">{t('editor.ctaOn')}</span>
          <span>{target}</span>
        </p>
      )}
      {value && preview && (
        <figure className="insp-cta-preview" aria-label={t('editor.ctaPreview')}>
          <span className="insp-cta-preview__btn">
            {shown(value.label) || t('editor.ctaDefault')}
            <ArrowRight size={14} aria-hidden="true" />
          </span>
        </figure>
      )}
      {value && preview && <SectionTitle>{t('editor.ctaButton')}</SectionTitle>}
      {value && (
        <>
          <VarTextField
            singleLine
            id={`${idPrefix}-cta-l`}
            label={preview ? t('editor.ctaLabelShort') : t('editor.ctaLabel')}
            maxLength={80}
            catalog={catalog}
            canManage={!disabled}
            disabled={disabled}
            value={value.label}
            onChange={(v) => onChange({ ...value, label: v })}
          />
          <VarTextField
            singleLine
            id={`${idPrefix}-cta-u`}
            label={preview ? t('editor.ctaUrlShort') : t('editor.ctaUrl')}
            maxLength={2000}
            catalog={catalog}
            groups={['visitor', 'company']}
            chipHint={t('variables.urlHint')}
            canManage={!disabled}
            disabled={disabled}
            // Planche v1.1 : « https:// » en texte indicatif gris, le champ reste vide tant que rien n'est saisi
            placeholder="https://"
            value={value.url === 'https://' ? '' : value.url}
            onChange={(v) => onChange({ ...value, url: v })}
            extra={<span className="help">{t('editor.ctaNewTabHelp')}</span>}
          />
        </>
      )}
    </div>
  );
}
