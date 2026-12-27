import { CircleAlert, Mail } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { authRedirect } from '../../lib/supabase';
import { resendConfirmation, signInWithOAuth, signUp } from './api';
import { check, useAction } from '../../lib/useAction';
import { fieldA11y, focusFirstError, validateForm, type FieldErrors } from '../../lib/validation';
import { passwordErrorMessage } from '../../lib/errors';
import {
  PasswordError,
  PasswordMeter,
  PasswordRules,
  passwordAccepted,
} from '../../components/PasswordField';
import { PasswordInput } from '@flowdsiml/ui/password-react';
import { useAuth } from '../../auth/AuthProvider';
import { AuthLayout, GoogleMark, MkFieldError, StepsAside } from './AuthLayout';

/** Inscription (INS-01), à l'identique de la maquette inscription.html. */
export function Signup() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const redirect = params.get('redirect') || '/onboarding';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sentTo, setSentTo] = useState('');
  const { busy, error, run } = useAction();
  const resend = useAction({ inline: true });
  // N-01 : le formulaire laisse la place au message, dont le titre devient celui de la page et reçoit le focus
  const sent = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (sentTo) sent.current?.focus();
  }, [sentTo]);
  // « Modifier l'adresse » : le formulaire revient tel qu'il était, le focus sur l'adresse
  const [editEmail, setEditEmail] = useState(false);
  useEffect(() => {
    if (!editEmail || sentTo) return;
    document.getElementById('email')?.focus();
    setEditEmail(false);
  }, [editEmail, sentTo]);
  const [pwTouched, setPwTouched] = useState(false);
  const [pwFailed, setPwFailed] = useState(false);
  /** Refus du serveur (mot de passe trop courant…) : ce que la liste des règles ne dit pas. */
  const [pwRefused, setPwRefused] = useState('');
  const pwShown = pwTouched || !!password || pwFailed;

  if (user) return <Navigate to={redirect} replace />;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const errs = validateForm(form, t);
    // Mot de passe : la liste des règles montre ce qui manque, sans phrase en double (r109 C1)
    if (!passwordAccepted(password)) errs.password ||= t('validation.required');
    setErrors(errs);
    // N-04 : champ vide, une phrase suffit ; les règles restent grises jusqu'à la saisie
    setPwFailed(!!errs.password && !!password);
    setPwRefused(password ? '' : t('password.empty'));
    if (focusFirstError(form, errs)) return;
    const r = await run(async () => {
      const res = await signUp({
        email,
        password,
        options: {
          emailRedirectTo: authRedirect(redirect),
          data: { full_name: fullName, locale: i18n.language === 'en' ? 'en' : 'fr' },
        },
      });
      const refused = res.error && passwordErrorMessage(t, res.error, password);
      if (refused) {
        setPwRefused(refused);
        setPwFailed(true);
        document.getElementById('password')?.focus();
        return false;
      }
      check(res);
      return true;
    });
    if (r) setSentTo(email);
  }

  return (
    <AuthLayout
      title={t(sentTo ? 'auth.sentTitle' : 'auth.signupTitle')}
      titleRef={sent}
      aside={<StepsAside />}
      compact
    >
      {sentTo ? (
        <div className="alert alert-success auth-sent">
          <Mail aria-hidden="true" />
          <div>
            <span className="muted">{t('auth.sentBody', { email: sentTo })}</span>
            <br />
            <button
              type="button"
              className="mk-link"
              onClick={() => {
                setEditEmail(true);
                setSentTo('');
              }}
            >
              {t('auth.changeEmail')}
            </button>
            {' · '}
            <button
              type="button"
              className="mk-link"
              aria-disabled={resend.busy || undefined}
              onClick={() => {
                if (resend.busy) return;
                void resend.run(
                  async () =>
                    check(
                      await resendConfirmation({
                        type: 'signup',
                        email: sentTo,
                        options: { emailRedirectTo: authRedirect(redirect) },
                      }),
                    ),
                  t('auth.resent'),
                );
              }}
            >
              {t('auth.resend')}
            </button>
            {(resend.success || resend.error) && (
              <span className={resend.error ? 'error-msg' : 'help'} role="status">
                {resend.error || resend.success}
              </span>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="oauth oauth--signup">
            {/* Connexion avec Google (OAuth, flux PKCE) : retour sur l'app avec ?code=, comme le lien magique */}
            <button
              type="button"
              className="btn btn-secondary btn-lg btn-block"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  check(
                    await signInWithOAuth({
                      provider: 'google',
                      options: { redirectTo: authRedirect(redirect) },
                    }),
                  ),
                )
              }
            >
              <GoogleMark />
              {t('auth.googleSignup')}
            </button>
            <p className="help">
              <Trans
                i18nKey="auth.googleConsent"
                components={{
                  terms: <a href="#/legal/terms" target="_blank" rel="noopener" />,
                  privacy: <a href="#/legal/privacy" target="_blank" rel="noopener" />,
                }}
              />
            </p>
          </div>
          <div className="or">{t('auth.orEmail')}</div>
          {error && (
            <div className="alert alert-danger" role="alert">
              <CircleAlert aria-hidden="true" />
              {error}
            </div>
          )}
          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="name">{t('auth.fullName')}</label>
              <input
                id="name"
                className="input"
                autoComplete="name"
                name="name"
                placeholder={t('auth.namePlaceholder')}
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setErrors((x) => ({ ...x, name: '' }));
                }}
                {...fieldA11y('name', errors)}
              />
              <MkFieldError id="name" errors={errors} />
            </div>
            <div className="field">
              <label htmlFor="email">{t('auth.workEmail')}</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                name="email"
                placeholder={t('auth.emailPlaceholder')}
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((x) => ({ ...x, email: '' }));
                }}
                {...fieldA11y('email', errors)}
              />
              <MkFieldError id="email" errors={errors} />
            </div>
            <div className="field">
              <label htmlFor="password">{t('auth.password')}</label>
              {/* EXT-02 §7 : œil, jauge de force, règles de la politique cochées en direct */}
              <PasswordInput
                id="password"
                autoComplete="new-password"
                name="new-password"
                required
                value={password}
                onFocus={() => setPwTouched(true)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setPwRefused('');
                  setPwFailed(false);
                }}
                aria-describedby={
                  [pwRefused && 'password-error', pwShown && 'password-rules'].filter(Boolean).join(' ') ||
                  undefined
                }
                aria-invalid={pwFailed || pwRefused ? true : undefined}
              />
              <PasswordMeter password={password} />
              <PasswordError id="password-error">{pwRefused}</PasswordError>
              <PasswordRules id="password-rules" password={password} shown={pwShown} failed={pwFailed} />
            </div>
            <label className="check auth-consent">
              <input
                type="checkbox"
                id="consent"
                required
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                  setErrors((x) => ({ ...x, consent: '' }));
                }}
                {...fieldA11y('consent', errors)}
              />
              {/* Pages légales ouvertes dans un nouvel onglet */}
              <span className="muted">
                <Trans
                  i18nKey="auth.consent"
                  components={{
                    terms: <a href="#/legal/terms" target="_blank" rel="noopener" />,
                    privacy: <a href="#/legal/privacy" target="_blank" rel="noopener" />,
                  }}
                />
              </span>
            </label>
            <MkFieldError id="consent" errors={errors} />
            <button className="btn btn-primary btn-lg btn-block auth-submit" type="submit" disabled={busy}>
              {t('auth.signUp')}
            </button>
          </form>
        </>
      )}
      <p className="muted auth-switch auth-switch--signup">
        {t('auth.hasAccount')} <Link to="/login">{t('auth.loginLink')}</Link>
      </p>
    </AuthLayout>
  );
}
