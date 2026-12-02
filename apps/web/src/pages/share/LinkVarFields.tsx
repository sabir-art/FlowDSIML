import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Tables } from '@flowdsiml/supabase-types';

/** Valeurs des variables d'un lien personnalisé (fenêtre « Nouveau lien personnalisé »). */
export function LinkVarFields({
  variables,
  values,
  errors,
  onChange,
}: {
  variables: Tables<'variables'>[];
  values: Record<string, string>;
  errors: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  const { t } = useTranslation();
  if (!variables.length) return null;
  return (
    <div className="grid sh-vars">
      {variables.map((v) => (
        <div key={v.id} className="field">
          <label htmlFor={`sh-v-${v.key}`}>
            {/* L65 : le libellé de la variable, jamais sa clé */}
            {v.label || v.key} <span className="opt">{t('plans.optional')}</span>
          </label>
          <input
            id={`sh-v-${v.key}`}
            className="input"
            maxLength={200}
            placeholder={v.default_value}
            value={values[v.key] ?? ''}
            onChange={(e) => onChange({ ...values, [v.key]: e.target.value })}
            aria-invalid={errors[v.key] ? true : undefined}
          />
          {errors[v.key] && (
            <span className="error-msg">
              <CircleAlert aria-hidden="true" />
              {errors[v.key]}
            </span>
          )}
          {v.key === 'email' && <span className="help">{t('share.pp.emailHelp')}</span>}
        </div>
      ))}
    </div>
  );
}
