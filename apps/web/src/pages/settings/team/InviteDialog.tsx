import { CopyField } from '../../../components/CopyField';
import { CircleAlert, CircleCheck, Info, MailCheck, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { type Role } from '@flowdsiml/core';
import type { WorkspaceRole } from '@flowdsiml/supabase-types';
import { supabase } from '../../../lib/supabase';
import { check, useAction } from '../../../lib/useAction';
import { useAuth } from '../../../auth/AuthProvider';
import { useWorkspace } from '../../../workspace/WorkspaceProvider';
import { Alert, Button, Modal, Select } from '@flowdsiml/ui';
import { EmailChips, isEmail, splitEmails } from '../../../components/EmailChips';
import { RolesInfo } from './RolesInfo';

import { delivered, inviteUrl, sendInvitations, type SendStatus } from './invites';

/**
 * Modale « Inviter des membres » (PRM-04). Retour client du 21/11 (emails-notifications-invitations.md
 * §4) : plus de case « Envoyer l'invitation par e-mail », l'e-mail part toujours (invite-email : Brevo,
 * ou repli Supabase). La confirmation reste dans la modale : pour chaque adresse, son état et
 * « Copier le lien » (pour qui préfère l'envoyer par Teams ou Slack). Envoi en échec, budget du jour
 * ou plafond horaire atteint : c'est écrit, et le lien reste à copier.
 */
export function InviteDialog({
  roles,
  limit,
  onClose,
  onDone,
}: {
  roles: Role[];
  limit: number | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { current } = useWorkspace();
  const [emails, setEmails] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('editor');
  const [err, setErr] = useState<string | null>(null);
  const [results, setResults] = useState<Array<{ email: string; url: string; status: SendStatus }>>([]);
  const [quota, setQuota] = useState<{ left: number; next_at: string | null } | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => {
    void supabase
      .rpc('invite_quota', { p_workspace: current!.id })
      .then(({ data }) => setQuota(data as { left: number; next_at: string | null } | null));
  }, [current]);
  const limited = !!quota && quota.left <= 0;
  const nextAt = quota?.next_at
    ? new Date(quota.next_at).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
    : '';
  // Le texte en cours compte aussi : rien de tapé n'est perdu à l'envoi
  const list = [...new Set([...emails, ...splitEmails(draft)])];
  async function submit(e: FormEvent) {
    e.preventDefault();
    const invalid = list.filter((x) => !isEmail(x));
    if (!list.length || invalid.length) {
      setErr(
        list.length ? t('members.invalidEmails', { list: invalid.join(', ') }) : t('validation.required'),
      );
      document.getElementById('inv-email')?.focus();
      return;
    }
    setErr(null);
    const rows = await run(async () =>
      check(
        await supabase
          .from('invitations')
          .insert(
            list.map((addr) => ({ workspace_id: current!.id, email: addr, role, invited_by: user!.id })),
          )
          .select(),
      ),
    );
    if (!rows) return;
    // Plafond horaire atteint : rien ne part, les liens restent à copier
    const status: Record<string, SendStatus> = limited
      ? Object.fromEntries(rows.map((r) => [r.id, 'rate_limit' as SendStatus]))
      : await sendInvitations(rows.map((r) => r.id));
    onDone();
    setResults(rows.map((r) => ({ email: r.email, url: inviteUrl(r.token), status: status[r.id]! })));
  }

  const undelivered = results.filter((r) => !delivered(r.status));
  const statusText = (s: SendStatus) =>
    delivered(s)
      ? t('members.inviteStatus.sent')
      : s === 'rate_limit'
        ? t('members.inviteStatus.rateLimit')
        : s === 'budget'
          ? t('members.inviteStatus.budget')
          : t('members.inviteStatus.failed');

  const sent = results.length > 0;
  return (
    <Modal
      open
      onClose={onClose}
      icon={sent ? <MailCheck /> : <UserPlus />}
      title={sent ? t('members.sentTitle') : t('members.inviteMany')}
      closeLabel={t('common.close')}
      className="st-invite"
      footer={
        sent ? (
          <Button variant="primary" onClick={onClose}>
            {t('members.done')}
          </Button>
        ) : (
          <>
            <Button onClick={onClose}>{t('common.cancel')}</Button>
            <Button variant="primary" type="submit" form="inv-form" aria-disabled={busy || undefined}>
              {list.length ? t('members.sendN', { count: list.length }) : t('members.sendNone')}
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <>
          {undelivered.length ? (
            <div className="fd-alert fd-alert--warning" role="alert">
              <Info aria-hidden="true" />
              <div className="fd-alert__body">
                {undelivered.every((r) => r.status === 'rate_limit')
                  ? t('members.rateLimit', { time: nextAt })
                  : t('members.emailFailed')}
              </div>
            </div>
          ) : (
            <p role="status">{t('members.sentBody', { count: results.length })}</p>
          )}
          {/* Retours client du 24/11 §4 : une rangée par adresse, puis son lien dans un CopyField */}
          <ul className="inv-results">
            {results.map((r, n) => (
              <li key={r.url}>
                <div className="inv-results__row">
                  <b className="inv-results__email">{r.email}</b>
                  <span className={`inv-results__status${delivered(r.status) ? ' is-sent' : ' is-failed'}`}>
                    {delivered(r.status) ? <CircleCheck aria-hidden="true" /> : <Info aria-hidden="true" />}
                    {statusText(r.status)}
                  </span>
                </div>
                <CopyField
                  id={`inv-link-${n}`}
                  label={t('members.inviteLinkFor', { email: r.email })}
                  value={r.url}
                  copyLabel={t('members.copyLinkFor', { email: r.email })}
                  copiedText={t('members.linkCopiedShort')}
                />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <form id="inv-form" className="st-invite__form" onSubmit={submit} noValidate>
          {error && <Alert kind="error">{error}</Alert>}
          <div className="fd-modal__field">
            <label htmlFor="inv-email">{t('members.emails')}</label>
            <EmailChips
              id="inv-email"
              autoFocus
              values={emails}
              draft={draft}
              onChange={(v) => {
                setEmails(v);
                setErr(null);
              }}
              onDraft={(v) => {
                setDraft(v);
                setErr(null);
              }}
              placeholder={t('members.emailsPlaceholder')}
              invalid={!!err}
              describedBy={err ? 'inv-email-error' : undefined}
            />
            {err && (
              <span className="stg-error" id="inv-email-error">
                <CircleAlert size={16} aria-hidden="true" />
                {err}
              </span>
            )}
          </div>
          <div className="fd-modal__field">
            <span className="fd-modal__label">
              <label htmlFor="inv-role">{t('members.role')}</label>
              <RolesInfo />
            </span>
            <Select
              id="inv-role"
              value={role}
              onChange={(e) => setRole(e.target.value as WorkspaceRole)}
              options={(['viewer', 'editor', 'admin'] as Role[])
                .filter((r) => roles.includes(r))
                .map((r) => ({ value: r, label: t(`roles.${r}`), description: t(`members.roleHelp.${r}`) }))}
            />
          </div>
          {limited && (
            <p className="stg-help" id="inv-limit">
              {t('members.rateLimit', { time: nextAt })}
            </p>
          )}
          {/* Pas de vocabulaire d'abonnement ; rien sans limite de membres */}
          {list.length > 0 && limit !== null && (
            <p className="stg-help st-seats">{t('members.membersMore', { count: list.length, limit })}</p>
          )}
        </form>
      )}
    </Modal>
  );
}
