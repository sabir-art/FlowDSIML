import { CircleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BackButton } from '@flowdsiml/ui';
import { authRedirect } from '../../lib/supabase';
import { resetPasswordForEmail } from './api';
import { check, useAction } from '../../lib/useAction';
import { fieldA11y, focusFirstError, validateForm, type FieldErrors } from '../../lib/validation';
import { AuthLayout, MkFieldError } from './AuthLayout';

/** Mot de passe oublié : mêmes composants que Connexion (revue du 31/12, L1-01), retour en haut du formulaire (L1-02). */
export function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, success, run } = useAction({ inline: true });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const errs = validateForm(form, t);
    setErrors(errs);
    if (focusFirstError(form, errs)) return;
    await run(
      async () => check(await resetPasswordForEmail(email, { redirectTo: authRedirect('/reset-password') })),
      t('auth.resetSent'),
    );
  }

  return (
    <AuthLayout
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSubtitle')}
      lead={
        <BackButton
          as={Link}
          to="/login"
          label={t('auth.backLogin')}
          ariaLabel={t('auth.backLoginAria')}
          className="auth-back"
        />
      }
    >
      <form className="auth-fields" onSubmit={submit} noValidate>
        {error && (
          <div className="alert alert-danger" role="alert">
            <CircleAlert aria-hidden="true" />
            {error}
          </div>
        )}
        {success && (
          <div className="alert alert-success" role="status">
            {success}
          </div>
        )}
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
        <button className="btn btn-primary btn-lg btn-block auth-submit" type="submit" disabled={busy}>
          {t('auth.sendResetLink')}
        </button>
      </form>
    </AuthLayout>
  );
}
