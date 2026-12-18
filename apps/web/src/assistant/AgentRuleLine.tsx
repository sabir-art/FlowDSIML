import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { intlLocale } from '@flowdsiml/core';
import { VarText } from '../components/VarChip';

/**
 * Suite de l'étape proposée par l'agent (`set_next_rules`, spec agent-01-outils-plus-tard.md §3) : une règle en mots
 * (« Si Entreprise est « Acme » → Étape 5 · Tarifs », la variable en puce, jamais en {{…}}), la ligne « Sinon », et
 * l'encart qui nomme les étapes que le changement rend injoignables.
 */
type LabelOf = (key: string) => string | undefined;
type RuleJson = {
  source: string;
  key: string;
  n: number;
  op: string;
  value: string;
  to: number;
  title: string;
};

export function RuleLine({ json, labelOf }: { json: string; labelOf: LabelOf }) {
  const { t } = useTranslation();
  let r: RuleJson;
  try {
    r = JSON.parse(json) as RuleJson;
  } catch {
    return null;
  }
  const value = r.source === 'score' ? r.value : t('agent.act.rule.quoted', { v: r.value });
  const to = r.title
    ? t('agent.act.rule.to', { n: r.to, title: r.title })
    : t('agent.act.rule.toBare', { n: r.to });
  return (
    <span>
      {r.source === 'var' ? (
        <>
          {t('agent.act.rule.if')} <VarText text={`{{${r.key}}}`} labelOf={labelOf} />
        </>
      ) : (
        t(`agent.act.rule.source.${r.source}`, { n: r.n })
      )}{' '}
      {t(`agent.act.rule.op.${r.op}`)} {value} {to}
    </span>
  );
}

export function RuleElse({ json }: { json: string }) {
  const { t } = useTranslation();
  let e: { type: string; to: number };
  try {
    e = JSON.parse(json) as { type: string; to: number };
  } catch {
    return null;
  }
  return (
    <span>
      {t(`agent.act.rule.else.${e.type}`, { n: e.to, defaultValue: t('agent.act.rule.else.next') })}
    </span>
  );
}

/** « Les étapes 6 et 7 ne seront plus jamais montrées. » (encart attention, triangle-alert) */
export function UnreachableNote({ steps }: { steps: number[] }) {
  const { t, i18n } = useTranslation();
  const list = new Intl.ListFormat(intlLocale(i18n.language), { type: 'conjunction' }).format(
    steps.map(String),
  );
  return (
    <p className="ai-ag-act__warn" role="note">
      <TriangleAlert aria-hidden="true" />
      <span>{t('agent.act.rule.unreachable', { count: steps.length, list })}</span>
    </p>
  );
}
