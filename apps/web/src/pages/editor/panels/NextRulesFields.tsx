import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Braces, CircleAlert, CornerDownRight, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { Help } from '../../../components/inspector/Inspector';
import { useVarCatalog } from '../../../lib/varCatalog';
import type { ChoiceAction, RuleCond } from '@flowdsiml/manifest';
import { Button, Select } from '@flowdsiml/ui';
import type { DemoEditor } from '../useDemoEditor';
import { asAction, asStepOptions, type StepRow } from '../types';
import { isDead } from '../branch';
import { loopsWithoutExit } from '../reachability';
import {
  MAX_COND_RULES,
  condRules,
  missingDest,
  newRule,
  opsFor,
  withCondRules,
  type CondRule,
} from '../rules';
import { DestinationSelect } from './DestinationSelect';

const ICON = { size: 16, 'aria-hidden': true } as const;

/** Valeur du select « Si » : « var:<clé> », « answer:<étape> », « score » ou « ab ». */
const sourceValue = (c: RuleCond) =>
  c.source === 'var' ? `var:${c.key ?? ''}` : c.source === 'answer' ? `answer:${c.stepId ?? ''}` : c.source;

/**
 * L25-10 : section « Suite de l'étape » du panneau Étape. Règles « Si … alors aller à » (variable,
 * réponse à une étape, score du quiz, variante A/B ; opérateurs en liste fermée), « Sinon, aller à »
 * toujours présent, 8 règles au plus. Destination manquante : erreur (publication bloquée) ; boucle
 * sans sortie : alerte non bloquante.
 */
