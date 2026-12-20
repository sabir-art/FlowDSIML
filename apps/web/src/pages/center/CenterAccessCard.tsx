import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@flowdsiml/ui';
import { PasswordInput } from '@flowdsiml/ui/password-react';
import { check } from '../../lib/useAction';
import { useToast } from '../../components/Toast';
import { SHOW_SOON } from '../../lib/bientot';
import { setCenterAccess, setCenterPassword } from './api';

const ICON = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const;

/** Centre › Accès : lien ouvert ou mot de passe, et choix du mot de passe. */
export function CenterAccessCard({
  ws,
  row,
  slugUsable,
  run,
  reload,
  saveDraftNow,
}: {
  ws: string;
  /** Centre enregistré : mode d'accès et date du mot de passe (absent tant que rien n'est enregistré). */
  row: { access_mode: string; password_changed_at: string | null } | null;
  slugUsable: boolean;
  run: (fn: () => Promise<void>) => Promise<unknown>;
  reload: () => Promise<void>;
  /** Enregistre le brouillon tout de suite (le mot de passe s'applique à un centre enregistré). */
  saveDraftNow: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const setMode = (mode: 'link' | 'password') =>
    void run(async () => {
      check(await setCenterAccess(ws, mode));
      await reload();
      toast(t('center.accessSaved'));
    });
  return (
    <section className="fd-card" aria-labelledby="c-acc">
      <div className="fd-card__head">
        <span className="fd-icon-chip">
          <ShieldCheck {...ICON} />
        </span>
        <h2 className="fd-card__title" id="c-acc">
          {t('center.access')}
        </h2>
      </div>
      <div className="acc" role="radiogroup" aria-labelledby="c-acc">
        <label>
          <input
            type="radio"
            name="c-acc"
            checked={(row?.access_mode ?? 'link') === 'link'}
            disabled={!row}
            onChange={() => setMode('link')}
          />
          <span>
            <b>{t('center.accessLink')}</b>
            <small>{t('center.accessLinkHint')}</small>
          </span>
        </label>
        <label>
          <input
            type="radio"
            name="c-acc"
            checked={row?.access_mode === 'password'}
            disabled={!row || !row.password_changed_at}
            onChange={() => setMode('password')}
          />
          <span>
            <b>{t('center.accessPassword')}</b>
            <small>
              {row?.password_changed_at ? t('center.accessPasswordSet') : t('center.accessPasswordHint')}
            </small>
          </span>
        </label>
        {/* r127 : « Par domaine e-mail » et « Sur invitation » pas encore disponibles, non rendus ;
            restent « Toute personne avec le lien » et « Avec un mot de passe », en deux colonnes */}
        {(SHOW_SOON ? (['domain', 'invite'] as const) : []).map((k) => (
          <label key={k} aria-disabled="true">
            <input type="radio" name="c-acc" disabled />
            <span>
              <b>{t(`center.access_${k}`)}</b>
              <span className="soon">{t('center.soon')}</span>
              <small>{t('center.needsMail')}</small>
            </span>
          </label>
        ))}
      </div>
      <form
        className="pw-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (password.length < 8) return;
          void run(async () => {
            await saveDraftNow();
            check(await setCenterPassword(ws, password));
            setPassword('');
            await reload();
            toast(t('center.passwordSaved'));
          });
        }}
      >
        {/* Libellé lié par id : l'œil, dans le champ, ne fait pas partie du nom du champ */}
        <div className="fd-field">
          <label className="fd-label" htmlFor="center-pw">
            {row?.password_changed_at ? t('center.passwordNew') : t('center.passwordLabel')}
          </label>
          <PasswordInput
            id="center-pw"
            autoComplete="new-password"
            minLength={8}
            maxLength={200}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={password.length < 8 || !slugUsable}>
          {t('center.passwordSave')}
        </Button>
      </form>
      <p className="fd-help cfg-help">{t('center.accessHelp')}</p>
    </section>
  );
}
