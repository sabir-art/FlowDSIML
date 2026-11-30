import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts.css';
import '@flowdsiml/ui/base.css';
import '@flowdsiml/ui/controls.css';
import '@flowdsiml/ui/navigation.css';
import '@flowdsiml/ui/popover.css';
import '@flowdsiml/ui/modal.css';
import '@flowdsiml/ui/password.css';
import './i18n';
import { applyTheme, getTheme } from './lib/theme';
import { installDialogFocusLoop } from './lib/dialogFocus';
import { installTooltips } from '@flowdsiml/ui/tooltip';
import { installTabGlide } from './lib/tabGlide';
import { installPillGlide } from './lib/pillGlide';
import { App } from './App';

applyTheme(getTheme());
installDialogFocusLoop();
installTooltips();
installTabGlide();
installPillGlide();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
