/**
 * PB-01 (docs/ux/propositions/publier-partager) : « Qui pourra voir la démo ? » dans la fenêtre Publier, en cartes
 * radio. Deux choix, plus l'accès actuel quand la démo est déjà réservée (domaine e-mail, invitation). Rien n'est
 * enregistré ici : l'accès choisi est posé à la publication, avant la mise en ligne.
 */
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { PasswordField } from '../share/PasswordField';

export type Audience = 'link' | 'password' | 'invite' | 'domain';
/** Longueur minimale du mot de passe d'une démo (contrôlée aussi par la base). */
export const PASSWORD_MIN = 8;

export function PublishAudience({
  current,
  value,
  onChange,
  domains,
  offReason,
  password,
  onPassword,
  passwordSet,
  onOther,
}: {
  /** Accès actuel de la démo (« Toute personne avec le lien » si rien n'est réglé). */
  current: Audience;
  value: Audience;
  onChange: (v: Audience) => void;
  /** Domaines de l'accès « Par domaine e-mail », prêts à afficher (« ml-exemple.fr et @ml-voisine.fr » : le premier « @ » est dans le texte). */
  domains: string;
  /** Raison pour laquelle un accès ne peut pas être choisi (règles de l'espace, liens publics désactivés). */
  offReason: (a: Audience) => string | null;
  password: string;
  onPassword: (v: string) => void;
  /** Un mot de passe est déjà enregistré : il est gardé si le champ reste vide. */
  passwordSet: boolean;
  /** « Autres réglages d'accès » : Partager › Accès. */
  onOther: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const list: Audience[] = ['link', 'password'];
  if (!list.includes(current)) list.push(current);
  const text = (a: Audience) => {
    if (a === 'domain')
      return {
        name: t('access.mode.domain'),
        help: domains ? t('editor.gdpr.audDomainHelp', { domains }) : t('access.modeHelp.domain'),
      };
    if (a === 'invite') return { name: t('access.mode.invite'), help: t('access.modeHelp.invite') };
    return { name: t(`access.mode.${a}`), help: t(`editor.gdpr.aud.${a}`) };
  };
  return (
    <fieldset className="gdpr-aud">
      <legend>{t('editor.gdpr.who')}</legend>
      {list.map((a) => {
        const { name, help } = text(a);
        const off = offReason(a);
        return (
          <div key={a} className={`gdpr-opt${value === a ? ' is-on' : ''}${off ? ' is-off' : ''}`}>
            <label className="gdpr-opt__row">
              <input
                type="radio"
                name={`${id}-aud`}
                value={a}
                checked={value === a}
                disabled={!!off && value !== a}
                aria-describedby={`${id}-${a}`}
                onChange={() => onChange(a)}
              />
              <span className="gdpr-opt__tx">
                <b>{name}</b>
                <span id={`${id}-${a}`}>{off ?? help}</span>
              </span>
            </label>
            {a === 'password' && value === 'password' && (
              <div className="mk gdpr-opt__cfg">
                <label htmlFor="acc-pw">{t('access.password')}</label>
                <PasswordField
                  value={password}
                  onChange={onPassword}
                  placeholder={passwordSet ? t('access.pwKeep') : ''}
                  describedBy={`${id}-pw`}
                />
                <span className="fd-help" id={`${id}-pw`}>
                  {t('access.pwHelp')}
                </span>
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="mk-link-inline gdpr-aud__other" onClick={onOther}>
        {t('publish.otherAccess')}
      </button>
    </fieldset>
  );
}
