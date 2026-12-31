import { Check, Copy, Mail, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Role } from '@flowdsiml/core';
import type { Tables, WorkspaceRole } from '@flowdsiml/supabase-types';
import { formatDate } from '../../../lib/format';
import { StatusBadge } from '@flowdsiml/ui';
import { Menu, type MenuItem } from '../../../components/Menu';
import { inviteAdminState, isTomorrow, resendWait, STATE_TONE } from './inviteState';

const day = (iso: string) => formatDate(iso, { day: 'numeric', month: 'short' });
/** Suite d'une ligne : sans majuscule. */
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const hour = (iso: string) => formatDate(iso, { hour: '2-digit', minute: '2-digit' });

/**
 * INVITE-01 §7 : ligne d'une invitation en attente. « En attente » et l'état en clair sous le nom (l'adresse
 * n'est que dans la colonne E-mail ; sous 768 px, c'est elle qui remplace « En attente »), pastille d'état,
 * « Renvoyer » sur la ligne quand un renvoi est demandé, menu ⋯ dans l'ordre de la spec.
 */
export function InviteRow({
  i,
  requestedAt,
  highlight = false,
  faded = false,
  roles,
  canEditRole,
  onResend,
  onRole,
  onCopy,
  onRemove,
}: {
  i: Tables<'invitations'>;
  requestedAt: string | null;
  /** Ouverte depuis le lien « Renvoyer l'invitation » du résumé par e-mail. */
  highlight?: boolean;
  /** La surbrillance s'efface au bout de 2 s. */
  faded?: boolean;
  roles: Role[];
  canEditRole: boolean;
  onResend: () => void;
  onRole: (role: WorkspaceRole) => void;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const state = inviteAdminState(i, requestedAt);
  // « Adresse refusée » n'est pas encore distinguée par l'Edge Function : raison générique
  const failure = i.send_error === 'unavailable' ? 'unavailable' : 'failed';
  const long = state === 'not_sent' ? t(`members.inv.long.${failure}`) : undefined;
  const wait = resendWait(i);
  const detail =
    state === 'requested'
      ? t(isToday(requestedAt) ? 'members.inv.requestedToday' : 'members.inv.requestedOn', {
          date: day(requestedAt!),
          time: hour(requestedAt!),
        })
      : state === 'expired'
        ? t('members.inv.expiredSince', { date: day(i.expires_at) })
        : state === 'not_sent'
          ? // Une seule ligne : raison courte ; la phrase complète est sur la pastille (title, aria-description)
            `${t(`members.inv.short.${failure}`)} · ${day(i.resent_at ?? i.created_at)}`
          : state === 'soon' && isTomorrow(i.expires_at)
            ? t('members.inv.expiresTomorrow')
            : t('members.inv.expiresOn', { date: day(i.expires_at) });
  const resendItem: MenuItem = {
    label: t('members.resend'),
    icon: <Mail />,
    // §7.3 : toujours visible ; une fois par heure, avec l'heure du prochain renvoi
    disabled: !!wait,
    hint: wait ? t('members.inv.resendWait', { at: hour(wait.at), next: hour(wait.next) }) : undefined,
    onSelect: onResend,
  };
  const items: Array<MenuItem | 'separator'> = [
    resendItem,
    ...(canEditRole
      ? [...roles]
          .reverse()
          .filter((r) => r !== 'owner')
          .map((r) => ({
            label: t(`roles.${r}`),
            group: t('members.changeRole'),
            icon: i.role === r ? <Check /> : <span />,
            current: i.role === r,
            radio: true,
            onSelect: () => (i.role === r ? undefined : onRole(r as WorkspaceRole)),
          }))
      : []),
    { label: t('members.copyInviteLink'), icon: <Copy />, onSelect: onCopy },
    'separator',
    // « Révoquer » est réservé aux clés d'accès ; les points annoncent la confirmation
    { label: t('members.removeInvite'), icon: <Trash2 />, danger: true, onSelect: onRemove },
  ];
  return (
    <tr data-invite={i.id} className={highlight ? `st-inv-highlight${faded ? ' is-faded' : ''}` : undefined}>
      <td>
        <span className="stg-who">
          <span className="avatar st-pending-av" aria-hidden="true">
            {i.email.slice(0, 1).toUpperCase()}
          </span>
          {/* Exempt : adresse et détail, deux lignes d'un même texte (typographie, pas un écart de blocs) */}
          <span className="st-invite-who" data-gap-exempt="">
            <span className="stg-who__name stg-muted st-inv-pending">
              {/* Revue L5-01 : « En attente · Depuis le 22 nov. » se contredisait avec « Expirée » */}
              {t(state === 'expired' ? 'members.inv.expiredTitle' : 'members.inv.pending')}
            </span>
            <span className="stg-who__name st-inv-mail" title={i.email}>
              {i.email}
            </span>
            {state === 'not_sent' ? (
              // Sous 768 px, la raison seule ; la date passe dans l'infobulle avec la phrase complète
              <span
                className="stg-table__sub"
                title={`${t(`roles.${i.role}`)} · ${long} ${t('members.inv.onDate', { date: formatDate(i.resent_at ?? i.created_at, { day: 'numeric', month: 'long' }) })}`}
              >
                <span className="st-m-role">
                  {t(`roles.${i.role}`)} · {lower(t(`members.inv.short.${failure}`))}
                </span>
                <span className="st-d-detail">{t(`members.inv.short.${failure}`)}</span>
                <span className="st-inv-date"> · {day(i.resent_at ?? i.created_at)}</span>
              </span>
            ) : (
              <span className="stg-table__sub" title={`${t(`roles.${i.role}`)} · ${lower(detail)}`}>
                {/* AD-04 : sous 768 px, « Lecteur · expire le 5 janv. » ; au-dessus, le rôle a sa colonne */}
                <span className="st-m-role">
                  {t(`roles.${i.role}`)} · {lower(detail)}
                </span>
                <span className="st-d-detail">{detail}</span>
              </span>
            )}
          </span>
        </span>
      </td>
      <td className="stg-table__m-hide">
        <span className="stg-muted">{i.email}</span>
      </td>
      <td className="stg-table__m-hide">{t(`roles.${i.role}`)}</td>
      <td>
        <StatusBadge tone={STATE_TONE[state]} title={long} aria-description={long}>
          {t(`members.inv.state.${state}`)}
        </StatusBadge>
      </td>
      <td className="stg-table__act">
        <span className="st-inv-acts">
          {state === 'requested' && (
            <button
              type="button"
              className="fd-btn fd-btn--secondary fd-btn--sm stg-table__m-hide"
              aria-disabled={wait ? true : undefined}
              onClick={() => (wait ? undefined : onResend())}
            >
              {t('members.inv.resendShort')}
            </button>
          )}
          <Menu label={t('members.actionsFor', { name: i.email })} items={items} />
        </span>
      </td>
    </tr>
  );
}

function isToday(iso: string | null): boolean {
  return !!iso && new Date(iso).toDateString() === new Date().toDateString();
}
