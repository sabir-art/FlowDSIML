import { CircleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert } from '@flowdsiml/ui';
import { updateUser } from './api';
import { check, useAction } from '../../lib/useAction';
import { passwordErrorMessage } from '../../lib/errors';
import {
  PasswordError,
  PasswordMatch,
  PasswordMeter,
  PasswordRules,
  passwordAccepted,
} from '../../components/PasswordField';
import { PasswordInput } from '@flowdsiml/ui/password-react';
import { useAuth } from '../../auth/AuthProvider';
import { AuthLayout } from './AuthLayout';
import { Loading } from '../../components/guards';

/** Nouveau mot de passe : mêmes composants que Connexion et Inscription (revue du 31/12, L1-01). */
export function ResetPassword() {
  const { t } = useTranslation();
  const { loading, user } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, error, run } = useAction();
  /** EXT-02 §7 : erreur sous le champ (refus du serveur), règles en échec, confirmation. */
  const [pwError, setPwError] = useState('');
  const [failed, setFailed] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [touched, setTouched] = useState(false);

  const rulesShown = touched || !!password || failed;

  if (loading) return <Loading />;
  if (!user)
    return (
      <AuthLayout title={t('auth.resetTitle')}>
        <Alert kind="error">{t('auth.resetLinkInvalid')}</Alert>
        <Link to="/forgot-password">{t('auth.sendResetLink')}</Link>
      </AuthLayout>
    );

  const refuse = (message: string) => {
    setPwError(message);
    setFailed(true);
    document.getElementById('password')?.focus();
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    // Règle manquante : la liste la montre, sans phrase en double (r109 C1)
    if (!passwordAccepted(password)) return refuse('');
    if (password !== confirm) {
      setMismatch(true);
      document.getElementById('confirm')?.focus();
      return;
    }
    const ok = await run(async () => {
      const res = await updateUser({ password });
      const refused = res.error && passwordErrorMessage(t, res.error, password);
      if (refused) {
        refuse(refused);
        return false;
      }
      check(res);
      return true;
    });
    if (ok) navigate('/', { replace: true });
  }

  return (
    <AuthLayout title={t('auth.resetTitle')} subtitle={t('auth.resetSubtitle')}>
      <form className="auth-fields" onSubmit={submit} noValidate>
        {error && (
          <div className="alert alert-danger" role="alert">
            <CircleAlert aria-hidden="true" />
            {error}
          </div>
        )}
        <div className="field">
          <label htmlFor="password">{t('auth.password')}</label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            name="new-password"
            required
            value={password}
            aria-invalid={failed ? true : undefined}
            aria-describedby={
              [pwError && 'password-error', rulesShown && 'password-rules'].filter(Boolean).join(' ') ||
              undefined
            }
            onFocus={() => setTouched(true)}
            onChange={(e) => {
              setPassword(e.target.value);
              setPwError('');
              setFailed(false);
              setMismatch(false);
            }}
          />
          <PasswordMeter password={password} />
          <PasswordError id="password-error">{pwError}</PasswordError>
          <PasswordRules id="password-rules" password={password} shown={rulesShown} failed={failed} />
        </div>
        <div className="field">
          <label htmlFor="confirm">{t('password.confirmLabel')}</label>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            name="confirm-password"
            required
            value={confirm}
            aria-invalid={mismatch ? true : undefined}
            aria-describedby={mismatch ? 'confirm-error' : confirm ? 'confirm-rule' : undefined}
            onChange={(e) => {
              setConfirm(e.target.value);
              setMismatch(false);
            }}
          />
          <PasswordError id="confirm-error">{mismatch ? t('password.mismatch') : ''}</PasswordError>
          {!mismatch && <PasswordMatch id="confirm-rule" password={password} confirm={confirm} />}
        </div>
        <button className="btn btn-primary btn-lg btn-block auth-submit" type="submit" disabled={busy}>
          {t('auth.updatePassword')}
        </button>
      </form>
    </AuthLayout>
  );
}
