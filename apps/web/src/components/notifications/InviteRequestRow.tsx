import { MailQuestion } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatRelativeShort } from '../../lib/format';
import { resendInvitation } from '../../lib/invitations';
import { useToast } from '../Toast';
import type { NotificationItem } from './useNotifications';

/**
 * INVITE-01 §3 : « {adresse masquée} demande une nouvelle invitation à {Espace} », avec « Renvoyer
 * l'invitation » (même rôle, nouveau lien). Une demande close (renvoi fait) n'a plus de bouton.
 */
export function InviteRequestRow({ item: x, onDone }: { item: NotificationItem; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const d = x.data ?? {};
  async function resend() {
    if (!d.token) return;
    setBusy(true);
    const r = await resendInvitation(d.token);
    setBusy(false);
    if (r.ok) {
      setDone(true);
      toast(t('notifications.inviteResent'));
      onDone();
    } else toast(t(r.reason === 'limit' ? 'notifications.inviteResendLimit' : 'members.resendFailed'));
  }
  return (
    <li className={x.read_at ? undefined : 'unread'}>
      <span className="nb-avatar nb-avatar--alert" aria-hidden="true">
        <MailQuestion />
      </span>
      <span className="nb-text">
        {t('notifications.k_invite_request', { email: d.email ?? '', workspace: d.workspace ?? '' })}
        {!x.read_at && !done && d.token && (
          <span className="nb-actions">
            <button
              type="button"
              className="fd-btn fd-btn--primary fd-btn--sm"
              disabled={busy}
              onClick={() => void resend()}
            >
              {t('notifications.resendInvite')}
            </button>
          </span>
        )}
        <small>
          <MailQuestion aria-hidden="true" />
          {formatRelativeShort(x.created_at)}
        </small>
      </span>
      <span className={x.read_at ? undefined : 'nb-dot'}>
        {!x.read_at && <span className="sr-only">{t('notifications.unread')}</span>}
      </span>
    </li>
  );
}
