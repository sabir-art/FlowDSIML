import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Check, ChevronRight, GripVertical, Sparkles, TriangleAlert } from 'lucide-react';
import { Select } from '@flowdsiml/ui';
import { useToast } from '../../components/Toast';
import { useConsoleRole } from './shared';
import { type Provider, PROVIDER_LABEL, consoleAi } from './consoleAi';
import './console-ai-assistant.css';

type Tag = 'none' | 'recommended' | 'beta';
interface AsstRow {
  model: string;
  position: number;
  proposed: boolean;
  tag: Tag;
  label: string;
  provider: Provider;
  available: boolean;
}
/** L41 §4 (07/12) : une règle d'Auto par niveau d'effort, puis le repli pour les trois niveaux. */
const RULES = ['fast', 'balanced', 'deep', 'fallback'] as const;
type Rule = (typeof RULES)[number];
const LEVELS = ['fast', 'balanced', 'deep'] as const;
/** r104 : règles d'Auto dont le modèle n'est pas proposé, remontées à la page pour l'encart d'attention. */
export interface RuleWarn {
  rules: { rule: Rule; model: string }[];
  /** Modèle qu'Auto utilise en attendant (même remplaçant que le serveur). */
  fallback: string;
  /** Modèles proposés et utilisables, choix de « Remplacer par… ». */
  choices: { model: string; label: string }[];
  apply: (rule: Rule, model: string) => Promise<boolean>;
}
export type { Rule };
interface AsstState {
  models: AsstRow[];
  rules: Record<Rule, string>;
  /** r103 : modèles des fournisseurs compatibles, montrés mais pas encore proposables (agent, Auto). */
  customs?: Array<{ id: string; label: string; via: string }>;
}
/**
 * Spec UX §4 : modèles proposés dans l'assistant (ordre, case Proposer, étiquette), règles d'« Auto » par niveau
 * d'effort (maquette l41-auto-par-niveau) et aperçu du menu « Modèle et effort » tel que les utilisateurs le voient,
 * mis à jour en direct. Au moins un modèle coché.
 */
