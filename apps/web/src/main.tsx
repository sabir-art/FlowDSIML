import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts.css';
import '@flowdsiml/ui/base.css';
import '@flowdsiml/ui/controls.css';
import '@flowdsiml/ui/navigation.css';
import '@flowdsiml/ui/popover.css';
import '@flowdsiml/ui/modal.css';
import '@flowdsiml/ui/password.css';
import '@flowdsiml/ui/scrollx.css';
import './i18n';
import { applyTheme, getTheme } from './lib/theme';
import { APP_VERSION } from './lib/env';
import { installDialogFocusLoop } from './lib/dialogFocus';
import { installTooltips } from '@flowdsiml/ui/tooltip';
import { installTabGlide } from './lib/tabGlide';
import { installPillGlide } from './lib/pillGlide';
// Les trois feuilles « maquette » : importées ici une seule fois, avant l'app (même place qu'avant dans la feuille construite)
import './styles/maquette.css';
import './styles/maquette-ajouts.css';
import './styles/maquette-peau.css';
import { App } from './App';

applyTheme(getTheme());
// VER-01 §3 : la version sur <html data-version>, pour le support et les captures automatiques
document.documentElement.dataset.version = APP_VERSION || 'dev';
installDialogFocusLoop();
installTooltips();
installTabGlide();
installPillGlide();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
