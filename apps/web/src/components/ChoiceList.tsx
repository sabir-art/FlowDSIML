import type { ReactNode } from 'react';
import { Select } from '@flowdsiml/ui';
import { useNarrow } from '../lib/useNarrow';

/** Largeur sous laquelle un choix segmenté devient une liste déroulante. */
export const LIST_BELOW = 480;

/**
 * Point 10 du parcours d'un auteur régulier : sous 480 px, un choix segmenté devient une liste déroulante du même nom,
 * partout ; une rangée qui défile cacherait des options sans le dire. Au-delà, `children` (les boutons) sans changement.
 * Ne concerne ni les onglets, ni les boutons en icônes seules.
 */
export function ChoiceList<T extends string | number>({
  label,
  labelledBy,
  describedBy,
  value,
  options,
  onChange,
  disabled,
  className,
  children,
}: {
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  value: T;
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  onChange: (v: T) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (!useNarrow(LIST_BELOW)) return children;
  return (
    <Select
      className={className}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      value={value}
      onChange={(e) => {
        const o = options.find((x) => String(x.value) === e.target.value);
        if (o) onChange(o.value);
      }}
      options={options.map((o) => ({ value: String(o.value), label: o.label, disabled: o.disabled }))}
    />
  );
}
