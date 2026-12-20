import { ONE_LANGUAGE } from '../../lib/uneLangue';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, TriangleAlert } from 'lucide-react';
import { Select } from '@flowdsiml/ui';
import { useToast } from '../../components/Toast';
import { useConsoleRole } from './shared';
import { type Fn, type FnState, PROVIDER_LABEL, consoleAi } from './consoleAi';

/** Aide d'un modèle : vitesse et coût relatifs (1 à 3). */
export const helpOf = (t: (k: string) => string, c: { speed: number; cost: number }) =>
  `${t(`console.ai.speed.${c.speed}`)} · ${t(`console.ai.cost.${c.cost}`)}`;

/**
 * Spec UX §3 : une ligne de 64 px par fonction (nom et aide, liste de 40 px, état). Un changement
 * s'applique aux demandes suivantes, sans confirmation ; il est journalisé et le toast propose « Annuler ».
 */
export function FunctionModels({ fns, onChanged }: { fns: FnState[]; onChanged: (f: FnState[]) => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const ro = useConsoleRole() !== 'admin';
  const [busy, setBusy] = useState<Fn | null>(null);
  const set = async (f: FnState, model: string | null, undo: boolean) => {
    if (busy) return;
    setBusy(f.fn);
    const r = await consoleAi<{ old: string | null; functions: FnState[] }>('console_set_model', {
      fn: f.fn,
      model,
    });
    setBusy(null);
    if (!r.ok) return toast(t('console.ai.modelError'), undefined, { tone: 'warning' });
    onChanged(r.result.functions);
    // Recette UX : le focus revient sur la liste de la fonction changée (souris comme clavier)
    requestAnimationFrame(() => document.getElementById(`ai-fn-${f.fn}`)?.focus());
    const now = r.result.functions.find((x) => x.fn === f.fn)!;
    const label = now.choices.find((c) => c.id === now.chosen)?.label ?? now.chosen;
    if (undo)
      toast(t('console.ai.modelSet', { fn: t(`console.ai.fn.${f.fn}`), model: label }), {
        label: t('console.undo'),
        durationMs: 8000,
        onClick: () => void set(now, r.result.old, false),
      });
  };
  return (
    <section className="fd-card" aria-labelledby="ai-fn-t">
      <h3 id="ai-fn-t" className="console-h2">
        {t('console.ai.functions')}
      </h3>
      <p className="fd-muted console-ai-help">{t('console.ai.functionsHelp')}</p>
      <ul className="console-ai-list console-ai-fns" role="list">
        {/* D23 (r105) : une seule langue, la ligne « Traduction » n'est plus montrée (son réglage reste en base) */}
        {fns
          .filter((f) => !(ONE_LANGUAGE && f.fn === 'translate'))
          .map((f) => {
            const id = `ai-fn-${f.fn}`;
            const known = f.choices.some((c) => c.id === f.chosen);
            const retired = f.status === 'fallback';
            const cut = f.status === 'cut';
            return (
              <li key={f.fn} className="console-ai-row">
                <div className="console-ai-name">
                  <label htmlFor={id}>
                    <b>{t(`console.ai.fn.${f.fn}`)}</b>
                  </label>
                  <small>{t(`console.ai.fnHelp.${f.fn}`)}</small>
                </div>
                <div className={`console-ai-pick${retired ? ' is-retired' : ''}${cut ? ' is-cut' : ''}`}>
                  <Select
                    id={id}
                    value={f.chosen}
                    // Pas de désactivation pendant l'envoi : le focus reste sur la liste (WCAG 2.4.3)
                    disabled={ro || f.chosen === 'auto' || f.status === 'off'}
                    aria-describedby={`${id}-s`}
                    onChange={(e) => void set(f, e.target.value, true)}
                  >
                    {f.chosen === 'auto' && <option value="auto">{t('console.ai.autoSee')}</option>}
                    {f.chosen !== 'auto' && !known && (
                      <option value={f.chosen} disabled>
                        {t('console.ai.retiredModel')}
                      </option>
                    )}
                    {f.status === 'off' && !f.choices.length && (
                      <option value={f.chosen}>{t('console.ai.noModel')}</option>
                    )}
                    {f.chosen !== 'auto' &&
                      f.choices.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          disabled={!c.available}
                          data-description={
                            c.via
                              ? t('console.ai.custom.via', { name: c.via })
                              : c.available
                                ? helpOf(t, c)
                                : t('console.ai.missing')
                          }
                        >
                          {c.label}
                        </option>
                      ))}
                  </Select>
                </div>
                <span className="console-ai-fstate" id={`${id}-s`}>
                  {f.status === 'active' ? (
                    <span className="console-ai-pill is-ok">
                      <Check aria-hidden="true" />
                      {t('console.ai.active')}
                    </span>
                  ) : retired ? (
                    <span className="console-ai-warn">
                      <TriangleAlert aria-hidden="true" />
                      {t('console.ai.retiredFallback', {
                        model: f.choices.find((c) => c.id === f.model)?.label ?? f.model,
                      })}
                    </span>
                  ) : cut ? (
                    <span className="console-ai-warn">
                      <TriangleAlert aria-hidden="true" />
                      {t('console.ai.cutMissing', { name: PROVIDER_LABEL[f.provider!] })}
                    </span>
                  ) : (
                    <span className="console-ai-pill">{t('console.ai.off')}</span>
                  )}
                </span>
              </li>
            );
          })}
      </ul>
    </section>
  );
}
