/**
 * L22-05 : notifications de l'utilisateur dans le workspace courant (30 derniers jours).
 * Les lignes ne portent que des références : extrait, titre de démo et numéro d'étape sont relus
 * sous RLS. Un membre qui a perdu l'accès ne voit plus rien (RLS de notifications et step_comments).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  closeChannel,
  commentBodies,
  deleteMute,
  demoTitles,
  insertMute,
  insertNotificationSettings,
  inviteNotifications,
  listMembers,
  markNotificationsRead,
  mutesOf,
  notificationSettingsOf,
  notificationsOfWorkspace,
  notifyEmailStatus,
  openChannel,
  stepPositions,
  updateNotificationSettings,
} from './api';
import { useAuth } from '../../auth/AuthProvider';
import { useWorkspace } from '../../workspace/WorkspaceProvider';
import {
  isSystemKind,
  readPrefs,
  type NotificationKind,
  type NotificationPrefs,
  type NotificationRow,
} from './notifications';
import { changesChannel } from '../../lib/channelName';

export interface NotificationItem extends NotificationRow {
  actorName: string;
  demoTitle: string;
  stepNumber: number | null;
  body: string | null;
  /** L28-06 : commentaire supprimé (la notification reste lisible). */
  deleted: boolean;
}
/** L28-06 : démo dont les notifications sont coupées (sauf les mentions). */
export interface MutedDemo {
  demoId: string;
  title: string;
}

const DAYS = 30;

/**
 * E-mails P2 : le résumé par e-mail n'est proposé que si notify-email a sa clé Brevo (sinon « Bientôt »).
 * Lu une fois par session ; en cas d'erreur, l'option reste « Bientôt ».
 */
let emailStatus: Promise<boolean> | null = null;
export const emailDigestAvailable = () =>
  (emailStatus ??= notifyEmailStatus()
    .then(({ data, error }) => !error && data?.available === true)
    .catch(() => false));

/** Dernière liste chargée par espace et par compte (clé par compte : jamais montrée à un autre). */
const lastItems = new Map<string, NotificationItem[]>();

