import { ignoredDetections, openDetections } from './detections';
import { Info, ListTodo, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Modal } from '@flowdsiml/ui';
import type { HtmlSecurityStatus } from '@flowdsiml/core';
import type { TFunction } from 'i18next';
import { pageSecurityStatus, stepSecurity } from './html/HtmlSecurity';
import { asOps } from './html/htmlModel';
import { asVideo } from './video/videoModel';
import { isRecorded } from '../../lib/recordedVideo';
import { showsFullPage } from '../../lib/publishMasks';
import { asStepOptions, type StepRow } from './types';
import { todoLines, type TodoItem } from './publishTodo';
import { PublishDiffBox } from './PublishDiffBox';
import { atDomains } from '../share/domains';
import { PASSWORD_MIN, PublishAudience, type Audience } from './PublishAudience';
import { PublishChecks } from './PublishChecks';
import { isHidden, shownSteps, type HiddenNote } from './hiddenSteps';
import type { ReviewFocus } from './DetectMark';
import { importedCount, verification } from './importedImages';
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

/** Le visiteur verra toute la page de l'étape (animation de défilement, capture non recadrée). */
const scrollsWholePage = (s: Partial<Pick<StepRow, 'kind' | 'options'>>) => {
  const o = asStepOptions(s.options);
  return s.kind === 'image' && !!o.fullPage && showsFullPage(o as unknown as Record<string, unknown>);
};

/** Données dont la forme ne trompe pas : ignorées, elles restent à vérifier. */
const SURE = ['email', 'phone', 'nir'];

/**
 * Bilan RGPD d'une démo (même nombre de zones floutées que publish_demo côté serveur). Pur, testé.
 */
export function gdprSummary(
  steps: (Pick<StepRow, 'blurs' | 'element_meta'> &
    Partial<
      Pick<
        StepRow,
        'kind' | 'options' | 'html_ops' | 'html_meta' | 'before_blurs' | 'original' | 'video' | 'video_path'
      >
    >)[],
  /** Noms lisibles que la capture n'avait pas repérés, par étape (missedNames.ts). */
  missed: readonly number[] = [],
) {
  let blurred = 0;
  let pending = 0;
  /** ED-01 : détections que l'auteur a choisi de laisser lisibles. */
  let ignored = 0;
  /** ED-07 : première étape à revoir pour les détections ignorées. */
  let ignoredStep: number | null = null;
  /** ED-07 : données de forme sûre (e-mail, téléphone, numéro de sécurité sociale) ignorées : listées à part. */
  const ignoredSure: Array<{ type: string; step: number }> = [];
  /** L17-02 / L18-03 : images importées, sans détection automatique des données personnelles. */
  let imported = 0;
  /** CR-02 : vérifiées à la main, et première étape qui reste à vérifier. */
  let importedOk = 0;
  let importedStep: number | null = null;
  const pendingSteps: number[] = [];
  /** L30-05 : étapes dont un texte vient de l'Assistance IA et n'a pas été modifié depuis. */
  let aiText = 0;
  /** Étapes dont l'animation de défilement montre toute la page (numéros). */
  const scrollSteps: number[] = [];
  /** Zones masquées sur ces pages, hors de l'écran capturé (DEF-01). */
  let pageZones = 0;
  /** Vidéos importées avec au moins une coupe (numéros) : le passage coupé reste dans le fichier. */
  const cutSteps: number[] = [];
  steps.forEach((s, i) => {
    // P2-3 : une étape masquée n'est pas publiée, rien n'y est compté
    if (isHidden(s)) return;
    if ((s.options as { aiText?: boolean } | null)?.aiText) aiText += 1;
    if (scrollsWholePage(s)) {
      scrollSteps.push(i + 1);
      pageZones += asStepOptions(s.options).fullPage?.masks?.length ?? 0;
    }
    if (s.kind === 'video' && asVideo(s.video ?? null).cuts.length && !isRecorded({ video_path: null, ...s }))
      cutSteps.push(i + 1);
    const files = importedCount(s);
    if (files && verification(s)) importedOk += files;
    else if (files) {
      imported += files;
      importedStep ??= i + 1;
    }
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
    if (Array.isArray(pii)) blurred += pii.filter((p) => p?.blurred).length;
    // ED-01 : une donnée couverte par une zone de l'éditeur, ou ignorée par l'auteur, n'est plus en attente
    const left = ignoredDetections(s);
    ignored += left.length;
    if (left.length) ignoredStep ??= i + 1;
    for (const type of left) if (SURE.includes(type)) ignoredSure.push({ type, step: i + 1 });
    const off = openDetections(s).length + (missed[i] ?? 0);
    if (off) {
      pending += off;
      pendingSteps.push(i + 1);
    }
  });
  return {
    blurred: blurred + pageZones,
    pageZones,
    pending,
    pendingSteps,
    ignored,
    ignoredStep,
    ignoredSure,
    imported,
    importedOk,
    importedStep,
    aiText,
    scrollSteps,
    cutSteps,
  };
}

