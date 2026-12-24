/**
 * EXT-02 §7 : pièces qu'on compose avec le champ de mot de passe commun (`PasswordInput` de
 * @flowdsiml/ui/password-react, avec son œil) :
 *  - jauge de force à 4 segments, indicative ;
 *  - règles de la politique (lib/passwordPolicy.ts) cochées en direct ;
 *  - erreur sous le champ : une phrase qui dit quoi faire, pour ce que les règles ne disent pas (refus du serveur).
 * Le serveur reste juge : rien ici ne désactive le bouton d'envoi.
 */
import { Circle, CircleAlert, CircleCheck, CircleX } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PASSWORD_POLICY, passwordRules } from '../lib/passwordPolicy';
import { passwordStrength } from '../lib/validation';

const LEVELS: readonly string[] = ['weak', 'medium', 'good', 'strong'];

/** Jauge de force : Faible (1 segment), Moyen (2), Bon (3), Fort (4). Elle informe, elle ne bloque pas. */
export function PasswordMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  // EXT-02 §7.3 : la jauge apparaît au premier caractère, quand elle a quelque chose à dire
  if (!password) return null;
  // Tant qu'une règle de la politique manque, la jauge s'arrête à « Faible » : elle ne dit jamais
  // « Moyen » d'un mot de passe que le serveur refuse
  const level = passwordRules(password).every((r) => r.ok) ? Math.max(1, passwordStrength(password)) : 0;
  return (
    <div className="fd-pw-meter" data-level={level < 0 ? undefined : LEVELS[level]}>
      {/* §18.6 : segments d'une même jauge, accolés à 4 px */}
      <span className="fd-pw-meter__bar" aria-hidden="true" data-gap-exempt="">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i <= level ? 'is-on' : undefined} />
        ))}
      </span>
      <span className="fd-pw-meter__label">
        {level >= 0 && (
          <>
            <span className="sr-only">{t('password.strength')} </span>
            {t(`password.level.${LEVELS[level]}`)}
          </>
        )}
      </span>
    </div>
  );
}

function Rule({ state, children }: { state: 'ok' | 'todo' | 'failed'; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <li className={`fd-pw-rule is-${state}`}>
      {state === 'ok' ? (
        <CircleCheck aria-hidden="true" />
      ) : state === 'failed' ? (
        <CircleX aria-hidden="true" />
      ) : (
        <Circle aria-hidden="true" />
      )}
      <span>
        {children}
        <span className="sr-only"> : {t(state === 'ok' ? 'password.met' : 'password.unmet')}</span>
      </span>
    </li>
  );
}

/** Toutes les règles de la politique sont-elles tenues ? (le serveur reste juge) */
export const passwordAccepted = (password: string) => passwordRules(password).every((r) => r.ok);

/**
 * Règles de la politique, une ligne chacune, dès que le champ prend le focus (`shown`). `failed` : un envoi vient
 * d'être refusé, les règles manquantes passent en erreur ; la liste suffit, aucune phrase ne les répète (r109 C1).
 * Une seule annonce, à la soumission : le nombre de règles non tenues. Sa région existe avant la liste, sinon un
 * lecteur d'écran ne lirait pas le premier message.
 */
export function PasswordRules({
  id,
  password,
  shown,
  failed,
}: {
  id: string;
  password: string;
  shown: boolean;
  failed?: boolean;
}) {
  const { t } = useTranslation();
  const rules = passwordRules(password);
  const missing = rules.filter((r) => !r.ok).length;
  return (
    <>
      {shown && (
        <ul id={id} className="fd-pw-rules" role="list">
          {rules.map((r) => (
            <Rule key={r.rule} state={r.ok ? 'ok' : failed ? 'failed' : 'todo'}>
              {t(`password.rule.${r.rule}`, { min: PASSWORD_POLICY.minLength })}
            </Rule>
          ))}
        </ul>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {failed && missing > 0 ? t('password.missing', { count: missing }) : ''}
      </span>
    </>
  );
}

/** Règle unique de la confirmation, visible dès qu'on y tape. */
export function PasswordMatch({ id, password, confirm }: { id: string; password: string; confirm: string }) {
  const { t } = useTranslation();
  if (!confirm) return null;
  return (
    <ul id={id} className="fd-pw-rules" role="list">
      <Rule state={confirm === password ? 'ok' : 'todo'}>{t('password.match')}</Rule>
    </ul>
  );
}

/** Erreur sous le champ (refus du serveur, confirmation) : une phrase qui dit quoi faire. */
export function PasswordError({ id, children }: { id: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="fd-pw-error" role="alert">
      <CircleAlert aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
