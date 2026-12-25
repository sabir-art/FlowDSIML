import {
  Database,
  EyeOff,
  Info,
  ImageUp,
  ListTodo,
  MessageSquareLock,
  Shield,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@flowdsiml/ui';
import type { HtmlSecurityStatus } from '@flowdsiml/core';
import type { TFunction } from 'i18next';
import { pageSecurityStatus, stepSecurity } from './html/HtmlSecurity';
import { asOps } from './html/htmlModel';
import { asBeforeAfter, type StepRow } from './types';
import { todoLines, type TodoItem } from './publishTodo';
import { PublishDiffBox } from './PublishDiffBox';
import type { PublishDiff } from './publishDiff';

/**
 * L49 §3 : « 3 pages analysées : 2 sûres, 1 avec éléments retirés » ; chaque morceau a son pluriel et
 * un morceau nul est omis ; une seule page : « 1 page analysée : sûre » (sans chiffre répété).
 */
export function securityLine(t: TFunction, statuses: HtmlSecurityStatus[]): string {
  const safe = statuses.filter((x) => x === 'safe').length;
  const removed = statuses.filter((x) => x === 'removed').length;
  const total = t('htmlSecurity.checklistTotal', { count: statuses.length });
  if (statuses.length === 1)
    return safe || removed
      ? `${total} : ${t(safe ? 'htmlSecurity.checklistSafeOnly' : 'htmlSecurity.checklistRemovedOnly')}`
      : total;
  const parts = [
    safe ? t('htmlSecurity.checklistSafe', { count: safe }) : '',
    removed ? t('htmlSecurity.checklistRemoved', { count: removed }) : '',
  ].filter(Boolean);
  return parts.length ? `${total} : ${parts.join(', ')}` : total;
}

/**
 * Bilan RGPD d'une démo (même nombre de zones floutées que publish_demo côté serveur). Pur, testé.
 */
export function gdprSummary(
  steps: (Pick<StepRow, 'blurs' | 'element_meta'> &
    Partial<Pick<StepRow, 'kind' | 'options' | 'html_ops' | 'html_meta' | 'before_blurs'>>)[],
) {
  let blurred = 0;
  let pending = 0;
  /** L17-02 / L18-03 : images importées, sans détection automatique des données personnelles. */
  let imported = 0;
  const pendingSteps: number[] = [];
  /** L30-05 : étapes dont un texte vient de l'Assistance IA et n'a pas été modifié depuis. */
  let aiText = 0;
  steps.forEach((s, i) => {
    if ((s.options as { aiText?: boolean } | null)?.aiText) aiText += 1;
    if (s.kind === 'before_after') {
      const src = asBeforeAfter(s.options).sources;
      imported += [src.before, src.after].filter((x) => x?.kind === 'upload').length;
    }
    // REV-07 : image importée (« Importer une image », image ajoutée au rail)
    else if ((s.element_meta as { imported?: boolean } | null)?.imported) imported += 1;
    // L28 051 : image remplacée dans une capture HTML (fichier importé, non vérifié)
    if (s.kind === 'html' && Array.isArray(s.html_ops))
      imported += (s.html_ops as Array<{ op?: string }>).filter((o) => o?.op === 'image').length;
    // Page HTML : éléments floutés à la capture (déjà dans le fichier) et dans l'éditeur. Un élément masqué,
    // remplacé ou supprimé n'est pas flouté : l'avis de copie fixe le couvre
    if (s.kind === 'html') {
      const atCapture = (s.html_meta as { blurred?: unknown } | null)?.blurred;
      if (typeof atCapture === 'number') blurred += atCapture;
      blurred += asOps(s.html_ops).filter((o) => o.op === 'blur').length;
    }
    if (Array.isArray(s.blurs)) blurred += s.blurs.length;
    // Capture « Avant » d'une étape Avant / Après
    if (Array.isArray(s.before_blurs)) blurred += s.before_blurs.length;
    const pii = (s.element_meta as { pii?: Array<{ blurred?: boolean }> } | null)?.pii;
    if (!Array.isArray(pii)) return;
    const off = pii.filter((p) => !p.blurred).length;
    blurred += pii.length - off;
    if (off) {
      pending += off;
      pendingSteps.push(i + 1);
    }
  });
  return { blurred, pending, pendingSteps, imported, aiText };
}

export type GdprAck = { reviewed: true; fictional: true };

/** Recette D20 (P3) : « @domaine » ne se coupe pas à son trait d'union (titre, bouton). */
function keepDomain(text: string, domain: string | undefined): ReactNode {
  const k = `@${domain ?? ''}`;
  const i = domain ? text.indexOf(k) : -1;
  if (i < 0) return text;
  // Un seul élément : dans un bouton (flex avec écart), trois morceaux recevraient chacun l'écart (double espace)
  return (
    <span>
      {text.slice(0, i)}
      <span className="gdpr-dom">{k}</span>
      {text.slice(i + k.length)}
    </span>
  );
}

/** D20 : domaines nommés dans les textes, « ml-exemple.fr et @ml-voisine.fr » (le premier @ est dans le texte). */
export function atDomains(domains: string[]): string {
  return new Intl.ListFormat('fr', { type: 'conjunction' }).format(domains.map((d, i) => (i ? `@${d}` : d)));
}

/**
 * Avertissement avant publication publique (spec f1-formation §2) : bilan, deux cases obligatoires,
 * confirmation demandée à chaque publication (pas de « ne plus afficher »). Si les liens publics
 * sont désactivés pour le workspace, la modale l'explique au lieu de proposer la publication.
 */
export function GdprDialog({
  open,
  steps,
  publicEnabled,
  onConfirm,
  onReview,
  onSettings,
  onRestrict,
  onClose,
  branchWarnings = [],
  dataset = null,
  todo = [],
  onQuiz,
  onRename,
  onPlan,
  diff,
  limit = null,
  domains = [],
  mailPublic = false,
  fixedPages,
}: {
  open: boolean;
  steps: (Pick<StepRow, 'blurs' | 'element_meta'> &
    Partial<Pick<StepRow, 'kind' | 'options' | 'html_ops' | 'html_meta' | 'before_blurs'>>)[];
  publicEnabled: boolean;
  /** `ack` : les deux cases (accès public) ; null en accès par domaine (D20). `makePublic` : « Rendre publique »
   *  choisi depuis une démo en accès par domaine, l'accès passe sur le lien au moment de publier. */
  onConfirm: (ack: GdprAck | null, makePublic: boolean) => void;
  onReview: (stepIndex: number) => void;
  onSettings: () => void;
  /** RP-2 : ouvre l'onglet Accès du partage. */
  onRestrict: () => void;
  onClose: () => void;
  /** L22-09 : avertissements de branchement (non bloquants), rappelés avant publication. */
  branchWarnings?: string[];
  /** L25-09 : jeu de données publié (lignes, colonnes reliées). */
  dataset?: { rows: number; columns: number } | null;
  /** L38-5 : contenu à compléter (avertissement, la publication reste possible). */
  todo?: TodoItem[];
  /** Ouvre la page Quiz (ligne « quiz sans question »). */
  onQuiz?: () => void;
  /** Titre par défaut : renommer la démo (focus sur son titre). */
  onRename?: () => void;
  /** L48-G : « Voir le plan » (liens sans page du Sandbox). */
  onPlan?: () => void;
  /** Résumé des différences avec la version en ligne, premier bloc (publication-differences.md). */
  diff?: PublishDiff | 'loading';
  /** PLAN-01 §2 : limite de démos publiées atteinte pour une démo pas encore publiée (la limite), sinon null. */
  limit?: number | null;
  /** D20 : domaines de l'accès « Par domaine e-mail » de la démo (vide : accès public, fenêtre actuelle). */
  domains?: string[];
  /** D20 §3 cas B : adresse en messagerie grand public, la première démo n'a pas pu être réservée à un domaine. */
  mailPublic?: boolean;
  /** Spec vivant-repli §9 : avis « n pages s'afficheront en copie fixe » (Sandbox), sous « À compléter ». */
  fixedPages?: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const [fictional, setFictional] = useState(false);
  // D20 : « Rendre publique » bascule sur la fenêtre publique ; l'accès ne change qu'à la publication
  const [asPublic, setAsPublic] = useState(false);
  const domainMode = domains.length > 0 && !asPublic;
  const switched = useRef(false);
  const id = useId();
  const sum = gdprSummary(steps);
  // L49 §3 : pages HTML analysées (information, ne bloque pas la publication)
  const scanned = steps.flatMap((s) => {
    const r = s.kind === 'html' && s.html_meta ? stepSecurity({ html_meta: s.html_meta }) : null;
    // D16 : scripts et actions au clic rejoués, ils ne comptent plus comme retirés
    return r ? [pageSecurityStatus(r)] : [];
  });
  const ready = reviewed && fictional;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setReviewed(false);
      setFictional(false);
      setAsPublic(false);
      switched.current = false;
      d.showModal();
      // D20 : en accès par domaine, le focus va au bouton principal (comme la fenêtre de publication)
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && d.open) d.close();
  }, [open]);
  // Bascule domaine ↔ public : le lien cliqué disparaît, le focus va au lien qui fait le chemin inverse
  useEffect(() => {
    if (switched.current) ref.current?.querySelector<HTMLElement>('[data-switch]')?.focus();
  }, [asPublic]);
  const toggle = (v: boolean) => {
    switched.current = true;
    setAsPublic(v);
  };
  const one = domains.length === 1;
  const dom = {
    domain: one ? domains[0] : atDomains(domains),
    domains: atDomains(domains).replace(/@/g, ''),
  };
  const backToDomain = asPublic && domains.length > 0 && (
    <p className="gdpr-restrict">
      <button type="button" className="mk-link-inline" data-switch onClick={() => toggle(false)}>
        {t('publish.backToDomain', dom)}
      </button>
    </p>
  );
  const headBox =
    limit !== null ? (
      <div className="fd-alert fd-alert--warning" role="alert" id={`${id}-limit`}>
        <TriangleAlert aria-hidden="true" />
        <div className="fd-alert__body">
          {t('editor.gdpr.limitReached', { count: limit })}{' '}
          <Link to="/settings/usage">{t('quota.seeUsage')}</Link>
        </div>
      </div>
    ) : (
      diff && <PublishDiffBox diff={diff} />
    );
  const todoBox = todo.length > 0 && (
    <section className="publish-todo" aria-labelledby={`${id}-todo`}>
      <h3 id={`${id}-todo`}>
        <ListTodo aria-hidden="true" />
        {t('editor.todo.title')}
      </h3>
      <ul>
        {todoLines(todo).map((line) => (
          <li key={line.key}>
            <span>
              {line.index === undefined
                ? t(`editor.todo.${line.kinds[0]}`, { count: line.count })
                : t('editor.todo.step', {
                    n: line.index + 1,
                    issues: line.kinds.map((k) => t(`editor.todo.k.${k}`)).join(', '),
                  })}
            </span>
            {line.index !== undefined ? (
              <button
                type="button"
                className="mk-link-inline"
                aria-label={t('editor.todo.seeStep', { n: line.index + 1 })}
                onClick={() => onReview(line.index!)}
              >
                {t('editor.todo.see')}
              </button>
            ) : line.kinds[0] === 'quizEmpty' && onQuiz ? (
              <button type="button" className="mk-link-inline" onClick={onQuiz}>
                {t('editor.todo.see')}
              </button>
            ) : line.kinds[0] === 'guideEmpty' && onPlan ? (
              <button type="button" className="mk-link-inline" onClick={onPlan}>
                {t('editor.sandbox.guideAdd')}
              </button>
            ) : line.kinds[0] === 'deadLinks' && onPlan ? (
              <button type="button" className="mk-link-inline" onClick={onPlan}>
                {t('editor.todo.seePlan')}
              </button>
            ) : line.kinds[0] === 'demoTitle' && onRename ? (
              <button type="button" className="mk-link-inline" onClick={onRename}>
                {t('editor.todo.rename')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="help">{t('editor.todo.help')}</p>
    </section>
  );

  return (
    <dialog ref={ref} className="dialog gdpr-dialog" onClose={onClose} aria-labelledby={`${id}-t`}>
      <div className="gdpr-head">
        <span className="gdpr-chip" aria-hidden="true">
          <Shield />
        </span>
        <h2 id={`${id}-t`}>
          {domainMode
            ? keepDomain(
                t(one ? 'publish.domainTitle' : 'publish.domainTitleMany', dom),
                one ? domains[0] : undefined,
              )
            : publicEnabled
              ? t('editor.gdpr.title')
              : t('editor.gdpr.disabledTitle')}
        </h2>
      </div>
      {domainMode ? (
        // D20 §3 cas A : accès par domaine, sans les deux cases (la démo ne sort pas du domaine)
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            if (limit === null) onConfirm(null, false);
          }}
        >
          <div className="dialog-body stack">
            {headBox}
            {todoBox}
            {fixedPages}
            <p>{t(one ? 'publish.domainBody' : 'publish.domainBodyMany', dom)}</p>
            <p className="gdpr-restrict gdpr-links">
              <button type="button" className="mk-link-inline" data-switch onClick={() => toggle(true)}>
                {t('publish.makePublic')}
              </button>
              <button type="button" className="mk-link-inline" onClick={onRestrict}>
                {t('publish.otherAccess')}
              </button>
            </p>
          </div>
          <div className="dialog-actions gdpr-actions">
            <Button type="button" onClick={onClose}>
              {t('editor.gdpr.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              data-autofocus
              aria-disabled={limit !== null || undefined}
              aria-describedby={limit !== null ? `${id}-limit` : undefined}
            >
              {keepDomain(
                t(one ? 'publish.domainCta' : 'publish.domainCtaMany', dom),
                one ? domains[0] : undefined,
              )}
            </Button>
          </div>
        </form>
      ) : !publicEnabled ? (
        <>
          <div className="dialog-body stack">
            <p>{t('editor.gdpr.disabledBody')}</p>
            {backToDomain}
          </div>
          <div className="dialog-actions gdpr-actions">
            <Button onClick={onClose}>{t('editor.gdpr.close')}</Button>
            <Button variant="primary" onClick={onSettings}>
              {t('editor.gdpr.openSettings')}
            </Button>
          </div>
        </>
      ) : (
        <form
          method="dialog"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && limit === null) onConfirm({ reviewed: true, fictional: true }, domains.length > 0);
          }}
        >
          <div className="dialog-body stack">
            {/* D20 §3 cas B : messagerie grand public, la démo n'a pas pu être réservée à un domaine */}
            {mailPublic && domains.length === 0 && (
              <div className="fd-alert" role="note">
                <Info aria-hidden="true" />
                <div className="fd-alert__body">{t('publish.publicMailbox')}</div>
              </div>
            )}
            {/* PLAN-01 §2 : limite atteinte, l'alerte remplace l'encart de tête ; republier n'est pas concerné */}
            {headBox}
            {todoBox}
            {fixedPages}
            <p>{t('editor.gdpr.body')}</p>
            <ul className="gdpr-summary">
              <li>
                <EyeOff aria-hidden="true" />
                {t('editor.gdpr.blurred', { count: sum.blurred })}
              </li>
              <li className={sum.pending ? 'is-warning' : undefined}>
                <TriangleAlert aria-hidden="true" />
                {sum.pending ? (
                  <span>
                    <Trans
                      i18nKey="editor.gdpr.pending"
                      count={sum.pending}
                      values={{ count: sum.pending, steps: sum.pendingSteps.join(', ') }}
                      components={{ strong: <strong /> }}
                    />
                  </span>
                ) : (
                  t('editor.gdpr.none')
                )}
              </li>
              {sum.imported > 0 && (
                <li className="is-warning">
                  <ImageUp aria-hidden="true" />
                  {t('editor.gdpr.imported', { count: sum.imported })}
                </li>
              )}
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
              {scanned.length > 0 && (
                <li>
                  <ShieldCheck aria-hidden="true" />
                  {securityLine(t, scanned)}
                </li>
              )}
              <li>
                <MessageSquareLock aria-hidden="true" />
                {t('editor.gdpr.commentsNote')}
              </li>
            </ul>
            <p className="gdpr-restrict">
              <Trans
                i18nKey="editor.gdpr.restrict"
                components={{
                  a: <button type="button" className="mk-link-inline" onClick={onRestrict} />,
                }}
              />
            </p>
            {backToDomain}
            {/* F1-02 : les deux confirmations regroupées dans un bloc (absentes si la limite est atteinte) */}
            {limit === null && (
              <fieldset className="gdpr-checks">
                <legend className="sr-only">{t('editor.gdpr.checksLegend')}</legend>
                <label className="gdpr-check">
                  <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
                  <span>{t('editor.gdpr.checkReviewed')}</span>
                </label>
                <label className="gdpr-check">
                  <input
                    type="checkbox"
                    checked={fictional}
                    onChange={(e) => setFictional(e.target.checked)}
                  />
                  <span>{t('editor.gdpr.checkFictional')}</span>
                </label>
              </fieldset>
            )}
          </div>
          <div className="dialog-actions gdpr-actions">
            {sum.pendingSteps.length > 0 && (
              <Button type="button" variant="ghost" onClick={() => onReview(sum.pendingSteps[0]! - 1)}>
                {t('editor.gdpr.review', { n: sum.pendingSteps[0] })}
              </Button>
            )}
            <Button type="button" onClick={onClose}>
              {t('editor.gdpr.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!ready && limit === null}
              aria-disabled={limit !== null || undefined}
              aria-describedby={limit !== null ? `${id}-limit` : ready ? undefined : `${id}-why`}
            >
              {t('editor.gdpr.publish')}
            </Button>
          </div>
          {/* RP-3 : aide sous les boutons, alignée à droite */}
          {!ready && limit === null && (
            <p id={`${id}-why`} className="fd-help gdpr-why">
              {t('editor.gdpr.why')}
            </p>
          )}
        </form>
      )}
    </dialog>
  );
}
