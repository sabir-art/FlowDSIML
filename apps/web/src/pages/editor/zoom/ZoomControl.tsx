import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { endCheck, Menu } from '../../../components/Menu';
import { unit } from '../../../lib/format';
import { ZOOM_LEVELS, type ZoomLevel } from './zoomMath';
import type { PercentStore } from './useCanvasZoom';
import './zoom.css';

/**
 * VIDEO-ZOOM-01 §5 : `[−] [Ajuster · 74 % ▾] [+]` à droite du fil d'Ariane du canevas. Le bouton dit toujours le
 * pourcentage réel ; chaque changement est annoncé poliment (« Zoom 150 % »).
 */
export function ZoomControl({
  zoom: { level, percent: store, setLevel: onLevel, change: onStep },
}: {
  zoom: {
    level: ZoomLevel;
    percent: PercentStore;
    setLevel: (l: ZoomLevel) => void;
    change: (dir: 1 | -1) => void;
  };
}) {
  const { t } = useTranslation();
  const percent = useSyncExternalStore(store.subscribe, store.get);
  // Niveau chiffré : le niveau lui-même (le pourcentage mesuré suit au rendu suivant) ; Ajuster : le pourcentage réel
  const pct = unit(level === 'fit' ? percent : level, '%');
  const shown = level === 'fit' ? t('editor.zoomCtl.fitValue', { pct }) : pct;
  const said = level === 'fit' ? t('editor.zoomCtl.fitSaid', { pct }) : pct;
  // Annonce après un changement de niveau, pas au premier affichage ni au redimensionnement
  const [news, setNews] = useState('');
  const last = useRef(level);
  useEffect(() => {
    if (last.current === level) return;
    last.current = level;
    setNews(t('editor.zoomCtl.said', { value: said }));
  }, [level, said, t]);

  return (
    <div className="cz" role="group" aria-label={t('editor.zoom')}>
      <button
        type="button"
        className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm cz-btn"
        aria-label={t('editor.zoomCtl.out')}
        title={`${t('editor.zoomCtl.out')} (Ctrl −)`}
        aria-keyshortcuts="Control+Minus Meta+Minus"
        onClick={() => onStep(-1)}
      >
        <Minus aria-hidden="true" />
      </button>
      <Menu
        label={t('editor.zoomCtl.label', { value: said })}
        // Nom du bouton : « Zoom : Ajuster, 74 % » ; le texte visible est « Ajuster · 74 % »
        custom={{
          className: 'fd-btn fd-btn--sm cz-menu',
          content: (
            <>
              <span aria-hidden="true">{shown}</span>
              <span className="sr-only">{t('editor.zoomCtl.label', { value: said })}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </>
          ),
        }}
        items={[
          {
            label: t('editor.zoomFit'),
            onSelect: () => onLevel('fit'),
            radio: true,
            current: level === 'fit',
            end: endCheck(level === 'fit'),
          },
          ...ZOOM_LEVELS.map((l) => ({
            label: unit(l, '%'),
            onSelect: () => onLevel(l),
            radio: true,
            current: level === l,
            end: endCheck(level === l),
          })),
        ]}
      />
      <button
        type="button"
        className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm cz-btn"
        aria-label={t('editor.zoomCtl.in')}
        title={`${t('editor.zoomCtl.in')} (Ctrl +)`}
        aria-keyshortcuts="Control+Plus Meta+Plus"
        onClick={() => onStep(1)}
      >
        <Plus aria-hidden="true" />
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {news}
      </span>
    </div>
  );
}
