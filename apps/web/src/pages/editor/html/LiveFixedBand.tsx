import { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trans, useTranslation } from 'react-i18next';
import { CircleAlert, Info } from 'lucide-react';
import { getPortal, usePopover } from '@flowdsiml/ui';
import type { LiveCheck } from './liveCheck';

/**
 * r076 (spec ext-038-retours §r076, captures r076-editeur-*) : bande d'information au-dessus du cadre de l'étape,
 * quand le lecteur montrera la copie fixe. Quatre textes (spec vivant-repli §7 à §9) : contenu masqué, ici ou sur une autre page, page qui
 * demande une connexion, page qui ne fonctionne pas hors de son site ; dessous, la raison quand elle est connue. Éditeur seulement, jamais le
 * lecteur public. Elle ne se ferme pas ; « Pourquoi ? » ouvre l'explication.
 */
export function LiveFixedBand({
  why,
  other,
}: {
  why: Pick<LiveCheck, 'masked' | 'login' | 'data'>;
  /** §9 : le code de la page contient un texte masqué sur une autre page (son nom, et de quoi l'ouvrir). */
  other?: { title: string | undefined; open: () => void };
}) {
  // Une seule bande : un contenu masqué ici, puis sur une autre page, passent avant le reste (specs §8 et §9)
  const key = why.masked ? 'Masked' : other ? 'Other' : why.login ? '' : 'Site';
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
        <p>
          {key === 'Other' ? (
            other?.title ? (
              <Trans
                i18nKey="editor.html.fixedBandOther"
                values={{ page: other.title }}
                components={{ a: <button type="button" className="mk-link-inline" onClick={other.open} /> }}
              />
            ) : (
              t('editor.html.fixedBandOtherUnknown')
            )
          ) : (
            t(`editor.html.fixedBand${key}`)
          )}
        </p>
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
            <p>{t(`editor.html.fixedWhyBody${key === 'Other' ? 'Masked' : key}`)}</p>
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
