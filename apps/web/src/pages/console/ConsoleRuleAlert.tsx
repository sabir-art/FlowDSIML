/**
 * r104 (retours du 19/12) : encart d'attention « Une règle d'Auto vise un modèle qui n'est pas proposé ». Il nomme le
 * modèle visé et le repli réel, et se règle sur place : « Remplacer par… » (modèles proposés), « Remplacer », et
 * « Voir la règle » (défilement jusqu'à la ligne, mise en évidence 2 s). Une ligne par règle orpheline ; l'encart
 * disparaît dès qu'aucune règle ne l'est plus.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { Select } from '@flowdsiml/ui';
import { useToast } from '../../components/Toast';
import { useConsoleRole } from './shared';
import type { Rule, RuleWarn } from './ConsoleAssistantModels';

/** Défile jusqu'à la règle et la met en évidence 2 s. */
function reveal(rule: Rule) {
  const row = document.getElementById(`ai-rule-${rule}`)?.closest<HTMLElement>('.console-ai-rule');
  if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  row.classList.add('is-flash');
  window.setTimeout(() => row.classList.remove('is-flash'), 2000);
  document.getElementById(`ai-rule-${rule}`)?.focus({ preventScroll: true });
}

function RuleLine({ warn, rule, model }: { warn: RuleWarn; rule: Rule; model: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const ro = useConsoleRole() !== 'admin';
  const [pick, setPick] = useState(warn.choices[0]?.model ?? '');
  const [busy, setBusy] = useState(false);
  const name = t(`console.ai.ruleShort.${rule}`);
  const id = `ai-rw-${rule}`;
  return (
    <li className="console-ai-rw__line">
      <p>{t('console.ai.ruleAlertBody', { rule: name, model, fallback: warn.fallback })}</p>
      <div className="console-ai-rw__acts">
        <label htmlFor={id}>{t('console.ai.ruleReplaceBy')}</label>
        <Select
          id={id}
          size="sm"
          value={pick}
          disabled={ro || busy || warn.choices.length === 0}
          onChange={(e) => setPick(e.target.value)}
        >
          {warn.choices.map((c) => (
            <option key={c.model} value={c.model}>
              {c.label}
            </option>
          ))}
        </Select>
        <button
          type="button"
          className="fd-btn fd-btn--sm"
          disabled={ro || busy || !pick}
          onClick={() => {
            setBusy(true);
            void warn.apply(rule, pick).then((done) => {
              setBusy(false);
              if (done) toast(t('console.ai.ruleUpdated', { rule: name }));
            });
          }}
        >
          {t('console.ai.ruleReplace')}
        </button>
        <button type="button" className="fd-btn fd-btn--ghost fd-btn--sm" onClick={() => reveal(rule)}>
          {t('console.ai.ruleSee')}
        </button>
      </div>
    </li>
  );
}

export function RuleAlert({ warn }: { warn: RuleWarn }) {
  const { t } = useTranslation();
  return (
    <section className="console-ai-rw" role="status" aria-labelledby="ai-rw-t">
      <TriangleAlert aria-hidden="true" />
      <div>
        <h3 id="ai-rw-t">{t('console.ai.ruleAlertTitle', { count: warn.rules.length })}</h3>
        <ul role="list">
          {warn.rules.map((r) => (
            <RuleLine key={r.rule} warn={warn} rule={r.rule} model={r.model} />
          ))}
        </ul>
      </div>
    </section>
  );
}