export function AssistantModels({
  onWarn,
  version,
}: {
  onWarn: (w: RuleWarn | null) => void;
  version: number;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const ro = useConsoleRole() !== 'admin';
  const [st, setSt] = useState<AsstState | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [lastHelp, setLastHelp] = useState<string | null>(null);
  useEffect(() => {
    void consoleAi<AsstState>('console_assistant').then((r) => r.ok && setSt(r.result));
  }, [version]);
  // Bandeau d'attention de la page : règles d'Auto dont le modèle n'est plus proposé. Clé manquante :
  // cette cause passe avant (le modèle n'est pas « non proposé », son fournisseur n'a pas de clé)
  const staleKey = st
    ? RULES.filter((r) => {
        if (st.rules[r] === 'next') return false;
        const m = st.models.find((x) => x.model === st.rules[r]);
        return m ? m.available && !m.proposed : true;
      }).join(',')
    : '';
  // r104 : l'encart de la page nomme le modèle visé et le repli, et remplace la règle sur place
  const warnKey = st
    ? JSON.stringify([
        staleKey,
        RULES.map((r) => st.rules[r]),
        st.models.map((m) => [m.model, m.label, m.proposed, m.available, m.tag]),
      ])
    : '';
  useEffect(() => {
    if (!st || !staleKey) return onWarn(null);
    const usable = st.models.filter((m) => m.proposed && m.available);
    onWarn({
      rules: (staleKey.split(',') as Rule[]).map((rule) => ({
        rule,
        model: st.models.find((m) => m.model === st.rules[rule])?.label ?? st.rules[rule],
      })),
      fallback: (usable.find((m) => m.tag === 'recommended') ?? usable[0])?.label ?? '',
      choices: usable.map((m) => ({ model: m.model, label: m.label })),
      apply: async (rule, model) => {
        if (ro) return false;
        const r = await consoleAi<AsstState & { old: string }>('console_auto_rule_set', { rule, model });
        if (!r.ok) {
          toast(t('console.ai.modelError'), undefined, { tone: 'warning' });
          return false;
        }
        setSt(r.result);
        return true;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- warnKey résume st et staleKey
  }, [warnKey, onWarn]);
  if (!st) return null;
  const save = async (models: AsstRow[], focusId?: string) => {
    if (ro) return;
    if (!models.some((m) => m.proposed)) return setLastHelp(t('console.ai.keepOne'));
    setLastHelp(null);
    setSt({ ...st, models });
    const r = await consoleAi<AsstState>('console_assistant_set', {
      models: models.map((m) => ({ model: m.model, proposed: m.proposed, tag: m.tag })),
    });
    if (!r.ok) {
      toast(r.error === 'LAST_MODEL' ? t('console.ai.keepOne') : t('console.ai.modelError'), undefined, {
        tone: 'warning',
      });
      return void consoleAi<AsstState>('console_assistant').then((x) => x.ok && setSt(x.result));
    }
    setSt(r.result);
    toast(t('console.ai.listSaved'));
    if (focusId) requestAnimationFrame(() => document.getElementById(focusId)?.focus());
  };
  const move = (i: number, to: number) => {
    if (to < 0 || to >= st.models.length || to === i) return;
    const next = [...st.models];
    const [x] = next.splice(i, 1);
    next.splice(to, 0, x!);
    void save(next, `ai-as-${to < i ? 'up' : 'down'}-${x!.model}`);
  };
  const setRule = async (rule: Rule, model: string) => {
    if (ro) return;
    const r = await consoleAi<AsstState & { old: string }>('console_auto_rule_set', { rule, model });
    if (!r.ok) return toast(t('console.ai.modelError'), undefined, { tone: 'warning' });
    setSt(r.result);
    toast(t('console.ai.ruleSaved'));
    requestAnimationFrame(() => document.getElementById(`ai-rule-${rule}`)?.focus());
  };
  const checked = st.models.filter((m) => m.proposed && m.available);
  // Même remplaçant que le serveur (replacementOf) : premier Recommandé du menu, sinon le premier
  const replacement = (checked.find((m) => m.tag === 'recommended') ?? checked[0])?.label ?? '';
  const stale = staleKey.split(',');
  const ruleOptions = (withNext: boolean) => (
    <>
      {withNext && <option value="next">{t('console.ai.nextInList')}</option>}
      {/* Tous les modèles : la valeur en cours reste visible même si elle n'est plus proposée (Auto prend
          alors le premier du menu) ; seuls les modèles proposés et utilisables peuvent être choisis */}
      {st.models.map((m) => (
        <option key={m.model} value={m.model} disabled={!m.available || !m.proposed}>
          {m.proposed ? m.label : t('console.ai.notProposed', { name: m.label })}
        </option>
      ))}
      {/* r103 : visibles, non proposables ; la raison sous l'entrée (même motif que r114) */}
      {(st.customs ?? []).map((c) => (
        <option key={c.id} value={c.id} disabled data-description={t('console.ai.custom.notYet')}>
          {c.label}
        </option>
      ))}
    </>
  );
  return (
    <section className="fd-card" aria-labelledby="ai-as-t">
      <h3 id="ai-as-t" className="console-h2">
        {t('console.ai.assistant')}
      </h3>
      <p className="fd-muted console-ai-help">{t('console.ai.assistantHelp')}</p>
      <div className="console-ai-as">
        <div>
          <ol className="console-ai-aslist">
            {st.models.map((m, i) => (
              <li
                key={m.model}
                className={`console-ai-asrow${m.available ? '' : ' is-off'}${drag === i ? ' is-drag' : ''}`}
                onDragOver={(e) => {
                  if (drag !== null) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag !== null) move(drag, i);
                  setDrag(null);
                }}
              >
                <span
                  className="console-ai-handle"
                  draggable={!ro}
                  aria-hidden="true"
                  onDragStart={() => setDrag(i)}
                  onDragEnd={() => setDrag(null)}
                >
                  <GripVertical />
                </span>
                <input
                  type="checkbox"
                  id={`ai-as-p-${m.model}`}
                  checked={m.proposed}
                  disabled={ro || !m.available}
                  aria-describedby={lastHelp ? 'ai-as-keep' : undefined}
                  onChange={(e) =>
                    void save(
                      st.models.map((x) => (x.model === m.model ? { ...x, proposed: e.target.checked } : x)),
                      `ai-as-p-${m.model}`,
                    )
                  }
                />
                <label htmlFor={`ai-as-p-${m.model}`} className="console-ai-name">
                  <b>{m.label}</b>
                  <small>
                    {m.available
                      ? PROVIDER_LABEL[m.provider]
                      : t('console.ai.addKeyFor', { name: PROVIDER_LABEL[m.provider] })}
                  </small>
                </label>
                <Select
                  id={`ai-as-tag-${m.model}`}
                  size="sm"
                  aria-label={t('console.ai.tagOf', { name: m.label })}
                  value={m.tag}
                  disabled={ro || !m.available}
                  onChange={(e) =>
                    void save(
                      st.models.map((x) => (x.model === m.model ? { ...x, tag: e.target.value as Tag } : x)),
                      `ai-as-tag-${m.model}`,
                    )
                  }
                >
                  <option value="none">{t('console.ai.tag.none')}</option>
                  <option value="recommended">{t('console.ai.tag.recommended')}</option>
                  <option value="beta">{t('console.ai.tag.beta')}</option>
                </Select>
                <span className="console-ai-moves">
                  <button
                    type="button"
                    id={`ai-as-up-${m.model}`}
                    className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                    aria-label={t('console.ai.moveUp', { name: m.label })}
                    aria-disabled={ro || i === 0 || undefined}
                    onClick={() => !ro && move(i, i - 1)}
                  >
                    <ArrowUp aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    id={`ai-as-down-${m.model}`}
                    className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--sm"
                    aria-label={t('console.ai.moveDown', { name: m.label })}
                    aria-disabled={ro || i === st.models.length - 1 || undefined}
                    onClick={() => !ro && move(i, i + 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
            {/* r103 : modèles compatibles, montrés grisés avec la raison (P3-agent les rendra proposables) */}
            {(st.customs ?? []).map((c) => (
              <li key={c.id} className="console-ai-asrow is-off">
                <span aria-hidden="true" />
                <input
                  type="checkbox"
                  id={`ai-as-p-${c.id}`}
                  checked={false}
                  disabled
                  aria-describedby={`ai-as-why-${c.id}`}
                  onChange={() => undefined}
                />
                <label htmlFor={`ai-as-p-${c.id}`} className="console-ai-name">
                  <b>{c.label}</b>
                  <small id={`ai-as-why-${c.id}`}>{t('console.ai.custom.notYetVia', { name: c.via })}</small>
                </label>
              </li>
            ))}
          </ol>
          {lastHelp && (
            <p className="field-error" id="ai-as-keep" role="alert">
              {lastHelp}
            </p>
          )}
          <div className="console-ai-auto">
            <h4>
              <Sparkles aria-hidden="true" />
              {t('console.ai.autoTitle')}
            </h4>
            <p className="console-ai-auto__lead">{t('console.ai.autoLead')}</p>
            {RULES.map((rule) => {
              const warn = stale.includes(rule);
              return (
                <div
                  key={rule}
                  className={`console-ai-rule${rule === 'fallback' ? ' console-ai-rule--sep' : ''}`}
                >
                  <label htmlFor={`ai-rule-${rule}`}>
                    <b>{t(`console.ai.rule.${rule}`)}</b>
                    <small>{t(`console.ai.ruleHelp.${rule}`)}</small>
                  </label>
                  <ChevronRight aria-hidden="true" className="console-ai-arrow" />
                  {/* Recette UX : même motif que « Modèle retiré » (bordure orange, phrase dessous) */}
                  <div className={`console-ai-pick console-ai-rule__pick${warn ? ' is-retired' : ''}`}>
                    <Select
                      id={`ai-rule-${rule}`}
                      size="md"
                      value={st.rules[rule]}
                      disabled={ro}
                      aria-describedby={warn ? `ai-rule-${rule}-w` : undefined}
                      onChange={(e) => void setRule(rule, e.target.value)}
                    >
                      {ruleOptions(rule === 'fallback')}
                    </Select>
                    {warn && (
                      <span className="console-ai-warn console-ai-rule__warn" id={`ai-rule-${rule}-w`}>
                        <TriangleAlert aria-hidden="true" />
                        {t('console.ai.ruleNotProposed', { model: replacement })}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            <p className="fd-muted console-ai-auto__help">
              {t('console.ai.autoNoEffort')}
              <br />
              {t('console.ai.autoHelp')}
            </p>
          </div>
        </div>
        <div className="console-ai-preview">
          <p className="console-ai-preview__t" id="ai-prev-t">
            {t('console.ai.preview')}
          </p>
          {/* Menu « Modèle et effort » de l'assistant : section Modèle (Auto, puis les modèles proposés, sous leur vrai
              nom et avec l'aide du menu de l'assistant : AGENT-01 §4.3, réponse du client du 08/12), section Effort
              (Équilibré par défaut) */}
          <div className="console-ai-pv" role="group" aria-labelledby="ai-prev-t">
            <p className="console-ai-pv__h">{t('console.ai.previewModel')}</p>
            <div className="console-ai-pv__i is-on">
              <span className="console-ai-pv__tile" aria-hidden="true">
                <Sparkles />
              </span>
              <span className="console-ai-pv__tx">
                <b>{t('ai.model.auto')}</b>
                <small>{t('console.ai.previewAuto')}</small>
              </span>
              <Check className="console-ai-pv__check" aria-hidden="true" />
            </div>
            {checked.map((m) => (
              <div key={m.model} className="console-ai-pv__i">
                <span className="console-ai-pv__tx">
                  <b>{m.label}</b>
                  {t(`ai.model.help.${m.model}`, { defaultValue: '' }) && (
                    <small>{t(`ai.model.help.${m.model}`)}</small>
                  )}
                </span>
              </div>
            ))}
            <p className="console-ai-pv__h">{t('console.ai.previewEffort')}</p>
            {LEVELS.map((l) => (
              <div key={l} className={`console-ai-pv__i${l === 'balanced' ? ' is-on' : ''}`}>
                <span className="console-ai-pv__tx">
                  <b>{t(`console.ai.rule.${l}`)}</b>
                  <small>{t(`console.ai.ruleHelp.${l}`)}</small>
                </span>
                {l === 'balanced' && <Check className="console-ai-pv__check" aria-hidden="true" />}
              </div>
            ))}
          </div>
          <p className="console-ai-pv__note">{t('console.ai.previewHelp')}</p>
        </div>
      </div>
    </section>
  );
}
