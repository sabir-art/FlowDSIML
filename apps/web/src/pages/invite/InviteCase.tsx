import { Ban, CircleAlert, CircleCheck, Clock, Link2Off, RefreshCw, Send, UserX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { APP_NAME } from '@flowdsiml/core';
import type { InviteStatus, RequestError } from './inviteApi';
import { longDate, retryAfter, shortTime } from './inviteDates';
import './invite.css';

type Tone = 'warning' | 'success' | 'neutral';

/** Ce que la page affiche pour un cas : tuile, titre, phrase, encadré et actions (INVITE-01 §1). */
export interface InviteView {
  tone: Tone;
  icon: ReactNode;
  title: string;
  body: string;
  /** Lignes de l'encadré de contexte, dans l'ordre ; aucune pour les cas c et e. */
  ctx: ('workspace' | 'inviter' | 'email')[];
  /** Phrase annoncée (confirmation). */
  status?: boolean;
}

export function InviteTile({ tone, icon }: { tone: Tone; icon: ReactNode }) {
  return (
    <span className={`inv-tile${tone === 'neutral' ? '' : ` inv-tile--${tone}`}`} aria-hidden="true">
      {icon}
    </span>
  );
}

/** Demande de renvoi faite ou déjà faite : vue de confirmation. */
export interface Sent {
  at: string;
  inviter?: string;
  already: boolean;
}

export function useInviteView(s: InviteStatus, sent: Sent | null): InviteView {
  const { t } = useTranslation();
  const p = 'invitePage';
  const inviter = s.inviter;
  if (sent) {
    const who = sent.inviter ?? inviter;
    const r = retryAfter(sent.at);
    return {
      tone: 'success',
      icon: <Send />,
      title: who ? t(`${p}.sent.title`, { inviter: who }) : t(`${p}.sent.titleAnon`),
      body: sent.already
        ? t(r.tomorrow ? `${p}.sent.alreadyTomorrow` : `${p}.sent.alreadyToday`, {
            date: longDate(sent.at),
            time: shortTime(sent.at),
            retry: r.time,
          })
        : t(`${p}.sent.body`),
      ctx: ['workspace', 'email'],
      status: true,
    };
  }
  switch (s.state) {
    case 'expired':
      return {
        tone: 'warning',
        icon: <Clock />,
        title: t(`${p}.expired.title`),
        body: t(inviter ? `${p}.expired.body` : `${p}.expired.bodyAnon`, { date: longDate(s.at), inviter }),
        ctx: ['workspace', 'inviter', 'email'],
      };
    case 'revoked':
      return {
        tone: 'warning',
        icon: <Ban />,
        title: t(`${p}.revoked.title`),
        // « Camille M. » finit déjà la phrase : pas de second point
        body: t(inviter ? `${p}.revoked.body` : `${p}.revoked.bodyAnon`, {
          workspace: s.workspace,
          inviter,
        }).replace(/\.\.$/, '.'),
        ctx: ['workspace', 'inviter', 'email'],
      };
    case 'accepted':
      return {
        tone: 'success',
        icon: <CircleCheck />,
        title: t(`${p}.accepted.title`, { workspace: s.workspace }),
        body: t(`${p}.accepted.body`, { date: longDate(s.at) }),
        ctx: [],
      };
    case 'wrong_account':
      return {
        tone: 'warning',
        icon: <UserX />,
        title: t(`${p}.wrongAccount.title`),
        body: t(`${p}.wrongAccount.body`, { email: s.email, me: s.me }),
        ctx: ['workspace', 'inviter'],
      };
    case 'replaced':
      return {
        tone: 'neutral',
        icon: <RefreshCw />,
        title: t(`${p}.replaced.title`),
        body: t(`${p}.replaced.body`, { date: longDate(s.at), app: APP_NAME }),
        ctx: ['workspace', 'email'],
      };
    default:
      // Cas e : rien n'est révélé (§4)
      return {
        tone: 'neutral',
        icon: <Link2Off />,
        title: t(`${p}.invalid.title`),
        body: t(`${p}.invalid.body`),
        ctx: [],
      };
  }
}

/** Encadré de contexte (§1.4) : un `dl`, lu « libellé : valeur ». */
export function InviteContext({ s, rows }: { s: InviteStatus; rows: InviteView['ctx'] }) {
  const { t } = useTranslation();
  const value = { workspace: s.workspace, inviter: s.inviter, email: s.email };
  const shown = rows.filter((k) => value[k]);
  if (!shown.length) return null;
  return (
    <dl className="inv-ctx" aria-label={t('invitePage.ctx.label')}>
      {shown.map((k) => (
        <div key={k}>
          <dt>{t(`invitePage.ctx.${k}`)}</dt>
          <dd>{value[k]}</dd>
        </div>
      ))}
    </dl>
  );
}

/** « Retour à l'accueil » : lien sous le bouton, aligné sur le texte de la colonne (revue du 31/12, L1-06). */
export function BackHome() {
  const { t } = useTranslation();
  return (
    <p className="auth-alt inv-back">
      <Link to="/">{t('invitePage.back')}</Link>
    </p>
  );
}

/** Erreur de la demande, sous le bouton (§2) : le bouton reste actif. */
export function RequestFailure({ error }: { error: RequestError | null }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <p className="error-msg inv-error" role="alert">
      <CircleAlert aria-hidden="true" />
      {t(error === 'rate' ? 'invitePage.requestRate' : 'invitePage.requestError')}
    </p>
  );
}
