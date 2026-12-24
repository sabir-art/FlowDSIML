import { Check, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Button } from '@flowdsiml/ui';
import { useAction } from '../lib/useAction';
import { useAuth } from '../auth/AuthProvider';
import { useWorkspace } from '../workspace/WorkspaceProvider';
import { AuthLayout } from './auth/AuthLayout';
import { Loading } from '../components/guards';
import {
  acceptInvite,
  fetchInviteStatus,
  requestNewInvite,
  type InviteStatus,
  type RequestError,
} from './invite/inviteApi';
import {
  BackHome,
  InviteContext,
  InviteTile,
  RequestFailure,
  useInviteView,
  type Sent,
} from './invite/InviteCase';
import { BusyButton } from '../components/BusyButton';

/**
 * INVITE-01 : page d'un lien d'invitation (`/#/invite/:jeton`). Elle dit pourquoi le lien ne s'ouvre pas
 * et, pour un lien expiré ou retiré, permet de demander une nouvelle invitation. Une invitation valide
 * garde le parcours d'acceptation.
 */
export function AcceptInvite() {
  const { token = '' } = useParams();
  const { loading } = useAuth();
  const [status, setStatus] = useState<InviteStatus | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void fetchInviteStatus(token).then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, [token]);

  if (loading || !status) return <Loading />;
  return status.state === 'pending' ? (
    <PendingInvite token={token} s={status} />
  ) : (
    <InviteOutcome token={token} s={status} />
  );
}

/** Le h1 reçoit le focus à l'arrivée et à chaque changement de cas (§5). */
function useTitleFocus(key: string) {
  useEffect(() => {
    const h = document.querySelector<HTMLElement>('#main h1');
    if (!h) return;
    if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    h.focus();
  }, [key]);
}

function InviteOutcome({ token, s }: { token: string; s: InviteStatus }) {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const { reload, select } = useWorkspace();
  const navigate = useNavigate();
  // Demande déjà faite dans les 24 h : la page s'ouvre sur la confirmation (§2)
  const [sent, setSent] = useState<Sent | null>(s.requestedAt ? { at: s.requestedAt, already: true } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const view = useInviteView(s, sent);
  useTitleFocus(sent ? 'sent' : s.state);
  const here = `/invite/${token}`;
  const canRequest = !sent && (s.state === 'expired' || s.state === 'revoked');

  const ask = async () => {
    setBusy(true);
    setError(null);
    const r = await requestNewInvite(token);
    setBusy(false);
    if (typeof r === 'string') setError(r);
    else setSent({ at: r.at, inviter: r.inviter, already: r.already });
  };

  return (
    <AuthLayout
      title={view.title}
      titleClassName="inv-title"
      lead={<InviteTile tone={view.tone} icon={view.icon} />}
    >
      <p className="muted t-lg auth-sub" role={view.status ? 'status' : undefined}>
        {view.body}
      </p>
      <InviteContext s={s} rows={view.ctx} />
      <div className="inv-actions">
        {canRequest && (
          <>
            <BusyButton
              bare
              className="btn btn-primary btn-lg btn-block inv-btn"
              icon={<Mail aria-hidden="true" />}
              busy={busy}
              busyLabel={t('dropzone.sendingShort')}
              onClick={() => void ask()}
            >
              {t('invitePage.request')}
            </BusyButton>
            <RequestFailure error={error} />
          </>
        )}
        {!sent && s.state === 'accepted' && (
          <button
            type="button"
            className="btn btn-primary btn-lg btn-block inv-btn"
            onClick={async () => {
              // Bascule sur l'espace et ouvre Démos
              await reload();
              if (s.workspaceId) select(s.workspaceId);
              navigate('/', { replace: true });
            }}
          >
            {t('invitePage.accepted.open')}
          </button>
        )}
        {!sent && s.state === 'wrong_account' && (
          <>
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block inv-btn"
              onClick={async () => {
                // Déconnecte puis ouvre la connexion, l'invitation en attente
                await signOut();
                navigate(`/login?redirect=${encodeURIComponent(here)}`, { replace: true });
              }}
            >
              {t('invitePage.wrongAccount.switch')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg btn-block inv-btn"
              onClick={async () => {
                await signOut();
                navigate('/login', { replace: true });
              }}
            >
              {t('invitePage.wrongAccount.signOut')}
            </button>
          </>
        )}
        {(sent || ['expired', 'revoked', 'replaced', 'invalid'].includes(s.state)) && <BackHome />}
      </div>
    </AuthLayout>
  );
}

/** Invitation valide : parcours d'acceptation, inchangé sauf l'adresse, désormais masquée (§4). */
function PendingInvite({ token, s }: { token: string; s: InviteStatus }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { reload, select } = useWorkspace();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  // PLAN-01 §1.4 : espace complet (offre baissée, ancienne invitation) ; l'invitation n'est pas consommée
  const [full, setFull] = useState(false);
  const done = useRef(false);
  useTitleFocus('pending');
  const here = `/invite/${token}`;
  return (
    <AuthLayout title={t('invitePage.pendingTitle', { workspace: s.workspace })} titleClassName="inv-title">
      {/* Sans accord ni écriture inclusive ; le nom de la personne qui invite s'il est connu */}
      <p className="muted t-lg auth-sub">
        {t(s.inviter ? 'invite.bodyFrom' : 'invite.body', {
          inviter: s.inviter,
          workspace: s.workspace,
          as: t(`invite.as.${s.role ?? 'viewer'}`, { defaultValue: t('invite.as.viewer') }),
        })}
      </p>
      {full ? (
        <Alert kind="warning">{t('invitePage.full')}</Alert>
      ) : (
        error && <Alert kind="error">{error}</Alert>
      )}
      <div className="inv-actions">
        {!user ? (
          <>
            <p className="fd-muted">{t('invite.loginFirst', { email: s.email })}</p>
            <Link
              className="btn btn-primary btn-lg btn-block inv-btn"
              to={`/login?redirect=${encodeURIComponent(here)}`}
            >
              {t('auth.signIn')}
            </Link>
            <Link
              className="btn btn-secondary btn-lg btn-block inv-btn"
              to={`/signup?redirect=${encodeURIComponent(here)}`}
            >
              {t('auth.signUp')}
            </Link>
          </>
        ) : (
          <Button
            icon={<Check />}
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (done.current) return;
              setFull(false);
              const wsId = await run(async () => {
                try {
                  return await acceptInvite(token);
                } catch (e) {
                  if (!/PLAN_LIMIT:members/.test((e as { message?: string } | null)?.message ?? '')) throw e;
                  setFull(true);
                  return null;
                }
              });
              if (wsId) {
                done.current = true;
                await reload();
                select(wsId);
                navigate('/', { replace: true });
              }
            }}
          >
            {t('invite.accept')}
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
