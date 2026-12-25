import { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CircleAlert, Info } from 'lucide-react';
import { getPortal, usePopover } from '@flowdsiml/ui';
import type { LiveCheck } from './liveCheck';

/**
 * r076 (spec ext-038-retours §r076, captures r076-editeur-*) : bande d'information au-dessus du cadre de l'étape,
 * quand le lecteur montrera la copie fixe. Trois textes (spec vivant-repli §7 et §8) : contenu masqué, page qui
 * demande une connexion, page qui ne fonctionne pas hors de son site ; dessous, la raison quand elle est connue. Éditeur seulement, jamais le
 * lecteur public. Elle ne se ferme pas ; « Pourquoi ? » ouvre l'explication.
 */
export function LiveFixedBand({ why }: { why: Pick<LiveCheck, 'masked' | 'login' | 'data'> }) {
  // Une seule bande : un contenu masqué passe avant le reste (spec §8)
  const key = why.masked ? 'Masked' : why.login ? '' : 'Site';
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback((focus: boolean) => {
    setOpen(false);
    if (focus) btn.current?.focus();
  }, []);
  const place = usePopover(open, btn, pop, close, 'bottom-end');
  return (
    <div className="html-fixed-band" role="status">
      <CircleAlert className="html-fixed-band__icon" aria-hidden="true" />
      <div className="html-fixed-band__text">
        <p>{t(`editor.html.fixedBand${key}`)}</p>
        {key === 'Site' && why.data && (
          <p className="html-fixed-band__reason">{t('editor.html.fixedReasonData')}</p>
        )}
      </div>
      <button
        ref={btn}
        type="button"
        className="html-fixed-band__why"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {t('editor.html.fixedWhy')}
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            id={id}
            role="dialog"
            aria-label={t('editor.html.fixedWhyTitle')}
            className="fd-pop html-fixed-pop"
            style={place.style}
            data-ready={place.ready ? '' : undefined}
          >
            <p>{t(`editor.html.fixedWhyBody${key}`)}</p>
          </div>,
          getPortal(btn.current),
        )}
    </div>
  );
}

/**
 * Specs vivant-cadres §1 et vivant-video §5 : cadres de la page vivante remplacés par un encart, contenus non affichés
 * ou vidéos à lire. Lignes neutres (la démo fonctionne), sans l'adresse du site ; rien si le nombre est nul.
 */
export function LiveNotesBand({ count, kind }: { count: number; kind: 'externalNotes' | 'videoNotes' }) {
  const { t } = useTranslation();
  if (count < 1) return null;
  return (
    <div className="html-fixed-band is-neutral" role="status">
      <Info className="html-fixed-band__icon" aria-hidden="true" />
      <p className="html-fixed-band__text">{t(`editor.html.${kind}`, { count })}</p>
    </div>
  );
}
