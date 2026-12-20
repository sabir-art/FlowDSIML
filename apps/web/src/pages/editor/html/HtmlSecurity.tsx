import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import { HTML_SECURITY_KEYS, type HtmlSecurityReport, htmlSecurityStatus, intlLocale } from '@flowdsiml/core';
import type { StepRow } from '../types';

/** Rapport enregistré par le serveur (steps.html_meta.security), ou null pour une page plus ancienne. */
export function stepSecurity(step: Pick<StepRow, 'html_meta'>): HtmlSecurityReport | null {
  const s = (step.html_meta as { security?: HtmlSecurityReport } | null)?.security;
  return s && typeof s === 'object' ? s : null;
}

/**
 * D16 : les scripts et les actions au clic de la page sont rejoués (page vivante) : ils ne comptent plus parmi les
 * éléments retirés. Le rapport du serveur les compte encore (copie fixe du canevas) ; ils sont mis de côté ici.
 */
const REPLAYED = new Set(['scripts', 'handlers']);
const TREATED_KEYS = HTML_SECURITY_KEYS.filter((k) => !REPLAYED.has(k));

/** Statut de la page, D16 : sans les scripts ni les actions au clic (rejoués, plus retirés). */
export function pageSecurityStatus(r: HtmlSecurityReport) {
  return htmlSecurityStatus({ ...r, scripts: 0, handlers: 0 });
}

/** Scripts rejoués par l'enregistrement vivant de l'étape (steps.html_meta.live.scripts), ou null. */
function replayedScripts(step: Pick<StepRow, 'html_meta' | 'html_live_path'>): number | null {
  if (!step.html_live_path) return null;
  const list = (step.html_meta as { live?: { scripts?: unknown[] } } | null)?.live?.scripts;
  return Array.isArray(list) ? list.length : 0;
}

/**
 * L49 §3 : section « Sécurité de la page » de l'outil Étape (page HTML). Statut écrit (point de 8 px,
 * jamais la couleur seule), une phrase, puis « Détail » qui déplie les compteurs du serveur.
 */
export function HtmlSecurity({ step, replay = true }: { step: StepRow; replay?: boolean }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const r = stepSecurity(step);
  const status = r && pageSecurityStatus(r);
  const replayed = replay ? replayedScripts(step) : null;
  return (
    <div className="sec hsec" role="group" aria-labelledby={`${id}-t`}>
      <div className="sec-title" id={`${id}-t`}>
        {t('htmlSecurity.title')}
      </div>
      {!r || !status ? (
        <p className="help">{t('htmlSecurity.notAnalyzed')}</p>
      ) : (
        <>
          <p className="hsec-status">
            <span className={`hsec-dot is-${status}`} aria-hidden="true" />
            <strong>{t(`htmlSecurity.${status}`)}</strong>
            <button
              type="button"
              className="link-button"
              aria-expanded={open}
              aria-controls={`${id}-d`}
              onClick={() => setOpen((o) => !o)}
            >
              {t('htmlSecurity.detail')}
            </button>
          </p>
          <p className="help">
            {t(status === 'removed' ? 'htmlSecurity.removedBody' : 'htmlSecurity.safeBody')}
          </p>
          <ul id={`${id}-d`} className="hsec-list" aria-label={t('htmlSecurity.group')} hidden={!open}>
            {/* D16 : ligne neutre, sans nombre en regard ni alerte */}
            {replayed !== null && (
              <li className="hsec-neutral">
                <span>{t('htmlSecurity.replayed', { count: replayed })}</span>
              </li>
            )}
            {TREATED_KEYS.filter((k) => k !== 'other' || (r.other ?? 0) > 0).map((k) => (
              <li key={k}>
                <span>{t(`htmlSecurity.c.${k}`, { count: r[k] ?? 0 })}</span>
                <span className="hsec-n">{r[k] ?? 0}</span>
              </li>
            ))}
            {/* L49 §4.1 : Google Safe Browsing (ligne toujours affichée, même à 0) */}
            {r.safeBrowsing === 'unavailable' ? (
              <li className="hsec-gsb-off">
                <span>
                  <CircleAlert size={16} aria-hidden="true" /> {t('htmlSecurity.gsbUnavailable')}
                  {r.analyzedAt && (
                    <span className="hsec-when">
                      {t('htmlSecurity.gsbLast', {
                        date: new Date(r.analyzedAt).toLocaleString(intlLocale(i18n.language), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }),
                      })}
                    </span>
                  )}
                </span>
              </li>
            ) : (
              r.safeBrowsing === 'ok' && (
                <li>
                  <span>{t('htmlSecurity.dangerous', { count: r.dangerousLinks ?? 0 })}</span>
                  <span className="hsec-n">{r.dangerousLinks ?? 0}</span>
                </li>
              )
            )}
          </ul>
          {open && r.safeBrowsing === 'ok' && <p className="hsec-note">{t('htmlSecurity.gsbNote')}</p>}
        </>
      )}
    </div>
  );
}