export function useNotifications() {
  const { user } = useAuth();
  const { current } = useWorkspace();
  const ws = current?.id;
  const me = user?.id;
  // La cloche est remontée quand la page passe de son squelette à son contenu : elle repart de la
  // dernière liste connue, sinon la pastille disparaît puis revient (libellé instable pour les lecteurs d'écran)
  const key = ws && me ? `${ws}:${me}` : '';
  const [items, setItemsState] = useState<NotificationItem[]>(() => lastItems.get(key) ?? []);
  const setItems = useCallback(
    (next: NotificationItem[] | ((list: NotificationItem[]) => NotificationItem[])) =>
      setItemsState((list) => {
        const value = typeof next === 'function' ? next(list) : next;
        if (key) lastItems.set(key, value);
        return value;
      }),
    [key],
  );
  const [loading, setLoading] = useState(() => !lastItems.has(key));
  const [prefs, setPrefsState] = useState<NotificationPrefs>(() => readPrefs(null));
  const seq = useRef(0);

  const reload = useCallback(async () => {
    if (!ws || !me) return;
    const mine = ++seq.current;
    const since = new Date(Date.now() - DAYS * 86400_000).toISOString();
    // E-mails P1 : une invitation vient d'un autre espace (la personne n'en est pas encore membre)
    const [inWs, invites] = await Promise.all([
      notificationsOfWorkspace(ws, since),
      inviteNotifications(since),
    ]);
    const seen = new Set<string>();
    const rows = ([...(inWs.data ?? []), ...(invites.data ?? [])] as NotificationRow[])
      .filter((r) => !seen.has(r.id) && !!seen.add(r.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const uniq = (k: 'demo_id' | 'step_id' | 'comment_id') => [
      ...new Set(rows.map((r) => r[k]).filter((v): v is string => !!v)),
    ];
    const [comments, demos, steps, members] = rows.length
      ? await Promise.all([
          commentBodies(uniq('comment_id')),
          demoTitles(uniq('demo_id')),
          stepPositions(uniq('step_id')),
          listMembers({ p_workspace: ws }),
        ])
      : [null, null, null, null];
    if (mine !== seq.current) return;
    const by = <T extends { id: string }>(list: T[] | null | undefined) =>
      new Map((list ?? []).map((x) => [x.id, x]));
    const cm = by(comments?.data as Array<{ id: string; body: string }> | null);
    const dm = by(demos?.data as Array<{ id: string; title: string }> | null);
    const sm = by(steps?.data as Array<{ id: string; position: number }> | null);
    const names = new Map(
      ((members?.data ?? []) as Array<{ user_id: string; full_name: string; email: string }>).map((m) => [
        m.user_id,
        m.full_name || m.email,
      ]),
    );
    setItems(
      rows
        // L28-06 : commentaire supprimé (comment_id vide) : la notification reste. Accès perdu au fil :
        // elle disparaît. Une alerte ne porte pas de fil : elle reste.
        .filter((r) => isSystemKind(r.kind) || !r.comment_id || cm.has(r.comment_id))
        .map((r) => ({
          ...r,
          actorName: (r.actor_id && names.get(r.actor_id)) || '',
          demoTitle: (r.demo_id && dm.get(r.demo_id)?.title) || '',
          stepNumber: r.step_id && sm.has(r.step_id) ? sm.get(r.step_id)!.position + 1 : null,
          body: (r.comment_id && cm.get(r.comment_id)?.body) || null,
          deleted: !isSystemKind(r.kind) && !r.comment_id,
        })),
    );
    setLoading(false);
  }, [ws, me, setItems]);

  useEffect(() => {
    if (!ws || !me) return;
    const known = lastItems.get(`${ws}:${me}`);
    if (known) setItemsState(known);
    else setLoading(true);
    void reload();
    // La pastille se met à jour sans recharger ; rien n'est annoncé (seul le nombre change)
    const channel = openChannel(changesChannel(`notifications:${me}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void closeChannel(channel);
    };
  }, [ws, me, reload]);

  // Préférences : table à part, lisible par son seul propriétaire (RLS)
  const hasRow = useRef(false);
  const [email, setEmailState] = useState(false);
  const [emailAvailable, setEmailAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    void emailDigestAvailable().then((ok) => live && setEmailAvailable(ok));
    return () => {
      live = false;
    };
  }, []);
  const setEmail = useCallback(
    async (on: boolean) => {
      if (!me) return false;
      setEmailState(on);
      const { error } = hasRow.current
        ? await updateNotificationSettings(me, { email: on })
        : await insertNotificationSettings({ user_id: me, email: on });
      if (!error) hasRow.current = true;
      else setEmailState(!on);
      return !error;
    },
    [me],
  );
  useEffect(() => {
    if (!me) return;
    void notificationSettingsOf(me).then(({ data }) => {
      hasRow.current = !!data;
      setPrefsState(readPrefs(data?.prefs));
      setEmailState(!!data?.email);
    });
  }, [me]);

  const markRead = useCallback(
    async (ids?: string[]) => {
      const at = new Date().toISOString();
      setItems((list) =>
        list.map((n) => (!ids || ids.includes(n.id) ? { ...n, read_at: n.read_at ?? at } : n)),
      );
      await markNotificationsRead(ids ? { p_ids: ids } : {});
    },
    [setItems],
  );

  const setPref = useCallback(
    async (kind: NotificationKind, on: boolean) => {
      if (!me) return;
      const next = { ...prefs, [kind]: on };
      setPrefsState(next);
      const { error } = hasRow.current
        ? await updateNotificationSettings(me, { prefs: next })
        : await insertNotificationSettings({ user_id: me, prefs: next });
      if (!error) hasRow.current = true;
      if (error) setPrefsState(prefs);
      return !error;
    },
    [me, prefs],
  );

  // L28-06 : démos coupées (privées, RLS)
  const [muted, setMuted] = useState<MutedDemo[]>([]);
  const loadMuted = useCallback(async () => {
    if (!ws || !me) return;
    const { data } = await mutesOf(ws);
    setMuted(
      ((data ?? []) as unknown as Array<{ demo_id: string; demos: { title: string } | null }>).map((m) => ({
        demoId: m.demo_id,
        title: m.demos?.title ?? '',
      })),
    );
  }, [ws, me]);
  useEffect(() => void loadMuted(), [loadMuted]);
  const mute = useCallback(
    async (demoId: string) => {
      if (!ws) return false;
      const { error } = await insertMute({ demo_id: demoId, workspace_id: ws });
      await loadMuted();
      return !error;
    },
    [ws, loadMuted],
  );
  const unmute = useCallback(
    async (demoId: string) => {
      const { error } = await deleteMute(demoId);
      await loadMuted();
      return !error;
    },
    [loadMuted],
  );

  const unread = items.filter((n) => !n.read_at).length;
  return {
    items,
    loading,
    unread,
    markRead,
    prefs,
    setPref,
    reload,
    muted,
    mute,
    unmute,
    email,
    emailAvailable,
    setEmail,
  };
}
