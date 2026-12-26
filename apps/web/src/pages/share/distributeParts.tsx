import { Info } from 'lucide-react';
import { intlLocale } from '@flowdsiml/core';
import type { Manifest } from '@flowdsiml/manifest';
import { ChoiceList } from '../../components/ChoiceList';

export const formatSize = (n: number, lang: string) => {
  const mb = n / 1_000_000;
  const fmt = (x: number) => new Intl.NumberFormat(intlLocale(lang), { maximumFractionDigits: 1 }).format(x);
  return mb >= 1 ? `${fmt(mb)}\u00a0Mo` : `${Math.max(1, Math.round(n / 1000))}\u00a0Ko`;
};

/** Paquet SCORM ou archive d'une démo personnalisée « selon le lien » : il garde les valeurs de la capture. */
export const DatasetNote = ({ manifest, text }: { manifest: Manifest | null; text: string }) =>
  manifest?.dataset?.rowMode === 'link' ? (
    <p className="help dif-dataset">
      <Info aria-hidden="true" />
      <span>{text}</span>
    </p>
  ) : null;

/** Choix exclusif (radiogroup), comme les sélecteurs de la maquette. */
export function Segmented<T extends string>({
  labelledBy,
  value,
  options,
  onChange,
}: {
  labelledBy: string;
  value: T;
  options: Array<{ id: T; label: string; disabledBy?: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <ChoiceList
      labelledBy={labelledBy}
      value={value}
      onChange={onChange}
      options={options.map((o) => ({ value: o.id, label: o.label, disabled: !!o.disabledBy }))}
    >
      <div className="segmented" role="radiogroup" aria-labelledby={labelledBy}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            aria-disabled={o.disabledBy ? true : undefined}
            aria-describedby={o.disabledBy}
            onClick={() => !o.disabledBy && onChange(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </ChoiceList>
  );
}
