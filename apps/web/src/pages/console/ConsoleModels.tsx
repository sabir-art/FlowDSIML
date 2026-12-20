import { ONE_LANGUAGE } from '../../lib/uneLangue';
/**
 * L41 (spec UX l41-console-modeles-ia, docs/tech/ia-fournisseurs.md §4) : onglet Console « Modèles IA ».
 * Étape 2 : en-tête et section Fournisseurs. Les clés passent par l'Edge Function `ai` (actions console_*) :
 * collée une seule fois, testée, enregistrée dans le coffre seulement si le test réussit, jamais
 * réaffichée (ni en clair, ni masquée, ni ses derniers caractères). Lecture seule : tout est visible,
 * les actions sont désactivées.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { History, KeyRound, Plug, TriangleAlert } from 'lucide-react';
import { intlLocale } from '@flowdsiml/core';
import { WriteButton } from './shared';
import '../../assistant/ai.css';
import {
  type CustomProvider,
  type ProviderState,
  type FnState,
  PROVIDER_LABEL,
  consoleAi,
} from './consoleAi';
import { AssistantModels, type RuleWarn } from './ConsoleAssistantModels';
import { RuleAlert } from './ConsoleRuleAlert';
import { FunctionModels } from './ConsoleFunctionModels';
import { ProviderRow, KeyDialog } from './ConsoleProviders';
import { CustomDialog, CustomRows } from './ConsoleCustomProviders';
import { SHOW_SOON } from '../../lib/bientot';

export function Models() {
  const { t, i18n } = useTranslation();
  const [list, setList] = useState<ProviderState[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [keyFor, setKeyFor] = useState<ProviderState | null>(null);
  // r103 : fournisseurs compatibles OpenAI (admins de la Console seulement : null sinon, rien n'est rendu)
  const [custom, setCustom] = useState<CustomProvider[] | null>(null);
  const [customFor, setCustomFor] = useState<CustomProvider | 'new' | null>(null);
  const [fns, setFns] = useState<FnState[] | null>(null);
  // r104 : règles d'Auto dont le modèle n'est pas proposé (signalées par la section de l'assistant)
  const [ruleWarn, setRuleWarn] = useState<RuleWarn | null>(null);
  // Recette UX de l'étape 6 : la section de l'assistant dépend aussi des clés, rechargée avec elles
  const [version, setVersion] = useState(0);
  const load = useCallback(() => {
    setVersion((v) => v + 1);
    void consoleAi<ProviderState[]>('console_providers').then((r) => {
      if (r.ok) setList(r.result);
      else setFailed(true);
    });
    // L41 étape 3 : modèle par fonction (l'état dépend des clés : rechargé avec elles)
    void consoleAi<FnState[]>('console_functions').then((r) => r.ok && setFns(r.result));
    void consoleAi<CustomProvider[]>('console_custom_list').then((r) => setCustom(r.ok ? r.result : null));
  }, []);
  useEffect(load, [load]);

  if (failed)
    return (
      <p className="alert alert-danger" role="alert">
        {t('console.ai.loadError')}
      </p>
    );
  if (!list)
    return (
      <p className="sr-only" role="status">
        {t('console.loading')}
      </p>
    );
  const none = list.every((p) => p.state === 'missing');
  // Bandeau d'attention : fonctions en repli ou coupées faute de clé (spec UX §1)
  // D23 (r105) : la fonction « Traduction » n'est plus montrée, ni dans le bandeau
  const attention = (fns ?? []).filter(
    (f) => (f.status === 'fallback' || f.status === 'cut') && !(ONE_LANGUAGE && f.fn === 'translate'),
  );
  const names = (xs: FnState[]) =>
    new Intl.ListFormat(intlLocale(i18n.language), { type: 'conjunction' }).format(
      xs.map((f) => t(`console.ai.fn.${f.fn}`)),
    );
  // Groupes par cause : clé manquante (par fournisseur), puis modèle retiré
  const groups = [
    ...(['anthropic', 'openai', 'elevenlabs'] as const).flatMap((p) => {
      const xs = attention.filter((f) => f.status === 'cut' && f.provider === p);
      return xs.length
        ? [
            {
              key: `cut-${p}`,
              text: t('console.ai.attentionCut', {
                count: xs.length,
                name: PROVIDER_LABEL[p],
                list: names(xs),
              }),
            },
          ]
        : [];
    }),
    ...(() => {
      const xs = attention.filter((f) => f.status === 'fallback');
      return xs.length
        ? [{ key: 'retired', text: t('console.ai.attentionRetired', { count: xs.length, list: names(xs) }) }]
        : [];
    })(),
  ];
  return (
    <div className="console-stack">
      <div className="console-card-head console-ai-head">
        <div>
          <h2 className="console-ai-title">{t('console.ai.title')}</h2>
          <p className="fd-muted">{t('console.ai.sub')}</p>
        </div>
        <Link className="fd-btn fd-btn--sm" to="/console/equipe?objet=ai">
          <History aria-hidden="true" />
          {t('console.ai.history')}
        </Link>
      </div>
      {!none && groups.length > 0 && (
        <p className="console-ai-attention" role="status">
          <TriangleAlert aria-hidden="true" />
          {/* Décision du chef : une phrase par cause (« 4 fonctions coupées faute de clé Anthropic : A, B, C et D. ») */}
          <span>
            {groups.map((g) => (
              <span key={g.key} className="console-ai-attention__l">
                {g.text}
              </span>
            ))}
          </span>
        </p>
      )}
      {!none && ruleWarn && <RuleAlert warn={ruleWarn} />}
      {none && (
        <section className="fd-card console-ai-empty" aria-labelledby="ai-empty-t">
          <span className="console-ai-empty__ic" aria-hidden="true">
            <KeyRound />
          </span>
          <h3 id="ai-empty-t">{t('console.ai.emptyTitle')}</h3>
          <p className="fd-muted">{t('console.ai.emptyBody')}</p>
          <WriteButton className="fd-btn fd-btn--primary fd-btn--sm" onClick={() => setKeyFor(list[0]!)}>
            <KeyRound aria-hidden="true" />
            {t('console.ai.addAny')}
          </WriteButton>
        </section>
      )}
      <section className="fd-card" aria-labelledby="ai-prov-t">
        <h3 id="ai-prov-t" className="console-h2">
          {t('console.ai.providers')}
        </h3>
        <p className="fd-muted console-ai-help">{t('console.ai.providersHelp')}</p>
        <ul className="console-ai-list" role="list">
          {list.map((p) => (
            <ProviderRow key={p.provider} p={p} quiet={none} onKey={() => setKeyFor(p)} onTested={load} />
          ))}
          {/* r103 : fournisseurs compatibles OpenAI, puis la ligne « Ajouter un fournisseur compatible » */}
          {custom && (
            <CustomRows list={custom} onAdd={() => setCustomFor('new')} onReplace={(p) => setCustomFor(p)} />
          )}
          {/* r113 : « Autres fournisseurs » à venir, non rendu ; remplacé par le fournisseur compatible (r103) */}
          {SHOW_SOON && !custom && (
            <li className="console-ai-row is-soon">
              <span className="console-ai-tile" aria-hidden="true">
                <Plug />
              </span>
              <div className="console-ai-name">
                <b>{t('console.ai.others')}</b>
                <small>{t('console.ai.othersHelp')}</small>
              </div>
              <span className="console-ai-state">{t('console.ai.soon')}</span>
              <span />
            </li>
          )}
        </ul>
      </section>
      {fns && <FunctionModels fns={fns} onChanged={setFns} />}
      {fns && <AssistantModels onWarn={setRuleWarn} version={version} />}
      {customFor && (
        <CustomDialog
          replace={customFor === 'new' ? undefined : customFor}
          onClose={() => setCustomFor(null)}
          onSaved={() => {
            setCustomFor(null);
            load();
          }}
        />
      )}
      {keyFor && (
        <KeyDialog
          p={keyFor}
          onClose={() => setKeyFor(null)}
          onSaved={() => {
            setKeyFor(null);
            load();
          }}
        />
      )}
    </div>
  );
}
