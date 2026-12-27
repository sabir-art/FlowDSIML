/** P2-3 : étapes masquées dans le bilan de la fenêtre Publier. Information, rien n'y bloque la publication. */
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { EyeOff, Info } from 'lucide-react';
import type { HiddenNote } from './hiddenSteps';

export function HiddenNotes({ notes, onSee }: { notes: HiddenNote[]; onSee: (stepIndex: number) => void }) {
  const { t } = useTranslation();
  const k = 'editor.hiddenStep.publish';
  const text = (x: HiddenNote) => {
    switch (x.kind) {
      case 'steps':
        return t(`${k}.steps`, { count: x.list.length });
      case 'form':
        return t(`${k}.form`, { n: x.step });
      case 'cond':
        return t(x.only ? `${k}.cond` : `${k}.condSome`, { n: x.step, on: x.on });
      case 'cover':
        return t(`${k}.cover`, { n: x.step, to: x.to });
      default: {
        const from = t(`${k}.${x.kind}`, { n: x.from, label: x.label || t(`${k}.next`) });
        if (x.to !== null) return t(`${k}.goes`, { from, to: x.to });
        return t(x.kind === 'link' ? `${k}.nowhere` : `${k}.ends`, { from });
      }
    }
  };
  const see = (x: HiddenNote) => (x.kind === 'steps' ? x.list : x.kind === 'form' ? [x.step] : []);
  return notes.map((x, i) => {
    const list = see(x);
    return (
      <li key={i}>
        {x.kind === 'steps' ? <EyeOff aria-hidden="true" /> : <Info aria-hidden="true" />}
        <span>
          {text(x)}
          {list.map((n) => (
            <Fragment key={n}>
              {' · '}
              <button
                type="button"
                className="mk-link-inline"
                aria-label={t('editor.todo.seeStep', { n })}
                onClick={() => onSee(n - 1)}
              >
                {list.length > 1 ? t('editor.gdpr.scrollStep', { n }) : t('editor.todo.see')}
              </button>
            </Fragment>
          ))}
        </span>
      </li>
    );
  });
}
