import { useTranslation } from 'react-i18next';
import { Copy, Mail } from 'lucide-react';
import { formatNumber } from '../../lib/format';
import { useToast } from '../../components/Toast';
import { MAIL_MAX, mailtoHref, parseRecipients } from './distribute';

// ===== E-mail (L16-07) =====

export interface MailState {
  to: string;
  toError: string | null;
  subject: string;
  body: string;
}

export function MailPanel({ m, set }: { m: MailState; set: (patch: Partial<MailState>) => void }) {
  const { t } = useTranslation();
  const id = 'dif-mail';
  const tooLong = m.body.length > MAIL_MAX;
  return (
    <>
      <p className="muted dif-intro">{t('distribute.mail.intro')}</p>
      <div className="dif-col">
        <div className="field">
          <label htmlFor={`${id}-to`}>
            {t('distribute.mail.to')} <span className="opt">{t('distribute.optional')}</span>
          </label>
          <input
            id={`${id}-to`}
            className="input"
            value={m.to}
            placeholder="prenom.nom@acme.example, …"
            aria-invalid={m.toError ? true : undefined}
            aria-describedby={`${id}-to-h${m.toError ? ` ${id}-to-e` : ''}`}
            onChange={(e) =>
              set({
                to: e.target.value,
                toError: m.toError && parseRecipients(e.target.value).invalid.length ? m.toError : null,
              })
            }
            onBlur={() => {
              const bad = parseRecipients(m.to).invalid[0];
              set({ toError: bad ? t('distribute.mail.invalid', { value: bad }) : null });
            }}
          />
          <span className="help" id={`${id}-to-h`}>
            {t('distribute.mail.toHelp')}
          </span>
          {m.toError && (
            <span className="help is-error" id={`${id}-to-e`}>
              {m.toError}
            </span>
          )}
        </div>
        <div className="field">
          <label htmlFor={`${id}-sub`}>{t('distribute.mail.subject')}</label>
          <input
            id={`${id}-sub`}
            className="input"
            value={m.subject}
            onChange={(e) => set({ subject: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-body`}>{t('distribute.mail.body')}</label>
          <textarea
            id={`${id}-body`}
            className="textarea"
            rows={8}
            value={m.body}
            aria-describedby={`${id}-n${tooLong ? ` ${id}-long` : ''}`}
            aria-invalid={tooLong || undefined}
            onChange={(e) => set({ body: e.target.value })}
          />
          <span className={`dif-count num${tooLong ? ' is-error' : ''}`} id={`${id}-n`}>
            {t('distribute.mail.count', { n: formatNumber(m.body.length), max: formatNumber(MAIL_MAX) })}
          </span>
          {tooLong && (
            <span className="help is-error" id={`${id}-long`}>
              {t('distribute.mail.tooLong')}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

/** Pied de l'e-mail : « Copier le texte » et un vrai lien mailto (désactivé si trop long ou adresse invalide). */
export function MailFoot({ m }: { m: MailState }) {
  const { t } = useTranslation();
  const toast = useToast();
  const rec = parseRecipients(m.to);
  const blocked = m.body.length > MAIL_MAX || rec.invalid.length > 0;
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() =>
          void navigator.clipboard.writeText(`${m.subject}\n\n${m.body}`).then(
            () => toast(t('distribute.mail.copied')),
            () => toast(t('distribute.copyFailed')),
          )
        }
      >
        <Copy aria-hidden="true" />
        <span>{t('distribute.mail.copy')}</span>
      </button>
      {blocked ? (
        <a className="btn btn-primary" role="link" aria-disabled="true">
          <Mail aria-hidden="true" />
          {t('distribute.mail.open')}
        </a>
      ) : (
        <a className="btn btn-primary" href={mailtoHref(rec.valid, m.subject, m.body)}>
          <Mail aria-hidden="true" />
          {t('distribute.mail.open')}
        </a>
      )}
    </>
  );
}
