// BAS-01 §2 (demande 4) : bouton rapide « Thème sombre ». Il s'ajoute au choix Clair / Sombre / Système du menu du
// compte et de Profil, et passe par la même fonction (chooseTheme) : une seule source, useTheme().
import { Moon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppDark } from '../lib/orbLook';
import { chooseTheme } from './ThemeSwitcher';

/** Allumé = thème affiché sombre (« Système » compris) ; un clic choisit l'inverse explicite. */
function useQuickTheme() {
  const dark = useAppDark();
  return { dark, toggle: () => void chooseTheme(dark ? 'light' : 'dark') };
}

/**
 * Barre latérale : dernière entrée de la navigation utilitaire. Interrupteur natif (case role="switch" dans le libellé
 * de l'entrée, comme fd-switch) : anneau extérieur sur la piste au focus clavier, Espace bascule.
 */
export function NavThemeSwitch({ rail }: { rail: boolean }) {
  const { t } = useTranslation();
  const { dark, toggle } = useQuickTheme();
  return (
    <label className="fd-nav__item nav-theme" data-tip={rail ? t('theme.quick') : undefined}>
      <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
      <span className="fd-nav__label">{t('theme.quick')}</span>
      <input type="checkbox" role="switch" className="nav-theme__sw" checked={dark} onChange={toggle} />
    </label>
  );
}

/** En-tête de l'éditeur : bouton bascule (aria-pressed), à gauche d'Annuler. */
export function EditorThemeButton({ disabled = false }: { disabled?: boolean }) {
  const { t } = useTranslation();
  const { dark, toggle } = useQuickTheme();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm btn-icon ed-theme"
      // Squelette de chargement : désactivé comme les autres actions de la barre
      disabled={disabled}
      aria-pressed={dark}
      aria-label={t('theme.quick')}
      data-tip={t('theme.quick')}
      onClick={toggle}
    >
      <Moon aria-hidden="true" />
    </button>
  );
}
