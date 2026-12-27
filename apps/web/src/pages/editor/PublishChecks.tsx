/**
 * PB-01 : bilan de la fenêtre Publier, replié sur une ligne (« Vérifications : 1 zone floutée · aucune détection
 * oubliée ») avec « Voir le détail ». Ce que personne n'a contrôlé (détection non floutée, image importée, branchement à vérifier) le déplie
 * d'office et passe la ligne en attention.
 */
import { Fragment, useId, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  Check,
  Database,
  Eye,
  EyeOff,
  ImageUp,
  MessageSquareLock,
  Scissors,
  ScrollText,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import type { GdprSummary } from './GdprDialog';
import type { ReviewFocus } from './DetectMark';
import type { HiddenNote } from './hiddenSteps';
import { HiddenNotes } from './HiddenNotes';

export function PublishChecks({
  sum,
  branchWarnings,
  hidden,
  dataset,
  security,
  onReview,
  onFullPage,
}: {
  sum: GdprSummary;
  /** L22-09 : avertissements de branchement (non bloquants). */
  branchWarnings: string[];
  /** P2-3 : étapes masquées et ce qui en dépend (information). */
  hidden: HiddenNote[];
  /** L25-09 : jeu de données publié (lignes, colonnes reliées). */
  dataset: { rows: number; columns: number } | null;
  /** L49 §3 : pages HTML analysées, en une phrase (vide : aucune). */
  security: string;
  /** what : ce que l'étape doit montrer (ED-07-b). */
  onReview: (stepIndex: number, what?: ReviewFocus) => void;
  onFullPage: (stepIndex: number) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const attention =
    sum.pending > 0 ||
    sum.imported > 0 ||
    branchWarnings.length > 0 ||
    sum.ignoredSure.length > 0 ||
    sum.scrollSteps.length > 0 ||
    sum.cutSteps.length > 0;
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? (attention || hidden.length > 0);
  const parts = [
    t('editor.gdpr.blurred', { count: sum.blurred }),
    sum.pending ? t('editor.gdpr.pendingShort', { count: sum.pending }) : t('editor.gdpr.noneShort'),
    sum.imported
      ? t('editor.gdpr.imported', { count: sum.imported })
      : sum.importedOk
        ? t('editor.gdpr.importedOk', { count: sum.importedOk })
        : '',
  ].filter(Boolean);
  const first = sum.pendingSteps[0];
  return (
    <div className={`gdpr-sum${attention ? ' is-warning' : ''}`}>
      <div className="gdpr-sum__line">
        <p>
          {attention && <TriangleAlert aria-hidden="true" />}
          <span>{t('editor.gdpr.checksLine', { list: parts.join(' · ') })}</span>
        </p>
        <button
          type="button"
          className="mk-link-inline"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setChoice(!open)}
        >
          {t(open ? 'editor.publishDiff.hide' : 'editor.publishDiff.show')}
        </button>
      </div>
      {open && (
        <ul id={id} className="gdpr-summary">
          <li>
            <EyeOff aria-hidden="true" />
            {t('editor.gdpr.blurred', { count: sum.blurred })}
          </li>
          <li className={sum.pending ? 'is-warning' : undefined}>
            <TriangleAlert aria-hidden="true" />
            {sum.pending ? (
              <span>
                {/* PB-02 : une seule étape, son numéro est déjà dans le lien */}
                {sum.pendingSteps.length > 1 ? (
                  <Trans
                    i18nKey="editor.gdpr.pending"
                    count={sum.pending}
                    values={{ count: sum.pending, steps: sum.pendingSteps.join(', ') }}
                    components={{ strong: <strong /> }}
                  />
                ) : (
                  t('editor.gdpr.pendingShort', { count: sum.pending })
                )}
                {first !== undefined && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="mk-link-inline"
                      onClick={() => onReview(first - 1, 'open')}
                    >
                      {t('editor.gdpr.review', { n: first })}
                    </button>
                  </>
                )}
              </span>
            ) : (
              t('editor.gdpr.none')
            )}
          </li>
          {sum.ignored > 0 && (
            <li>
              <Eye aria-hidden="true" />
              <span>
                {t('editor.gdpr.ignored', { count: sum.ignored })}
                {sum.ignoredStep !== null && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="mk-link-inline"
                      aria-label={t('editor.todo.seeStep', { n: sum.ignoredStep })}
                      onClick={() => onReview(sum.ignoredStep! - 1, 'ignored')}
                    >
                      {t('editor.todo.see')}
                    </button>
                  </>
                )}
              </span>
            </li>
          )}
          {/* ED-07 : une adresse ou un numéro ignoré se relit une dernière fois avant la mise en ligne */}
          {sum.ignoredSure.length > 0 && (
            <li className="is-warning">
              <TriangleAlert aria-hidden="true" />
              <div>
                {t('editor.gdpr.ignoredSure')}
                <ul className="gdpr-sure">
                  {sum.ignoredSure.map((d, i) => (
                    <li key={i}>
                      {t(`editor.detect.type_${d.type}`)}
                      {' · '}
                      <button
                        type="button"
                        className="mk-link-inline"
                        onClick={() => onReview(d.step - 1, 'ignored')}
                      >
                        {t('editor.gdpr.review', { n: d.step })}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          )}
          {sum.imported > 0 && (
            <li className="is-warning">
              <ImageUp aria-hidden="true" />
              <span>
                {t('editor.gdpr.imported', { count: sum.imported })}
                {sum.importedStep !== null && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="mk-link-inline"
                      aria-label={t('editor.todo.seeStep', { n: sum.importedStep })}
                      onClick={() => onReview(sum.importedStep! - 1, 'imported')}
                    >
                      {t('editor.todo.see')}
                    </button>
                  </>
                )}
              </span>
            </li>
          )}
          {sum.imported === 0 && sum.importedOk > 0 && (
            <li>
              <Check aria-hidden="true" />
              {t('editor.gdpr.importedOk', { count: sum.importedOk })}
            </li>
          )}
          {/* Spec bandeau-republier-recadrage §6 : l'éditeur ne montre que l'écran capturé */}
          {sum.scrollSteps.length > 0 && (
            <li className="is-warning">
              <ScrollText aria-hidden="true" />
              <span>
                {t(sum.pageZones ? 'editor.gdpr.scrollMasked' : 'editor.gdpr.scroll', {
                  count: sum.scrollSteps.length,
                  zones: t('editor.gdpr.scrollZones', { count: sum.pageZones }),
                })}
                {sum.scrollSteps.map((n) => (
                  <Fragment key={n}>
                    {' · '}
                    <button
                      type="button"
                      className="mk-link-inline"
                      aria-label={t('editor.gdpr.scrollSee', { n })}
                      onClick={() => onFullPage(n - 1)}
                    >
                      {sum.scrollSteps.length > 1 ? t('editor.gdpr.scrollStep', { n }) : t('editor.todo.see')}
                    </button>
                  </Fragment>
                ))}
              </span>
            </li>
          )}
          {/* Une coupe saute le passage à la lecture : il reste dans le fichier publié */}
          {sum.cutSteps.length > 0 && (
            <li className="is-warning">
              <Scissors aria-hidden="true" />
              <span>
                {t('editor.gdpr.cuts', { count: sum.cutSteps.length })}
                {sum.cutSteps.map((n) => (
                  <Fragment key={n}>
                    {' · '}
                    <button
                      type="button"
                      className="mk-link-inline"
                      aria-label={t('editor.gdpr.cutsSee', { n })}
                      onClick={() => onReview(n - 1, 'cuts')}
                    >
                      {sum.cutSteps.length > 1 ? t('editor.gdpr.scrollStep', { n }) : t('editor.todo.see')}
                    </button>
                  </Fragment>
                ))}
              </span>
            </li>
          )}
          <HiddenNotes notes={hidden} onSee={(i) => onReview(i)} />
          {branchWarnings.length > 0 && (
            <li className="is-warning">
              <TriangleAlert aria-hidden="true" />
              <span>
                {t('editor.branch.publishWarn')} {branchWarnings.join(' ')}
              </span>
            </li>
          )}
          {sum.aiText > 0 && (
            <li className="is-warning">
              <Sparkles aria-hidden="true" />
              {t('ai.generate.gdpr', { count: sum.aiText })}
            </li>
          )}
          {dataset && (
            <li className="is-warning">
              <Database aria-hidden="true" />
              {t('editor.gdpr.dataset', { rows: dataset.rows, columns: dataset.columns })}
            </li>
          )}
          {security && (
            <li>
              <ShieldCheck aria-hidden="true" />
              {security}
            </li>
          )}
          <li>
            <MessageSquareLock aria-hidden="true" />
            {t('editor.gdpr.commentsNote')}
          </li>
        </ul>
      )}
    </div>
  );
}
