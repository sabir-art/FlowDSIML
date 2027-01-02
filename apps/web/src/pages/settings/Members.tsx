import { initials } from '../../lib/initials';
import { AvatarPhoto } from '../../components/AvatarPhoto';
import { useConfirm } from '../../components/ConfirmDialog';
import { Crown, LogOut, Search, UserPlus, UserMinus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { seatsState } from './team/seats';
import { assignableRoles, type Role } from '@flowdsiml/core';
import type { Tables, WorkspaceRole } from '@flowdsiml/supabase-types';
import {
  deleteInvitation,
  demosCreatedBy,
  membersOf,
  pendingInvitationRequests,
  pendingInvitations,
  removeMember,
  setInvitationRole,
  setMemberRole,
  workspaceUsage,
} from './api';
import { check, useAction } from '../../lib/useAction';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import { Menu, type MenuItem } from '../../components/Menu';
import { SettingsShell } from './SettingsShell';
import { Alert, Button, StatusBadge, EmptyState } from '@flowdsiml/ui';
import { LoadError } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
export { initials };

import { inviteUrl } from './team/invites';
import { InviteRow } from './team/InviteRow';
import { resendInvitation } from '../../lib/invitations';
import { RolesInfo } from './team/RolesInfo';
import { InviteDialog } from './team/InviteDialog';
import { TransferDialog } from './team/TransferDialog';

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
  const [requests, setRequests] = useState<Record<string, string>>({});
  // INVITE-01 §3 : « Renvoyer l'invitation » du résumé par e-mail ouvre Équipe sur la ligne (?invite=)
  const [highlighted] = useState(
    () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('invite') ?? null,
  );
  const [faded, setFaded] = useState(false);
  const shownOnce = useRef(false);
  useEffect(() => {
    if (!highlighted || shownOnce.current) return;
    const row = document.querySelector(`tr[data-invite="${CSS.escape(highlighted)}"]`);
    if (!row) return;
    shownOnce.current = true;
    row.scrollIntoView({ block: 'center' });
    // La surbrillance s'efface au bout de 2 s (L65 §4)
    window.setTimeout(() => setFaded(true), 2000);
  }, [highlighted, invites]);
  const [usage, setUsage] = useState<{ limits: { members: number | null } } | null>(null);
  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  // L26-01 : « Inviter » de la prise en main ouvre directement la création d'invitation
  const [inviting, setInviting] = useState(
    () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('invite') === '1',
  );
  // AD-09 : membre à qui la propriété va être transférée (fenêtre ouverte)
  const [heir, setHeir] = useState<{ user_id: string; name: string } | null>(null);
  // Transfert fait et fenêtre refermée : le menu de cette ligne n'existe plus, le focus va à celui de la mienne
  // (« Quitter »). Avant la fermeture, la page est inerte et le focus serait perdu.
  const transferred = useRef(false);
  useEffect(() => {
    if (heir || !transferred.current) return;
    transferred.current = false;
    document.querySelector<HTMLElement>('.st-team tr[data-me] .menu-trigger')?.focus();
  }, [heir]);
  const toast = useToast();
  const { error, run } = useAction();
  const ws = current!;
  const myRole = ws.role as Role;
  const canManage = can('members.manage');

  // ERR-01 §1.6 : membres non lus, jamais « 0 membre » ni tableau vide ; « Inviter » reste actif
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    // Tout est chargé avant l'affichage : membres et invitations arrivent ensemble (pas de saut)
    const [m, u, i, r] = await Promise.all([
      membersOf(ws.id),
      workspaceUsage(ws.id),
      canManage ? pendingInvitations(ws.id) : Promise.resolve({ data: [] as Tables<'invitations'>[] }),
      // INVITE-01 §7.1 : demandes de renvoi en attente (« Demande reçue »)
      canManage ? pendingInvitationRequests(ws.id) : Promise.resolve({ data: [] }),
    ]);
    // Invitations non lues : la liste serait incomplète (une invitation en cours manquerait)
    if (m.error || ('error' in i && i.error)) return setFailed(true);
    setFailed(false);
    const us = u.data as unknown as { limits: { members: number | null } } | null;
    setMembers((m.data ?? []) as MemberRow[]);
    setInvites(i.data ?? []);
    setRequests(Object.fromEntries((r.data ?? []).map((x) => [x.email, x.requested_at])));
    setUsage(us);
  }, [ws.id, canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const roles = assignableRoles(myRole);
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
  // PLAN-01 §1 : une place = un membre ou une invitation en attente (ni acceptée ni expirée)
  const seats = seatsState(members.length, invites, limit ?? null);

  async function remove(m: MemberRow) {
    const self = m.user_id === user?.id;
    const label = m.full_name || m.email;
    const first = (m.full_name || '').trim().split(/\s+/)[0] || m.email;
    const made = self ? null : await demosCreatedBy(ws.id, m.user_id);
    // AD-03 : ce que deviennent ses démos ; nombre non lu, la phrase générale
    const keeps =
      made?.count == null || made.error
        ? t('members.removeKeepsUnknown', { name: first })
        : made.count > 0
          ? t('members.removeKeeps', { count: made.count })
          : '';
    if (
      !(await ask({
        title: self ? t('members.confirmLeave') : t('members.confirmRemove', { email: label }),
        body: self ? undefined : `${t('members.removeLoses', { name: first })} ${keeps}`.trim(),
        confirmLabel: self ? t('members.leave') : t('members.removeMember'),
        danger: true,
      }))
    )
      return;
    const wasFull = seats.full;
    void run(async () => {
      check(await removeMember(ws.id, m.user_id));
      if (self) await reloadWs();
      else {
        await load();
        // PLAN-01 §1.2 : la place libérée est dite quand l'espace était complet
        if (wasFull) toast(t('members.seatFreed'));
      }
    });
  }

  const shown = members.filter((m) => match(m.full_name, m.email));
  const shownInvites = canManage ? invites.filter((i) => match('', i.email)) : [];
  // Décision UX du 22/11 : le rôle change tout de suite, un toast le confirme (« Rôle de Bob Martin : Admin. »)
  const setRoleOf = (m: MemberRow, role: WorkspaceRole) =>
    void run(async () => {
      check(await setMemberRole(ws.id, m.user_id, { role }));
      toast(t('members.roleChanged', { name: m.full_name || m.email, role: t(`roles.${role}`) }));
      await load();
    });
  /** INVITE-01 §7.3 : nouveau lien, 14 jours, rôle conservé, puis l'e-mail ; la ligne dit le résultat. */
  const resend = async (i: Tables<'invitations'>) => {
    const r = await resendInvitation(i.token);
    if (r.ok) toast(t('members.inv.resent', { email: r.email }));
    else toast(t(r.reason === 'limit' ? 'notifications.inviteResendLimit' : 'members.resendFailed'));
    await load();
  };
  /** Rôle d'une invitation en attente : même geste que pour un membre, même toast. */
  const setInviteRole = (i: Tables<'invitations'>, role: WorkspaceRole) =>
    void run(async () => {
      check(await setInvitationRole({ p_invitation: i.id, p_role: role }));
      toast(t('members.roleChanged', { name: i.email, role: t(`roles.${role}`) }));
      await load();
    });

  // Équipe d'une seule personne : état vide affiché
  const alone = canManage && members.length === 1 && invites.length === 0 && !needle;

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
          <kbd aria-hidden="true">{IS_MAC ? '⌘ K' : 'Ctrl K'}</kbd>
        </label>
      }
      actions={
        can('members.invite') ? (
          // PLAN-01 §1.2 : espace complet, le bouton reste atteignable (aria-disabled) et renvoie à la raison
          <Button
            // AU-02 : une seule action pleine, celle de l'état vide tant qu'il est affiché ; en contour pendant le
            // chargement, pour ne pas montrer un bouton plein qui pâlit
            variant={alone || !members.length ? undefined : 'primary'}
            icon={<UserPlus aria-hidden="true" />}
            aria-disabled={seats.full || undefined}
            aria-describedby={seats.full ? 'team-seats' : undefined}
            data-tip={seats.full ? t('members.seatsFull', { who: seats.who(t), count: limit }) : undefined}
            onClick={() => {
              if (seats.full) document.getElementById('team-seats')?.focus();
              else setInviting(true);
            }}
          >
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
            {!failed && (
              <p id="team-seats" tabIndex={-1}>
                {limit === null || limit === undefined ? (
                  t('members.subUnlimited', { count: members.length })
                ) : seats.full ? (
                  <>
                    {t('members.seatsFull', { who: seats.who(t), count: limit })}{' '}
                    <Link to="/settings/usage">{t('quota.seeUsage')}</Link>
                  </>
                ) : (
                  t('members.seatsOf', { who: seats.who(t), count: limit })
                )}
              </p>
            )}
          </div>
        </div>
        {error && <Alert kind="error">{error}</Alert>}
        {failed ? (
          <LoadError
            title={t('loading.pageError')}
            body={t('loading.errorBody')}
            onRetry={() => {
              void load();
            }}
          />
        ) : (
          <>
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
                        // Lot F : les actions, le bloc de choix, puis l'action qui retire
                        // AD-09 : le propriétaire seul la voit ; éditeur ou lecteur, inactive avec la marche à suivre
                        ...(myRole === 'owner' && m.role !== 'owner'
                          ? [
                              {
                                label: t('members.transfer'),
                                icon: <Crown />,
                                disabled: m.role !== 'admin',
                                hint: m.role !== 'admin' ? t('members.transferHint') : undefined,
                                onSelect: () => setHeir({ user_id: m.user_id, name: label }),
                              },
                              'separator' as const,
                            ]
                          : []),
                        // Admin, Éditeur, Lecteur ; le rôle Propriétaire ne se donne pas ici (transfert de propriété à part)
                        ...[...roles]
                          .reverse()
                          .filter((r) => r !== 'owner')
                          .map((r) => ({
                            label: t(`roles.${r}`),
                            group: t('members.changeRole'),
                            current: m.role === r,
                            radio: true,
                            onSelect: () => (m.role === r ? undefined : setRoleOf(m, r as WorkspaceRole)),
                          })),
                        'separator' as const,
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
                    <tr key={m.user_id} data-me={me || undefined}>
                      <td>
                        <span className="stg-who">
                          <span className="avatar" aria-hidden="true">
                            {initials(label)}
                            <AvatarPhoto userId={m.user_id} />
                          </span>
                          {/* Exempt : nom et rôle, deux lignes d'un même texte (typographie, pas un écart de blocs) */}
                          <span className="st-member" data-gap-exempt="">
                            <span className="st-member__name">
                              <span className="stg-who__name">{label}</span>
                              {me && <span className="stg-muted">{t('members.you')}</span>}
                            </span>
                            {/* AD-04 : sous 768 px, la colonne Rôle cède la place : le rôle passe sous le nom */}
                            <span className="stg-table__sub st-m-role">{t(`roles.${m.role}`)}</span>
                          </span>
                        </span>
                      </td>
                      <td className="stg-table__m-hide">
                        <span className="stg-muted">{m.email}</span>
                      </td>
                      <td className="stg-table__m-hide">{t(`roles.${m.role}`)}</td>
                      <td>
                        <StatusBadge tone="success">{t('members.statusActive')}</StatusBadge>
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
                  <InviteRow
                    key={i.id}
                    i={i}
                    requestedAt={requests[i.email] ?? null}
                    highlight={i.id === highlighted}
                    faded={faded}
                    roles={roles}
                    // Une invitation Propriétaire ne se modifie que par un propriétaire
                    canEditRole={i.role !== 'owner' || myRole === 'owner'}
                    onResend={() => void resend(i)}
                    onRole={(r) => setInviteRole(i, r)}
                    onCopy={() =>
                      void navigator.clipboard
                        .writeText(inviteUrl(i.token))
                        .then(() => run(async () => undefined, t('members.linkCopied')))
                    }
                    onRemove={() =>
                      void (async () => {
                        const yes = await ask({
                          title: t('members.removeInviteTitle'),
                          body: t('members.removeInviteBody', { email: i.email }),
                          confirmLabel: t('members.removeInviteConfirm'),
                          danger: true,
                        });
                        if (!yes) return;
                        const wasFull = seats.full;
                        await run(
                          async () => {
                            check(await deleteInvitation(i.id));
                            await load();
                          },
                          // PLAN-01 §1.2 : « 1 place libérée. » quand l'espace était complet
                          wasFull
                            ? `${t('members.inviteRemoved')} ${t('members.seatFreed')}`
                            : t('members.inviteRemoved'),
                        );
                      })()
                    }
                  />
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
            {/* EMPTY-01 : seul dans l'espace, sans invitation en cours. r109 A1 : « Inviter » ici aussi, même
                fenêtre que l'en-tête */}
            {alone && (
              <EmptyState
                level={3}
                illustration={3}
                title={t('members.emptyTitle')}
                body={t('members.emptyBody')}
                action={
                  can('members.invite') && (
                    <Button
                      variant="primary"
                      icon={<UserPlus aria-hidden="true" />}
                      onClick={() => {
                        if (seats.full) document.getElementById('team-seats')?.focus();
                        else setInviting(true);
                      }}
                    >
                      {t('members.inviteShort')}
                    </Button>
                  )
                }
              />
            )}
          </>
        )}
      </section>

      {heir && (
        <TransferDialog
          ws={ws}
          person={heir}
          onClose={() => setHeir(null)}
          onDone={async () => {
            // Mon rôle (barre latérale, zone de danger) et le tableau, sans recharger la page
            await reloadWs();
            await load();
            toast(t('members.transferDone', { name: heir.name }));
            transferred.current = true;
          }}
        />
      )}
      {inviting && (
        <InviteDialog
          roles={roles}
          seatsLeft={seats.left}
          onClose={() => setInviting(false)}
          onDone={() => void load()}
        />
      )}
    </SettingsShell>
  );
}
