import type { KeyboardEvent } from 'react';
import { ChoiceList } from './ChoiceList';
import { useScrollFade } from './useScrollFade';

/** Choix d'une valeur parmi quelques-unes : boutons segmentés, ou liste déroulante du même nom sous 480 px (ChoiceList). */
export function SegmentedChoice<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  className?: string;
}) {
  const row = useScrollFade<HTMLDivElement>();
  /** Flèches : choix suivant ou précédent, le focus suit (un seul arrêt de tabulation pour le groupe). */
  const onArrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const i = (options.findIndex((o) => o.value === value) + dir + options.length) % options.length;
    onChange(options[i]!.value);
    // `preventScroll` : la rangée défile elle-même jusqu'au choix, avec la place du fondu
    (e.currentTarget.children[i] as HTMLElement).focus({ preventScroll: true });
  };
  return (
    <ChoiceList label={label} value={value} options={options} onChange={onChange} className={className}>
      <div
        ref={row}
        className={`fd-segmented fd-scroll-x ${className}`.trim()}
        role="radiogroup"
        aria-label={label}
        onKeyDown={onArrow}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            tabIndex={value === o.value ? 0 : -1}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </ChoiceList>
  );
}