export function NextRulesFields({
  editor,
  step,
  index,
  readOnly,
}: {
  editor: DemoEditor;
  step: StepRow;
  index: number;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  // Une variable n'a qu'un libellé : celui du catalogue (« Nom de l’entreprise »), comme ailleurs
  const catalog = useVarCatalog(editor.variables);
  const opts = asStepOptions(step.options);
  const rules = condRules(opts);
  const elseAction: ChoiceAction = opts.rulesElse ?? { type: 'next' };
  const stepIds = new Set(editor.steps.map((s) => s.id));
  const chapterIds = new Set(editor.chapters.map((c) => c.id));
  const menus = editor.steps
    .map((s, j) => ({ s, j, labels: asStepOptions(s.options).choices.map((c) => c.label) }))
    .filter(({ s, labels }) => s.id !== step.id && labels.length > 0);

  const save = (next: CondRule[], elseA: ChoiceAction = elseAction) =>
    editor.updateStep(step.id, {
      options: {
        ...opts,
        ...withCondRules(opts, next),
        rulesElse: elseA.type === 'next' ? undefined : elseA,
      } as unknown as StepRow['options'],
    });
  const setRule = (k: number, patch: Partial<CondRule>) =>
    save(rules.map((r, j) => (j === k ? { ...r, ...patch } : r)));
  const setCond = (k: number, patch: Partial<RuleCond>) =>
    setRule(k, { cond: { ...rules[k]!.cond, ...patch } });

  function setSource(k: number, v: string) {
    const [src, id] = v.split(':') as [RuleCond['source'], string | undefined];
    const ops = opsFor(src);
    const cur = rules[k]!.cond;
    const cond: RuleCond = {
      source: src,
      op: ops.includes(cur.op) ? cur.op : ops[0]!,
      value: src === 'ab' ? 'B' : src === 'answer' ? (menus.find((m) => m.s.id === id)?.labels[0] ?? '') : '',
      ...(src === 'var' ? { key: id } : {}),
      ...(src === 'answer' ? { stepId: id } : {}),
    };
    setRule(k, { cond });
  }

  const loops = useMemo(
    () =>
      loopsWithoutExit(
        editor.steps.map((s) => ({
          id: s.id,
          chapterId: s.chapter_id,
          options: asStepOptions(s.options),
          hotspotActions: editor.hotspots.filter((h) => h.step_id === s.id).map((h) => asAction(h.action)),
        })),
      ),
    [editor.steps, editor.hotspots],
  );

  function valueField(r: CondRule, k: number) {
    const label = t('editor.rules.value', { n: k + 1 });
    if (r.cond.source === 'ab')
      return (
        <Select
          aria-label={label}
          disabled={readOnly}
          value={r.cond.value}
          onChange={(e) => setCond(k, { value: e.target.value })}
        >
          <option value="A">A</option>
          <option value="B">B</option>
        </Select>
      );
    const menu = r.cond.source === 'answer' ? menus.find((m) => m.s.id === r.cond.stepId) : undefined;
    if (menu && (r.cond.op === 'is' || r.cond.op === 'isNot'))
      return (
        <Select
          aria-label={label}
          disabled={readOnly}
          value={r.cond.value}
          onChange={(e) => setCond(k, { value: e.target.value })}
        >
          {menu.labels.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </Select>
      );
    return (
      <input
        className="fd-input"
        aria-label={label}
        disabled={readOnly}
        maxLength={200}
        inputMode={
          r.cond.source === 'score' || r.cond.op === 'lt' || r.cond.op === 'gt' ? 'decimal' : undefined
        }
        placeholder={t('editor.rules.valuePh')}
        value={r.cond.value}
        onChange={(e) => setCond(k, { value: e.target.value })}
      />
    );
  }

  return (
    <section className="sec panel-group rules-sec" aria-labelledby={`nr-${step.id}`}>
      {/* INSPECTOR-01 v1.1 : titre « Règles » (le panneau porte déjà « Suite du parcours »), aides derrière « ? »,
          compte des règles à droite */}
      <div className="sec-title">
        <h2 className="insp-h" id={`nr-${step.id}`}>
          {t('editor.rules.titleShort')}
        </h2>
        <Help text={`${t('editor.rules.intro')} ${t('editor.rules.help')}`} />
        <span className="insp-scope">
          {rules.length} / {MAX_COND_RULES}
        </span>
      </div>
      {rules.map((r, k) => {
        const missing = missingDest(r.goto);
        const dead = !missing && isDead(r.goto, stepIds, chapterIds);
        const errId = `nr-err-${step.id}-${k}`;
        return (
          <div key={k} className="br-rule" role="group" aria-label={t('editor.rules.group', { n: k + 1 })}>
            <div className="br-head">
              <b>{t('editor.rules.group', { n: k + 1 })}</b>
              {!readOnly && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 />}
                  aria-label={t('editor.rules.remove', { n: k + 1 })}
                  title={t('editor.rules.remove', { n: k + 1 })}
                  onClick={() => save(rules.filter((_, j) => j !== k))}
                />
              )}
            </div>
            {/* Planche v1.1 : « Si Nom de l’entreprise ▾ » et « est ▾ » sur une ligne, la valeur dessous */}
            <div className="br-row br-if">
              <span className="br-pre">
                <span className="br-k" aria-hidden="true">
                  {t('editor.rules.if')}
                </span>
                {/* L46 (maquette 2c1577f5) : « Si Nom de l'entreprise » : la variable en pastille, jamais sa clé */}
                <Select
                  className={`nr-src${r.cond.source === 'var' ? ' is-var' : ''}`}
                  aria-label={t('editor.rules.source', { n: k + 1 })}
                  disabled={readOnly}
                  value={sourceValue(r.cond)}
                  onChange={(e) => setSource(k, e.target.value)}
                  options={[
                    ...editor.variables.map((v) => ({
                      value: `var:${v.key}`,
                      label: catalog.find((c) => c.key === v.key)?.label ?? v.key,
                      icon: <Braces />,
                    })),
                    ...(r.cond.source === 'var' && !editor.variables.some((v) => v.key === r.cond.key)
                      ? [{ value: sourceValue(r.cond), label: t('variables.deleted'), icon: <Braces /> }]
                      : []),
                    ...menus.map(({ s, j }) => ({
                      value: `answer:${s.id}`,
                      label: t('editor.rules.src_answer', { n: j + 1 }),
                    })),
                    { value: 'score', label: t('editor.rules.src_score') },
                    { value: 'ab', label: t('editor.rules.src_ab') },
                  ]}
                />
              </span>
              <Select
                className="nr-op"
                aria-label={t('editor.rules.op', { n: k + 1 })}
                disabled={readOnly}
                value={r.cond.op}
                onChange={(e) => setCond(k, { op: e.target.value as RuleCond['op'] })}
              >
                {opsFor(r.cond.source).map((o) => (
                  <option key={o} value={o}>
                    {t(`editor.rules.op_${o}`)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="br-row nr-cond">{valueField(r, k)}</div>
            {/* Connexité : la flèche relie la condition à sa destination */}
            <div className="br-row br-then">
              <span className="br-k">
                <CornerDownRight aria-hidden="true" />
                {t('editor.rules.then')}
              </span>
              <span aria-describedby={missing ? errId : undefined}>
                <DestinationSelect
                  editor={editor}
                  index={index}
                  readOnly={readOnly}
                  label={t('editor.rules.dest', { n: k + 1 })}
                  action={r.goto}
                  dead={dead}
                  onChange={(goto) => setRule(k, { goto })}
                />
              </span>
            </div>
            {missing && (
              <p className="field-error br-err" id={errId}>
                <CircleAlert aria-hidden="true" />
                {t('editor.rules.missingShort')}
              </p>
            )}
          </div>
        );
      })}
      {!readOnly && (
        <button
          type="button"
          className="btn btn-sm line btn-block"
          disabled={rules.length >= MAX_COND_RULES}
          onClick={() => save([...rules, newRule(editor.variables[0]?.key ?? null)])}
        >
          <Plus aria-hidden="true" />
          {t('editor.rules.add')}
        </button>
      )}
      {/* « Sinon » : sa propre sous-section, sous le filet */}
      <div className="br-else">
        <div className="sec-title">{t('editor.rules.elseShort')}</div>
        <div className="br-row br-then">
          <span className="br-k">
            <CornerDownRight aria-hidden="true" />
            {t('editor.rules.goTo')}
          </span>
          <DestinationSelect
            editor={editor}
            index={index}
            readOnly={readOnly}
            label={t('editor.rules.elseDest')}
            action={elseAction}
            dead={isDead(elseAction, stepIds, chapterIds)}
            onChange={(a) => save(rules, a)}
          />
        </div>
      </div>
      {rules.length > 0 && loops.includes(index) && (
        <div className="fd-alert fd-alert--warning" role="status">
          <TriangleAlert {...ICON} />
          <div>{t('editor.rules.loop')}</div>
        </div>
      )}
    </section>
  );
}
