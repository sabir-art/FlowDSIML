import type { KeyboardEvent } from 'react';
import { Droplet, Eye, EyeOff, Info, MousePointerClick, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { isIgnored, setIgnored, usePageNames } from '../missedNames';
import { asOps, changeOp, frameSend, removeOp, shortTrail, useHtmlEdit } from './htmlModel';

const EFFECTS = ['blur', 'hide'] as const;
const SCOPES = ['step', 'all'] as const;

/** Flèches d'un groupe de boutons radio : changent le choix et déplacent le focus (COMP-01). */
function radioKey<T>(e: KeyboardEvent<HTMLElement>, list: readonly T[], i: number, pick: (v: T) => void) {
  const d =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -1
        : 0;
  if (!d) return;
  e.preventDefault();
  // Les flèches règlent l'élément, pas l'étape (raccourci de l'éditeur)
  e.stopPropagation();
  const n = (i + d + list.length) % list.length;
  pick(list[n]!);
  const group = e.currentTarget.parentElement;
  requestAnimationFrame(() => (group?.children[n] as HTMLElement | undefined)?.focus());
}

/**
 * r087 (b) (retours éditeur du 16/12) : « Flou ou masque » sur une étape HTML. On choisit des éléments, pas des
 * rectangles : un clic dans la page floute l'élément (opération `blur`). Le panneau liste les éléments floutés ou
 * masqués de l'étape ; « Élément choisi » règle l'effet et la portée, comme la barre d'actions.
 */
export function HtmlBlurPanel({
  editor,
  step,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const ed = useHtmlEdit(step.id);
  const items = asOps(step.html_ops).filter((o) => o.op === 'blur' || o.op === 'hide');
  // ED-07 : noms de la page que l'auteur a choisi de laisser lisibles
  const left = usePageNames(editor, step).filter((n) => isIgnored(step, n));
  const chosen = ed.selected ? items.find((o) => o.sel === ed.selected?.sel) : undefined;
  const label = (before: string | undefined, sel: string) => {
    const text = (before ?? '').replace(/\s+/g, ' ').trim();
    return text
      ? t('editor.blurTool.quoted', { text: text.length > 60 ? `${text.slice(0, 59)}…` : text })
      : shortTrail(sel);
  };
  const effect = chosen?.op === 'hide' ? 'hide' : 'blur';
  const scope = chosen?.scope === 'all' ? 'all' : 'step';
  const set = (next: { op: 'blur' | 'hide'; scope: 'step' | 'all' }) => {
    if (!chosen || readOnly || (next.op === effect && next.scope === scope)) return;
    changeOp(editor, step, chosen.id, next);
  };
  return (
    <div className="flo">
      <div className="flo-sec">
        <p className="flo-help">
          <MousePointerClick aria-hidden="true" />
          <span>{t('editor.blurTool.htmlHelp')}</span>
        </p>
      </div>
      <section className="flo-sec" aria-labelledby="flo-els">
        <h3 className="flo-h" id="flo-els">
          {t('editor.blurTool.elements')} <span className="flo-n">{items.length}</span>
        </h3>
        {items.length === 0 && <p className="flo-none">{t('editor.blurTool.noElement')}</p>}
        <ul className="flo-list">
          {items.map((o) => {
            const Icon = o.op === 'hide' ? EyeOff : Droplet;
            const on = chosen?.id === o.id;
            const remove = t(o.op === 'hide' ? 'editor.blurTool.unhide' : 'editor.blurTool.unblur');
            return (
              <li key={o.id} className={`flo-row${on ? ' is-sel' : ''}`}>
                <button
                  type="button"
                  className="flo-pick"
                  aria-pressed={on}
                  onClick={() => frameSend.current?.({ t: 'select', sel: o.sel })}
                >
                  <Icon aria-hidden="true" />
                  <span className="flo-t">{label(o.before, o.sel)}</span>
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm flo-del"
                    aria-label={remove}
                    data-tip={remove}
                    onClick={() => removeOp(editor, step, o.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {left.length > 0 && (
        <section className="flo-sec" aria-labelledby="flo-left">
          <h3 className="flo-h" id="flo-left">
            {t('editor.detect.ignoredTitle')} <span className="flo-n">{left.length}</span>
          </h3>
          <ul className="flo-list">
            {left.map((n) => (
              <li key={n} className="flo-row">
                <span className="flo-pick">
                  <Eye aria-hidden="true" />
                  <span className="flo-t">{t('editor.blurTool.quoted', { text: n })}</span>
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    className="mk-link-inline"
                    aria-label={t('editor.detect.restoreOf', { text: n })}
                    onClick={() =>
                      editor.batch(() =>
                        editor.updateStep(step.id, { element_meta: setIgnored(step, n, false) }),
                      )
                    }
                  >
                    {t('editor.detect.restore')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {chosen && (
        <section className="flo-sec" aria-labelledby="flo-chosen">
          <h3 className="flo-h" id="flo-chosen">
            {t('editor.blurTool.chosen')}
          </h3>
          <div className="flo-f">
            <span id="flo-effect">{t('editor.blurTool.effect')}</span>
            <div className="fd-segmented blur-seg" role="radiogroup" aria-labelledby="flo-effect">
              {EFFECTS.map((v, i) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={effect === v}
                  tabIndex={effect === v ? 0 : -1}
                  disabled={readOnly}
                  onClick={() => set({ op: v, scope })}
                  onKeyDown={(e) => radioKey(e, EFFECTS, i, (x) => set({ op: x, scope }))}
                >
                  {t(`editor.blurTool.${v}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="flo-f">
            <span id="flo-scope">{t('editor.blurTool.applyTo')}</span>
            <div className="fd-segmented blur-seg" role="radiogroup" aria-labelledby="flo-scope">
              {SCOPES.map((v, i) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={scope === v}
                  tabIndex={scope === v ? 0 : -1}
                  disabled={readOnly}
                  onClick={() => set({ op: effect, scope: v })}
                  onKeyDown={(e) => radioKey(e, SCOPES, i, (x) => set({ op: effect, scope: x }))}
                >
                  {t(v === 'step' ? 'editor.blurTool.applyStep' : 'editor.blurTool.applyAll')}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
      <div className="flo-sec">
        <div className="flo-note">
          <Info aria-hidden="true" />
          <span>{t('editor.blurTool.htmlNote')}</span>
        </div>
      </div>
      {!readOnly && <p className="flo-foot">{t('editor.blurTool.htmlFoot')}</p>}
    </div>
  );
}
