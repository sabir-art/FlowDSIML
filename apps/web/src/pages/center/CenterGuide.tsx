import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { Button } from '@flowdsiml/ui';
import './center-guide.css';

/** État d'une étape du guide : faite, à faire maintenant, plus tard, ou à surveiller (r126). */
export type GuideStep = 'done' | 'now' | 'later' | 'warn';

/**
 * Centre de formation, guide v2 (centre-formation-clarte §2.4 et §2.4 bis) : les 3 étapes du cycle (créer une
 * formation, la rendre visible, publier le centre). La première étape non faite est « à faire maintenant ».
 */
export function guideSteps(s: { courses: number; publishable: boolean; published: boolean }): GuideStep[] {
  const visible = s.courses > 0 && s.publishable;
  // r126 : « Publiez le centre » n'est fait qu'avec au moins une formation visible
  const done = [s.courses > 0, s.publishable, s.published && visible];
  const now = done.indexOf(false);
  return done.map((d, i) => (d ? 'done' : i === 2 && s.published ? 'warn' : i === now ? 'now' : 'later'));
}

const hiddenKey = (user: string, ws: string) => `fd.center.guide.hidden.${user}.${ws}`;

/** Choix « Masquer le guide », gardé par personne et par espace (préférence du navigateur). */
export function useGuideHidden(user: string | undefined, ws: string) {
  const key = user && ws ? hiddenKey(user, ws) : '';
  const [hidden, setHidden] = useState(() => {
    try {
      return !!key && localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  // « Rouvrir le guide du centre » dans l'aide de la page
  useEffect(() => {
    const reopen = () => {
      setHidden(false);
      try {
        if (key) localStorage.removeItem(key);
      } catch {
        /* stockage indisponible */
      }
    };
    window.addEventListener('fd:center-guide', reopen);
    return () => window.removeEventListener('fd:center-guide', reopen);
  }, [key]);
  const hide = () => {
    setHidden(true);
    try {
      if (key) localStorage.setItem(key, '1');
    } catch {
      /* stockage indisponible : le guide reste masqué jusqu'au rechargement */
    }
  };
  return { hidden, hide };
}

/** Identifiant de l'étape « à faire maintenant » : il explique pourquoi « Publier le centre » est inactif. */
export const GUIDE_NOW_ID = 'cfg-why';

export function CenterGuide({
  steps,
  onManage,
  onCreate,
  onHide,
}: {
  steps: GuideStep[];
  onManage: () => void;
  onCreate: () => void;
  onHide: () => void;
}) {
  const { t } = useTranslation();
  const b = { b: <b /> };

  // Les 3 étapes faites : une seule ligne, avec « Gérer les formations » et « Masquer le guide »
  if (steps.every((s) => s === 'done'))
    return (
      <section className="cfg-guide cfg-guide--done" aria-label={t('center.guide.label')}>
        <span className="cfg-guide__ok" aria-hidden="true">
          <Check />
        </span>
        <p className="cfg-guide__all">
          <Trans i18nKey="center.guide.allDone" components={b} />
        </p>
        <span className="cfg-guide__acts">
          <Button onClick={onManage}>{t('center.guide.manage')}</Button>
          <Button variant="ghost" onClick={onHide}>
            {t('center.guide.hide')}
          </Button>
        </span>
      </section>
    );

  const empty = steps[0] === 'now';
  return (
    <section className="cfg-guide" aria-label={t('center.guide.label')}>
      <p className="cfg-guide__intro">{t('center.guide.intro')}</p>
      <ol className="cfg-guide__steps">
        {steps.map((s, i) => {
          const n = i + 1;
          return (
            <li
              key={n}
              className={`cfg-guide__step is-${s}`}
              id={s === 'now' ? GUIDE_NOW_ID : undefined}
              aria-current={s === 'now' ? 'step' : undefined}
            >
              <span className="cfg-guide__num" aria-hidden="true">
                {s === 'done' ? <Check /> : n}
              </span>
              <span className="cfg-guide__txt">
                <b className="cfg-guide__title">{t(`center.guide.step${n}Title`)}</b>
                {/* L'état est écrit, pas seulement porté par la couleur */}
                {s === 'later' ? (
                  <span className="sr-only">{t('center.guide.later')}</span>
                ) : (
                  <span className={`cfg-guide__state is-${s}`}>
                    {t(
                      s === 'done'
                        ? 'center.guide.done'
                        : s === 'warn'
                          ? 'center.guide.warnEmpty'
                          : 'center.guide.now',
                    )}
                  </span>
                )}
                <span className="cfg-guide__help">
                  <Trans i18nKey={`center.guide.step${n}Help`} components={b} />
                </span>
              </span>
              {n === 1 && (
                <span className="cfg-guide__act">
                  {empty ? (
                    <Button variant="primary" onClick={onCreate}>
                      {t('center.guide.create')}
                    </Button>
                  ) : (
                    <Button onClick={onManage}>{t('center.guide.manage')}</Button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
