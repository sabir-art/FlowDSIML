import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../auth/AuthProvider';
import { AvatarPhoto } from '../../components/AvatarPhoto';
import { BrandMark } from '../../components/BrandMark';
import { BusyButton } from '../../components/BusyButton';
import { Sk } from '../../components/Skeleton';
import { EXTENSION_URL } from '../../lib/env';
import { checkConnect, sendConnect } from '../../lib/extensionLink';
import { initials } from '../../lib/initials';
import { connectCode } from './api';
import { outcomeOf, outcomeOfRefusal, readRequest, type Outcome } from './connectRequest';
import './connexion.css';

/**
 * « Se connecter avec TutoClick » (docs/ux/specs/extension-connexion-app.md, 12 états) : l'extension ouvre cette page,
 * la personne connectée à l'app l'autorise, l'extension ouvre sa propre session.
 *  - rien ne part avant le clic sur « Autoriser » ; le code est créé à ce moment-là seulement ;
 *  - le code reste dans une variable le temps de l'envoi : ni affiché, ni gardé, ni mis dans l'adresse ;
 *  - les messages vont à l'extension figée dans la construction, jamais à celle de l'adresse (connectRequest.ts).
 */

type View = 'checking' | 'busy' | Outcome;
type Tone = 'info' | 'warning' | 'danger' | 'success';
const ICONS: Record<Tone, LucideIcon> = {
  info: Info,
  warning: TriangleAlert,
  danger: CircleAlert,
  success: CircleCheck,
};
const TONES: Record<Exclude<Outcome, 'ask'>, Tone> = {
  done: 'success',
  cancelled: 'info',
  expired: 'warning',
  invalid: 'danger',
  absent: 'info',
  limit: 'warning',
  failed: 'danger',
  pending: 'warning',
  visitor: 'info',
};

export function ConnectPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const nonce = readRequest(params);
  const { loading, user, profile, signOut } = useAuth();
  const [view, setView] = useState<View>(nonce ? 'checking' : 'invalid');
  const uid = user?.id;
  const visitor = user?.app_metadata?.kind === 'visitor';

  // ===== Vérification de la demande, à l'arrivée et par « Réessayer » =====
  const verify = useCallback(async () => {
    if (!nonce) return setView('invalid');
    if (visitor) return setView('visitor');
    setView('checking');
    setView(outcomeOf(await checkConnect(nonce), 'ask'));
  }, [nonce, visitor]);
  useEffect(() => {
    if (uid) void verify();
  }, [uid, verify]);

  // ===== « Autoriser » =====
  const running = useRef(false);
  async function authorize() {
    if (!nonce || running.current) return;
    running.current = true;
    setView('busy');
    try {
      // La question a pu rester ouverte plus de 5 minutes : pas de code pour une demande périmée
      const still = outcomeOf(await checkConnect(nonce), 'ask');
      if (still !== 'ask') return setView(still);
      const made = await connectCode();
      if (!made.code) return setView(outcomeOfRefusal(made.error));
      const reply = await sendConnect(nonce, made.code);
      // L'extension répondait à l'instant : son silence est une panne, pas une absence
      setView(reply ? outcomeOf(reply, 'done') : 'failed');
    } finally {
      running.current = false;
    }
  }

  // ===== Le titre reçoit le focus à chaque état (la question le garde pendant la connexion) =====
  const heading = useRef<HTMLHeadingElement>(null);
  const titleKey = view === 'busy' ? 'ask' : view;
  useEffect(() => {
    heading.current?.focus();
  }, [titleKey, uid]);

  const here = `${location.pathname}${location.search}`;
  const login = `/login?redirect=${encodeURIComponent(here)}`;
  async function changeAccount() {
    await signOut();
    navigate(login, { replace: true });
  }

  if (view !== 'invalid' && !loading && !user) return <Navigate to={login} replace />;

  const name = (profile?.full_name ?? '').trim();
  const email = user?.email ?? '';
  const title = (text: string) => (
    <h1 ref={heading} tabIndex={-1} className="xc-title">
      {text}
    </h1>
  );

  let body: ReactNode;
  if (view === 'checking') body = <Checking />;
  else if (view === 'ask' || view === 'busy')
    body = (
      <>
        {title(t('extension.connect.ask.title'))}
        {view === 'ask' && <p className="xc-text">{t('extension.connect.ask.body')}</p>}
        <div className="xc-account">
          <span className="avatar" aria-hidden="true">
            {initials(name || email)}
            <AvatarPhoto userId={uid} />
          </span>
          <span className="xc-who">
            {name && <b>{name}</b>}
            <span>{email}</span>
          </span>
        </div>
        <div className="xc-actions">
          <BusyButton
            variant="primary"
            className="xc-go"
            busy={view === 'busy'}
            busyLabel={t('extension.connect.busy')}
            onClick={() => void authorize()}
          >
            {t('extension.connect.allow')}
          </BusyButton>
          {view === 'ask' && (
            <button type="button" className="fd-btn" onClick={() => setView('cancelled')}>
              {t('common.cancel')}
            </button>
          )}
        </div>
        {view === 'ask' && (
          <p className="xc-small">
            {t('extension.connect.notYou')}{' '}
            <button type="button" className="link-button xc-lnk" onClick={() => void changeAccount()}>
              {t('extension.connect.change')}
            </button>
          </p>
        )}
      </>
    );
  else {
    const tone = TONES[view];
    const Icon = ICONS[tone];
    body = (
      <>
        <span className={`xc-ico xc-ico--${tone}`} aria-hidden="true">
          <Icon size={20} />
        </span>
        {title(t(`extension.connect.${view}.title`))}
        <p className="xc-text">{t(`extension.connect.${view}.body`)}</p>
        {view === 'done' && <p className="xc-small">{t('extension.connect.done.linked')}</p>}
        {view === 'absent' && EXTENSION_URL && (
          <div className="xc-actions">
            <a className="fd-btn" href={EXTENSION_URL} target="_blank" rel="noopener noreferrer">
              {t('extension.installTitle')}
            </a>
          </div>
        )}
        {(view === 'failed' || view === 'pending') && (
          <div className="xc-actions">
            <button
              type="button"
              className={`fd-btn${view === 'failed' ? ' fd-btn--primary' : ''}`}
              onClick={() => void verify()}
            >
              {t('loading.retry')}
            </button>
          </div>
        )}
        {view === 'visitor' && (
          <div className="xc-actions">
            <button type="button" className="fd-btn" onClick={() => void changeAccount()}>
              {t('extension.connect.change')}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <main id="main" className="mk xc">
      <BrandMark size={32} />
      <div className="fd-card xc-card" aria-live="polite">
        {body}
      </div>
    </main>
  );
}

/** Vérification : la carte en squelette, puis la roue et le texte après 300 ms. */
function Checking() {
  const { t } = useTranslation();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 300);
    return () => window.clearTimeout(timer);
  }, []);
  return slow ? (
    <p className="xc-wait">
      <LoaderCircle className="spin" size={20} aria-hidden="true" />
      {t('extension.connect.checking')}
    </p>
  ) : (
    <div className="xc-sk">
      <Sk w="80%" h={20} />
      <Sk w="100%" h={56} />
      <Sk w="50%" h={40} />
    </div>
  );
}
