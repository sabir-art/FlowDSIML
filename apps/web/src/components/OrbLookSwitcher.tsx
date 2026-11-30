import '@flowdsiml/orb/orb.css';
import { useTranslation } from 'react-i18next';
import type { OrbLookName } from '@flowdsiml/orb';
import { ORB_VIGNETTES } from '@flowdsiml/orb/vignettes';
import { supabase } from '../lib/supabase';
import { setOrbLook, useOrbLook } from '../lib/orbLook';

const LOOKS: OrbLookName[] = ['medallion', 'aura', 'pearl'];

/** Applique l'affichage tout de suite et le mémorise sur le compte si une session existe (comme le thème). */
export async function chooseOrbLook(v: OrbLookName) {
  setOrbLook(v);
  const { data } = await supabase.auth.getSession();
  if (data.session && data.session.user.user_metadata?.orbLook !== v) {
    await supabase.auth.updateUser({ data: { orbLook: v } });
  }
}

/**
 * Orbe v4 (spec d'intégration §3) : « Orbe sur fond clair » du profil. Même contrôle segmenté que le
 * thème (groupe radio, flèches), avec les vignettes de 18 px à la place des icônes ; Aura par défaut.
 */
export function OrbLookSwitcher({
  className = '',
  describedBy,
}: {
  className?: string;
  describedBy?: string;
}) {
  const { t } = useTranslation();
  const look = useOrbLook();
  return (
    <div
      className={`segmented theme-switch orb-switch ${className}`.trim()}
      role="radiogroup"
      aria-label={t('profile.orbLook')}
      aria-describedby={describedBy}
      onKeyDown={(e) => {
        const dir =
          e.key === 'ArrowRight' || e.key === 'ArrowDown'
            ? 1
            : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
              ? -1
              : 0;
        if (!dir) return;
        e.preventDefault();
        e.stopPropagation();
        const group = e.currentTarget;
        const i = LOOKS.indexOf(look);
        void chooseOrbLook(LOOKS[(i + dir + LOOKS.length) % LOOKS.length]!);
        requestAnimationFrame(() => group.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
      }}
    >
      {LOOKS.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={look === v}
          tabIndex={look === v ? 0 : -1}
          onClick={() => void chooseOrbLook(v)}
        >
          <img className="fd-orb-vignette" src={ORB_VIGNETTES[v]} alt="" width={32} height={32} />
          <span>{t(`orb.look.${v}`)}</span>
        </button>
      ))}
    </div>
  );
}