export type GdprSummary = ReturnType<typeof gdprSummary>;

export type GdprAck = { reviewed: true; fictional: true };

/** Publication confirmée : les deux engagements de la case unique, et l'accès à poser avant la mise en ligne. */
export interface PublishPlan {
  /** null en accès par domaine (D20) : aucune case, le journal ne prétend pas qu'elle a été cochée. */
  ack: GdprAck | null;
  audience: Audience;
  /** Étapes à revoir, telles que la fenêtre les montrait (numéros). */
  pendingSteps: number[];
  /** Nouveau mot de passe ; null : celui déjà enregistré est gardé. */
  password: string | null;
  /** N-02 : images importées vérifiées par la case (accès par domaine) : leurs étapes sont à marquer. */
  importedChecked: boolean;
}

/**
 * Fenêtre « Publier » (PB-01, docs/ux/propositions/publier-partager). De haut en bas : ce qui demande une action, « Qui
 * pourra voir la démo ? », le bilan replié, une confirmation demandée à chaque publication (pas de « ne plus
 * afficher »). Si les liens publics sont désactivés pour l'espace, la fenêtre l'explique au lieu de proposer la
 * publication, sauf en accès par domaine (D20).
 */
export function GdprDialog({
  open,
  title,
  steps,
  publicEnabled,
  onConfirm,
  onReview,
  onSettings,
  onRestrict,
  onClose,
  branchWarnings = [],
  hidden = [],
  missed,
  dataset = null,
  todo = [],
  onQuiz,
  onRename,
  onPlan,
  diff,
  limit = null,
  onPublished,
  access,
  domains = [],
  passwordSet = false,
  invites = null,
  first,
  allowed,
  mailPublic = false,
  fixedPages,
  onFullPage,
  onDeletions,
}: {
  /** AG3-6 : ouvre l'Historique sur les suppressions. */
  onDeletions?: () => void;
  open: boolean;
  /** Titre de la démo. */
  title: string;
  steps: (Pick<StepRow, 'blurs' | 'element_meta'> &
    Partial<Pick<StepRow, 'kind' | 'options' | 'html_ops' | 'html_meta' | 'before_blurs' | 'original'>>)[];
  publicEnabled: boolean;
  onConfirm: (plan: PublishPlan) => void;
  onReview: (stepIndex: number, what?: ReviewFocus) => void;
  onSettings: () => void;
  /** RP-2 : ouvre l'onglet Accès du partage. */
  onRestrict: () => void;
  onClose: () => void;
  /** L22-09 : avertissements de branchement (non bloquants), rappelés avant publication. */
  branchWarnings?: string[];
  /** P2-3 : étapes masquées et ce qui en dépend (information). */
  hidden?: HiddenNote[];
  /** Noms lisibles que la capture n'avait pas repérés, par étape. */
  missed?: readonly number[];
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
  /** Résumé des différences avec la version en ligne (publication-differences.md), à la republication seulement. */
  diff?: PublishDiff | 'loading';
  /** AD-05 : « Voir mes démos publiées » (limite atteinte). */
  onPublished?: () => void;
  /** PLAN-01 §2 : limite de démos publiées atteinte pour une démo pas encore publiée (la limite), sinon null. */
  limit?: number | null;
  /** Accès actuel de la démo ; null : rien de réglé (« Toute personne avec le lien »). */
  access: Audience | null;
  /** D20 : domaines de l'accès « Par domaine e-mail ». */
  domains?: string[];
  /** Un mot de passe est déjà enregistré pour cette démo. */
  passwordSet?: boolean;
  /** Accès « Sur invitation » : nombre de personnes invitées ; null : pas lu. */
  invites?: number | null;
  /** Démo jamais publiée. */
  first: boolean;
  /** L27-08 : accès permis par les règles de partage de l'espace. */
  allowed: readonly string[];
  /** D20 §3 cas B : adresse en messagerie grand public, la première démo n'a pas pu être réservée à un domaine. */
  mailPublic?: boolean;
  /** Spec vivant-repli §9 : avis « n pages s'afficheront en copie fixe » (Sandbox), sous « À compléter ». */
  fixedPages?: ReactNode;
  /** « Voir » la page entière d'une étape avec défilement (index). */
  onFullPage: (stepIndex: number) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [checked, setChecked] = useState(false);
  const [importedChecked, setImportedChecked] = useState(false);
  const [choice, setChoice] = useState<Audience | null>(null);
  const [password, setPassword] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const check = useRef<HTMLInputElement>(null);

  // Une démo déjà publiée garde son accès, même s'il n'est plus proposé ; une première publication suit les règles
  const kept: Audience | null = first ? null : (access ?? 'link');
  const offReason = (a: Audience) => {
    if (!publicEnabled && a !== 'domain' && a !== access) return t('editor.gdpr.disabledTitle');
    return a === kept || allowed.includes(a) ? null : t('rules.disabledByRules');
  };
  // À l'ouverture : l'accès actuel (la base donne un accès permis à une démo neuve), sinon le premier permis
  const now: Audience = access ?? 'link';
  const preset: Audience =
    offReason(now) && !offReason('link')
      ? 'link'
      : offReason(now) && !offReason('password')
        ? 'password'
        : now;
  const audience = choice ?? preset;

  useEffect(() => {
    if (!open) return;
    setChecked(false);
    setImportedChecked(false);
    setChoice(null);
    setPassword('');
  }, [open]);
  // Après l'ouverture par la fenêtre : focus sur l'accès coché, ou sur « Publier » en accès par domaine (D20 : un clic)
  useEffect(() => {
    if (!open) return;
    const first =
      preset === 'domain'
        ? document.getElementById(`${id}-go`)
        : box.current?.querySelector<HTMLElement>('input[type="radio"]:checked');
    first?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'ouverture seulement
  }, [open]);

  // AD-05 : la limite est lue juste après l'ouverture ; le choix d'accès, qui avait le focus, laisse sa place au bouton
  useEffect(() => {
    if (open && limit !== null) document.getElementById(`${id}-go`)?.focus();
  }, [open, limit, id]);

  const sum = gdprSummary(steps, missed);
  // L49 §3 : pages HTML analysées (information, ne bloque pas la publication)
  const scanned = shownSteps(steps).flatMap((s) => {
    const r = s.kind === 'html' && s.html_meta ? stepSecurity({ html_meta: s.html_meta }) : null;
    // D16 : scripts et actions au clic rejoués, ils ne comptent plus comme retirés
    return r ? [pageSecurityStatus(r)] : [];
  });
  // D20 : en accès par domaine, pas de case (la démo ne sort pas du domaine)
  const needsCheck = audience !== 'domain' && limit === null;
  // N-02 : sauf s'il reste des images importées jamais vérifiées : aucune détection n'y a cherché de données
  const needsImported = audience === 'domain' && limit === null && sum.imported > 0;
  const passwordOk =
    audience !== 'password' || password.length >= PASSWORD_MIN || (passwordSet && password.length === 0);
  // Accès réservé, mais à personne pour l'instant : à compléter dans Partager › Accès
  const nobody =
    audience === 'domain' && !domains.length
      ? t('access.dom.required')
      : audience === 'invite' && invites === 0
        ? t('access.inv.required')
        : null;
  const why =
    limit !== null
      ? null
      : nobody
        ? nobody
        : !passwordOk
          ? t('access.pwTooShort')
          : (needsCheck && !checked) || (needsImported && !importedChecked)
            ? t('editor.gdpr.why')
            : null;
  const ready = limit === null && !why && !offReason(audience);
  const submit = () => {
    if (!ready) {
      if (limit === null && !nobody)
        (passwordOk ? check.current : document.getElementById('acc-pw'))?.focus();
      return;
    }
    onConfirm({
      ack: audience === 'domain' ? null : { reviewed: true, fictional: true },
      audience,
      pendingSteps: sum.pendingSteps,
      password: audience === 'password' && password ? password : null,
      importedChecked: needsImported,
    });
  };

  const todoBox = todo.length > 0 && (
    <section className="publish-todo" aria-labelledby={`${id}-todo`}>
      <h3 id={`${id}-todo`}>
        <ListTodo aria-hidden="true" />
        {t('editor.todo.titleCount', { count: todoLines(todo).length })}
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

  if (!publicEnabled && access !== 'domain')
    return (
      <Modal
        open={open}
        onClose={onClose}
        size="md"
        className="gdpr-dialog"
        icon={<ShieldCheck />}
        title={t('editor.gdpr.disabledTitle')}
        closeLabel={t('editor.gdpr.close')}
        footer={
          <>
            <Button onClick={onClose}>{t('editor.gdpr.close')}</Button>
            <Button variant="primary" onClick={onSettings}>
              {t('editor.gdpr.openSettings')}
            </Button>
          </>
        }
      >
        <p>{t('editor.gdpr.disabledBody')}</p>
      </Modal>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      className="gdpr-dialog"
      icon={<ShieldCheck />}
      title={t('editor.gdpr.title', { title })}
      closeLabel={t('editor.gdpr.close')}
      footer={
        <>
          <Button type="button" onClick={onClose}>
            {t('editor.gdpr.cancel')}
          </Button>
          {limit !== null ? (
            // AD-05 : c'est dans la liste des démos publiées qu'on en dépublie une
            <Button id={`${id}-go`} type="button" variant="primary" onClick={onPublished}>
              {t('editor.gdpr.seePublished')}
            </Button>
          ) : (
            <Button
              id={`${id}-go`}
              type="button"
              variant="primary"
              onClick={submit}
              aria-disabled={!ready || undefined}
              aria-describedby={why ? `${id}-why` : undefined}
              data-tip={why ?? undefined}
            >
              {t('publish.publish')}
            </Button>
          )}
          {/* Raison du bouton inactif, en infobulle et pour les lecteurs d'écran */}
          {why && (
            <span id={`${id}-why`} className="sr-only">
              {why}
            </span>
          )}
        </>
      }
    >
      <div ref={box} className="gdpr-body">
        {/* PLAN-01 §2 : limite atteinte ; republier n'est pas concerné */}
        {limit !== null && (
          <div className="fd-alert fd-alert--warning" role="alert" id={`${id}-limit`}>
            <TriangleAlert aria-hidden="true" />
            <div className="fd-alert__body">
              {t('editor.gdpr.limitReached', { count: limit })}{' '}
              <Link to="/settings/usage">{t('quota.seeUsage')}</Link>
            </div>
          </div>
        )}
        {limit === null && diff && (diff === 'loading' || diff.kind !== 'first') && (
          <PublishDiffBox diff={diff} onDeletions={onDeletions} />
        )}
        {/* AD-05 : à la limite de l'offre, rien à compléter ni à choisir : on ne peut pas publier */}
        {limit === null && todoBox}
        {limit === null && fixedPages}
        {limit === null && (
          <PublishAudience
            current={access ?? 'link'}
            value={audience}
            onChange={setChoice}
            domains={atDomains(domains)}
            offReason={offReason}
            password={password}
            onPassword={setPassword}
            passwordSet={passwordSet}
            onOther={onRestrict}
          />
        )}
        {/* D20 §3 cas B : messagerie grand public, la démo n'a pas pu être réservée à un domaine */}
        {limit === null && mailPublic && access === null && (
          <div className="fd-alert" role="note">
            <Info aria-hidden="true" />
            <div className="fd-alert__body">{t('publish.publicMailbox')}</div>
          </div>
        )}
        {/* Montés à l'ouverture : le détail repart replié à chaque fois */}
        {open && (
          <PublishChecks
            sum={sum}
            branchWarnings={branchWarnings}
            hidden={hidden}
            dataset={dataset}
            security={scanned.length ? securityLine(t, scanned) : ''}
            onReview={onReview}
            onFullPage={onFullPage}
          />
        )}
        {needsCheck && (
          <label className="gdpr-check">
            <input
              ref={check}
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>{t('editor.gdpr.confirm')}</span>
          </label>
        )}
        {needsImported && (
          <label className="gdpr-check">
            <input
              ref={check}
              type="checkbox"
              checked={importedChecked}
              onChange={(e) => setImportedChecked(e.target.checked)}
            />
            <span>{t('editor.gdpr.confirmImported')}</span>
          </label>
        )}
      </div>
    </Modal>
  );
}
