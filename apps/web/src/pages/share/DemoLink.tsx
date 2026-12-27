/**
 * Partager › Lien : le lien de la démo (SH-01, docs/ux/propositions/publier-partager). L'adresse, puis « Copier le
 * lien » en bouton principal, suivi de l'envoi en boutons icône (e-mail, message, QR code).
 */
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, ExternalLink, Mail, MessageSquareText, QrCode } from 'lucide-react';
import { useCopied } from '../../components/useCopied';
import { shortUrl } from '../../lib/embed';
import { downloadQrPng } from '../../lib/qrPng';

/** Bouton « Copier le lien » : il reçoit le focus à l'ouverture qui suit une publication. */
export const COPY_LINK_ID = 'sh-copy';

export function DemoLink({
  title,
  url,
  published,
  invite,
}: {
  title: string;
  url: string;
  published: boolean;
  /** Accès « Sur invitation » : le lien seul n'ouvre rien, l'envoi est grisé avec la raison. */
  invite: boolean;
}) {
  const { t } = useTranslation();
  const field = useRef<HTMLInputElement>(null);
  const [linkCopied, copyLink] = useCopied();
  const [msgCopied, copyMsg] = useCopied();
  // Planche 2 : envoi impossible (démo non publiée, ou accès « Sur invitation ») : raison dans l'infobulle
  const canSend = published && !invite;
  const off = canSend ? undefined : published ? t('share.inviteNoSend') : t('share.publishToSend');
  const copy = async () => {
    // Presse-papiers refusé : le lien reste sélectionné, prêt pour Ctrl + C, et rien n'est annoncé
    if (!(await copyLink(url))) field.current?.select();
  };
  /** « Envoyer par message » : partage du système s'il existe, sinon message prêt à envoyer copié. */
  const sendMessage = async () => {
    const text = t('share.messageText', { title, url });
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title, text });
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    await copyMsg(text);
  };
  return (
    <div className="shl-sec">
      <label className="shl-label" htmlFor="sh-pub">
        {t('share.demoLink')}
      </label>
      <div className="shl-all">
        <div className="shl-link">
          <input
            id="sh-pub"
            ref={field}
            className="input shl-url"
            readOnly
            disabled={!published}
            // SH-02 : raccourci à l'écran ; entier dans l'infobulle, le nom accessible et la copie (Ctrl + C compris)
            value={shortUrl(url)}
            aria-label={t('share.demoLinkFull', { url })}
            data-tip={url}
            onClick={(e) => e.currentTarget.select()}
            onCopy={(e) => {
              e.preventDefault();
              e.clipboardData.setData('text/plain', url);
            }}
          />
          {published ? (
            <a
              className="fd-btn fd-btn--icon"
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-label={t('share.openLink')}
            >
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              className="fd-btn fd-btn--icon"
              aria-disabled="true"
              aria-label={t('share.openLink')}
              data-tip={t('share.publishToSend')}
            >
              <ExternalLink size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="shl-acts">
          <button
            type="button"
            id={COPY_LINK_ID}
            className="fd-btn fd-btn--primary"
            aria-disabled={published ? undefined : 'true'}
            data-tip={published ? undefined : t('share.publishToSend')}
            onClick={() => published && void copy()}
          >
            {linkCopied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {t('share.copyLink')}
          </button>
          <div className="shl-send" role="group" aria-label={t('share.elsewhere')}>
            {canSend ? (
              <a
                className="fd-btn fd-btn--icon"
                href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`}
                aria-label={t('share.byEmail')}
              >
                <Mail size={16} aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                className="fd-btn fd-btn--icon"
                aria-disabled="true"
                aria-label={t('share.byEmail')}
                data-tip={off}
              >
                <Mail size={16} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="fd-btn fd-btn--icon"
              aria-label={t('share.byMessage')}
              data-tip={off}
              aria-disabled={canSend ? undefined : 'true'}
              onClick={() => canSend && void sendMessage()}
            >
              {msgCopied ? (
                <Check size={16} aria-hidden="true" />
              ) : (
                <MessageSquareText size={16} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="fd-btn fd-btn--icon"
              aria-label={t('share.qrDownload')}
              data-tip={off}
              aria-disabled={canSend ? undefined : 'true'}
              onClick={() => canSend && void downloadQrPng(url, `${t('share.qrFile')}.png`)}
            >
              <QrCode size={16} aria-hidden="true" />
            </button>
          </div>
          {/* Confirmation sur place (pas de toast) : toujours présente, annoncée poliment */}
          <span className="shl-ok" role="status">
            {linkCopied || msgCopied ? t('common.copied') : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
