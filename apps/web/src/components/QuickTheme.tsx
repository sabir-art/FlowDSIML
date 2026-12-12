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

/** Barre latérale : dernière entrée de la navigation utilitaire, interrupteur (role="switch"). */
export function NavThemeSwitch({ rail }: { rail: boolean }) {
  const { t } = useTranslation();
  const { dark, toggle } = useQuickTheme();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      className="fd-nav__item nav-theme"
      data-tip={rail ? t('theme.quick') : undefined}
      onClick={toggle}
    >
      <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
      <span className="fd-nav__label">{t('theme.quick')}</span>
      <span className="nav-theme__sw" aria-hidden="true" />
    </button>
  );
}

/** En-tête de l'éditeur : bouton bascule (aria-pressed), à gauche d'Annuler. */
export function EditorThemeButton() {
  const { t } = useTranslation();
  const { dark, toggle } = useQuickTheme();
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm btn-icon ed-theme"
      aria-pressed={dark}
      aria-label={t('theme.quick')}
      data-tip={t('theme.quick')}
      onClick={toggle}
    >
      <Moon aria-hidden="true" />
    </button>
  );
}
