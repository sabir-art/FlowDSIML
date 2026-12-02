import { formatDate } from '../../lib/format';
import { initials } from '../../lib/initials';
import { AvatarPhoto } from '../../components/AvatarPhoto';
import { useConfirm } from '../../components/ConfirmDialog';
import { Check, Copy, LogOut, Mail, Search, Star, Trash2, UserPlus, UserMinus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { assignableRoles, type Role } from '@flowdsiml/core';
import type { Tables, WorkspaceRole } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';
import { check, useAction } from '../../lib/useAction';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { Menu, type MenuItem } from '../../components/Menu';
import { SettingsShell } from './SettingsShell';
import { Alert, Button, EmptyState } from '@flowdsiml/ui';
import { TeamPreview } from '../../components/EmptyPreviews';
import { useToast } from '../../components/Toast';
export { initials };

import { delivered, inviteUrl, sendInvitations } from './team/invites';
import { RolesInfo } from './team/RolesInfo';
import { InviteDialog } from './team/InviteDialog';

interface MemberRow {
  user_id: string;
  email: string;
  full_name: string;
  role: WorkspaceRole;
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Paramètres › Membres (PRM-01), à l'identique de la maquette parametres.html. */
export function Members() {
  const { t } = useTranslation();
  const [dialog, ask] = useConfirm();
  const { user } = useAuth();
  const { current, can, reload: reloadWs } = useWorkspace();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invites, setInvites] = useState<Tables<'invitations'>[]>([]);
  const [usage, setUsage] = useState<{ limits: { members: number | null } } | null>(null);
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  // L26-01 : « Inviter » de la prise en main ouvre directement la création d'invitation
  const [inviting, setInviting] = useState(
    () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('invite') === '1',
  );
  const toast = useToast();
  const { error, run } = useAction();
  const ws = current!;
  const myRole = ws.role as Role;
  const canManage = can('members.manage');

  const load = useCallback(async () => {
    // Tout est chargé avant l'affichage : membres et invitations arrivent ensemble (pas de saut)
    const [m, u, i] = await Promise.all([
      supabase.rpc('list_members', { p_workspace: ws.id }),
      supabase.rpc('workspace_usage', { p_workspace: ws.id }),
      canManage
        ? supabase
            .from('invitations')
            .select('*')
            .eq('workspace_id', ws.id)
            .is('accepted_at', null)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as Tables<'invitations'>[] }),
    ]);
    const us = u.data as unknown as { limits: { members: number | null } } | null;
    setMembers((m.data ?? []) as MemberRow[]);
    setInvites(i.data ?? []);
    setUsage(us);
  }, [ws.id, canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const roles = assignableRoles(myRole);
  const soon = <span className="stg-soon">{t('shell.soon')}</span>;
  const needle = q.trim().toLowerCase();
  const match = (name: string, email: string) =>
    !needle || name.toLowerCase().includes(needle) || email.toLowerCase().includes(needle);

  // §11.8 : ⌘K (ou Ctrl K) place le focus dans la recherche
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const limit = usage?.limits?.members;

  async function remove(m: MemberRow) {
    const self = m.user_id === user?.id;
    const label = m.full_name || m.email;
    // PRM-05 : nombre de démos créées par ce membre (elles restent dans le workspace)
    const demos = self
      ? null
      : (
          await supabase
            .from('demos')
            .select('id', { count: 'exact', head: true })
            .eq('workspace_id', ws.id)
            .eq('created_by', m.user_id)
            .is('deleted_at', null)
        ).count;
    const first = (m.full_name || '').trim().split(/\s+/)[0] || m.email;
    if (
      !(await ask({
        title: self ? t('members.confirmLeave') : t('members.confirmRemove', { email: label }),
        body: self
          ? undefined
          : `${t('members.removeLoses', { name: first })} ${
              demos ? t('members.removeDemos', { count: demos }) : t('members.removeNoDemos')
            }`,
        confirmLabel: self ? t('members.leave') : t('members.removeMember'),
        danger: true,
      }))
    )
      return;
    void run(async () => {
      check(await supabase.from('members').delete().eq('workspace_id', ws.id).eq('user_id', m.user_id));
      if (self) await reloadWs();
      else await load();
    });
  }

  const shown = members.filter((m) => match(m.full_name, m.email));
  const shownInvites = canManage ? invites.filter((i) => match('', i.email)) : [];
  // Décision UX du 22/11 : le rôle change tout de suite, un toast le confirme (« Rôle de Bob Martin : Admin. »)
  const setRoleOf = (m: MemberRow, role: WorkspaceRole) =>
    void run(async () => {
      check(
        await supabase.from('members').update({ role }).eq('workspace_id', ws.id).eq('user_id', m.user_id),
      );
      toast(t('members.roleChanged', { name: m.full_name || m.email, role: t(`roles.${role}`) }));
      await load();
    });
  /** Rôle d'une invitation en attente : même geste que pour un membre, même toast. */
  const setInviteRole = (i: Tables<'invitations'>, role: WorkspaceRole) =>
    void run(async () => {
      check(await supabase.rpc('set_invitation_role', { p_invitation: i.id, p_role: role }));
      toast(t('members.roleChanged', { name: i.email, role: t(`roles.${role}`) }));
      await load();
    });

  return (
    <SettingsShell
      legacy={false}
      // SETTINGS-HDR-01 : la recherche de la page est dans l'en-tête, à gauche de « Inviter »
      search={
        <label className="stg-search">
          <span className="sr-only">{t('members.search')}</span>
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            placeholder={t('members.search')}
            aria-keyshortcuts="Control+K Meta+K"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd aria-hidden="true">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        </label>
      }
      actions={
        can('members.invite') ? (
          <Button variant="primary" icon={<UserPlus aria-hidden="true" />} onClick={() => setInviting(true)}>
            {t('members.inviteShort')}
          </Button>
        ) : undefined
      }
    >
      {dialog}
      <section className="stg-sec st-team" aria-labelledby="team-title">
        <div className="stg-sec__head">
          <div>
            <h2 id="team-title">{t('members.title')}</h2>
            <p>
              {limit === null || limit === undefined
                ? t('members.subUnlimited', { count: members.length })
                : t('members.subOf', { count: members.length, limit })}
            </p>
          </div>
        </div>
        {error && <Alert kind="error">{error}</Alert>}
        <p className="sr-only" role="status">
          {t('members.resultCount', { count: shown.length + shownInvites.length })}
        </p>
        <table className="stg-table">
          <caption className="sr-only">{t('members.tableCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('members.colName')}</th>
              <th scope="col" className="stg-table__m-hide">
                {t('members.colEmail')}
              </th>
              <th scope="col" className="stg-table__m-hide">
                {t('members.role')} <RolesInfo />
              </th>
              <th scope="col">{t('members.colStatus')}</th>
              <th scope="col" className="stg-table__act">
                <span className="sr-only">{t('members.actions')}</span>
              </th>
            </tr>
          </thead>
          {/* §18.6 : lignes à filets de 56 px, l'écart est porté par la hauteur des lignes */}
          <tbody data-gap-exempt="">
            {shown.map((m) => {
              const me = m.user_id === user?.id;
              const editable = canManage && !me && (m.role !== 'owner' || myRole === 'owner');
              const label = m.full_name || m.email;
              const items: Array<MenuItem | 'separator'> = editable
                ? [
                    // Admin, Éditeur, Lecteur ; le rôle Propriétaire ne se donne pas ici (transfert de propriété à part)
                    ...[...roles]
                      .reverse()
                      .filter((r) => r !== 'owner')
                      .map((r) => ({
                        label: t(`roles.${r}`),
                        group: t('members.changeRole'),
                        icon: m.role === r ? <Check /> : <span />,
                        current: m.role === r,
                        radio: true,
                        onSelect: () => (m.role === r ? undefined : setRoleOf(m, r as WorkspaceRole)),
                      })),
                    'separator' as const,
                    {
                      // Transfert de propriété : pas encore disponible (« Bientôt »)
                      label: t('members.transfer'),
                      icon: <Star />,
                      disabled: true,
                      end: soon,
                      onSelect: () => undefined,
                    },
                    {
                      label: t('members.removeFromWs'),
                      icon: <UserMinus />,
                      danger: true,
                      onSelect: () => void remove(m),
                    },
                  ]
                : me && myRole !== 'owner'
                  ? [
                      {
                        label: t('members.leave'),
                        icon: <LogOut />,
                        danger: true,
                        onSelect: () => void remove(m),
                      },
                    ]
                  : [];
              return (
                <tr key={m.user_id}>
                  <td>
                    <span className="stg-who">
                      <span className="avatar" aria-hidden="true">
                        {initials(label)}
                        <AvatarPhoto userId={m.user_id} />
                      </span>
                      <span className="stg-who__name">{label}</span>
                      {me && <span className="stg-muted">{t('members.you')}</span>}
                    </span>
                  </td>
                  <td className="stg-table__m-hide">
                    <span className="stg-muted">{m.email}</span>
                  </td>
                  <td className="stg-table__m-hide">{t(`roles.${m.role}`)}</td>
                  <td>
                    <span className="stg-pill">{t('members.statusActive')}</span>
                  </td>
                  <td className="stg-table__act">
                    {items.length > 0 && (
                      <Menu label={t('members.actionsFor', { name: label })} items={items} />
                    )}
                  </td>
                </tr>
              );
            })}
            {shownInvites.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className="stg-who">
                    <span className="avatar st-pending-av" aria-hidden="true">
                      {i.email.slice(0, 1).toUpperCase()}
                    </span>
                    {/* Date d'envoi en 2e ligne (lisible au toucher), pas en infobulle */}
                    <span className="st-invite-who">
                      <span className="stg-who__name stg-muted">{i.email}</span>
                      <span className="stg-table__sub">
                        {t('members.invitedShort', {
                          date: formatDate(i.created_at, { day: 'numeric', month: 'short' }),
                        })}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="stg-table__m-hide">
                  <span className="stg-muted">{i.email}</span>
                </td>
                <td className="stg-table__m-hide">{t(`roles.${i.role}`)}</td>
                <td>
                  <span className="stg-pill">{t('members.statusInvited')}</span>
                </td>
                <td className="stg-table__act">
                  <Menu
                    label={t('members.actionsFor', { name: i.email })}
                    items={[
                      // Admin, Éditeur, Lecteur, comme pour un membre ; une invitation Propriétaire ne se
                      // modifie que par un propriétaire
                      ...(i.role !== 'owner' || myRole === 'owner'
                        ? [
                            ...[...roles]
                              .reverse()
                              .filter((r) => r !== 'owner')
                              .map((r) => ({
                                label: t(`roles.${r}`),
                                group: t('members.changeRole'),
                                icon: i.role === r ? <Check /> : <span />,
                                current: i.role === r,
                                radio: true,
                                onSelect: () =>
                                  i.role === r ? undefined : setInviteRole(i, r as WorkspaceRole),
                              })),
                            'separator' as const,
                          ]
                        : []),
                      {
                        label: t('members.copyInviteLink'),
                        icon: <Copy />,
                        onSelect: () =>
                          void navigator.clipboard
                            .writeText(inviteUrl(i.token))
                            .then(() => run(async () => undefined, t('members.linkCopied'))),
                      },
                      {
                        // Une invitation pas encore envoyée (échec, plafond) part ici
                        label: t('members.resend'),
                        icon: <Mail />,
                        disabled: !!i.sent_at,
                        onSelect: () =>
                          void run(
                            async () => {
                              const ok = delivered((await sendInvitations([i.id]))[i.id]);
                              await load();
                              if (!ok) throw new Error(t('members.emailFailed'));
                            },
                            t('members.sent', { count: 1 }),
                          ),
                      },
                      'separator',
                      {
                        // « Révoquer » est réservé aux clés d'accès ; les points annoncent la confirmation
                        label: t('members.removeInvite'),
                        icon: <Trash2 />,
                        danger: true,
                        onSelect: () =>
                          void (async () => {
                            const yes = await ask({
                              title: t('members.removeInviteTitle'),
                              body: t('members.removeInviteBody', { email: i.email }),
                              confirmLabel: t('members.removeInviteConfirm'),
                              danger: true,
                            });
                            if (!yes) return;
                            await run(async () => {
                              check(await supabase.from('invitations').delete().eq('id', i.id));
                              await load();
                            }, t('members.inviteRemoved'));
                          })(),
                      },
                    ]}
                  />
                </td>
              </tr>
            ))}
            {shown.length + shownInvites.length === 0 && needle && (
              <tr>
                <td colSpan={5} className="stg-table__empty">
                  {t('members.noMatch')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {/* EMPTY-01 : seul dans l'espace, sans invitation en cours. « Inviter » reste dans l'en-tête */}
        {canManage && members.length === 1 && invites.length === 0 && !needle && (
          <EmptyState
            level={3}
            preview={<TeamPreview />}
            title={t('members.emptyTitle')}
            body={t('members.emptyBody')}
          />
        )}
      </section>

      {inviting && (
        <InviteDialog
          roles={roles}
          limit={limit ?? null}
          onClose={() => setInviting(false)}
          onDone={() => void load()}
        />
      )}
    </SettingsShell>
  );
}
