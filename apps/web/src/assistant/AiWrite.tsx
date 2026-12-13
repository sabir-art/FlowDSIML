import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Briefcase, Equal, Heart, Sparkles, TriangleAlert, WandSparkles } from 'lucide-react';
import { usePhaseFocus } from './usePhaseFocus';
import { Menu, type MenuItem, type MenuRadioGroup } from '../components/Menu';
import { useToast } from '../components/Toast';
import {
  AiRequestError,
  aiBlock,
  callAi,
  lostVariables,
  useAiStatus,
  type AiBlock,
  type AiFeature,
  type AiStatus,
} from '../lib/ai';
import { VarText } from '../components/VarChip';
import { useAiQuotaGate } from './AiQuotaDialog';
import { labelFromKey, useVarCatalog } from '../lib/varCatalog';
import './ai.css';
import { intlLocale } from '@flowdsiml/core';

export type WriteAction = 'simplify' | 'shorten' | 'spelling' | 'from_title' | 'tone';
export type Tone = 'neutral' | 'warm' | 'formal';

/** Repère « IA » : champ dont le texte vient d'une proposition appliquée, jusqu'à la prochaine saisie. */
const applied = new Map<string, string>();
export const markAiApplied = (key: string, text: string) => applied.set(key, text);
export const isAiApplied = (key: string, text: string) => applied.get(key) === text;

export function AiBadge({
  fieldKey,
  text,
  marked = false,
}: {
  fieldKey: string;
  text: string;
  marked?: boolean;
}) {
  const { t } = useTranslation();
  if (!marked && !isAiApplied(fieldKey, text)) return null;
  return (
    <span className="ai-badge" title={t('ai.badgeLabel')}>
      <span aria-hidden="true">{t('ai.badge')}</span>
      <span className="sr-only">{t('ai.badgeLabel')}</span>
    </span>
  );
}

const fmtDate = (iso: string | null, lang: string) =>
  iso
    ? new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso))
    : '';

/** Message d'indisponibilité (infobulle des entrées, règle 4 et 6). */
export function useBlockText() {
  const { t, i18n } = useTranslation();
  return (b: AiBlock, s: AiStatus | null) =>
    b === 'disabled'
      ? t('ai.disabled')
      : b === 'unavailable'
        ? t('ai.unavailable')
        : b === 'role'
          ? t('ai.role')
          : b === 'quota'
            ? [
                t('ai.quota'),
                s?.renewsOn ? t('ai.quotaRenews', { date: fmtDate(s.renewsOn, i18n.language) }) : '',
              ]
                .filter(Boolean)
                .join(' ')
            : b === 'userQuota'
              ? t('ai.userQuota')
              : '';
}

/** Entrée désactivée (aria-disabled, focalisable) avec explication ; lien vers le réglage pour un admin. */
export function DisabledEntry({
  status,
  label,
  feature = 'write',
  tip,
  autoFocus = false,
}: {
  status: AiStatus | null;
  label: string;
  feature?: AiFeature;
  /** Infobulle propre à la fonction quand elle est désactivée (voix, sous-titres). */
  tip?: string;
  /**
   * Recette UX (L41 étape 3) : l'entrée vient d'être coupée pendant une demande ; elle reprend le focus.
   * « Indisponible pour le moment » n'est annoncé qu'une fois, par la zone role=status de l'appelant :
   * la description n'est rattachée qu'après la sortie du focus (sinon relue au focus).
   */
  autoFocus?: boolean;
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement | null>(null);
  const [quiet, setQuiet] = useState(autoFocus);
  useEffect(() => {
    if (autoFocus) btn.current?.focus();
  }, [autoFocus]);
  const blockText = useBlockText();
  const { t } = useTranslation();
  const b = aiBlock(status, feature);
  // Recette UX (L41 étape 3) : l'infobulle s'ouvre au-dessus de l'entrée quand la place manque dessous
  const [above, setAbove] = useState(false);
  const place = (e: { currentTarget: HTMLElement }) => {
    const wrap = e.currentTarget.closest('.ai-disabled-wrap') ?? e.currentTarget;
    const tipEl = document.getElementById(id);
    const r = wrap.getBoundingClientRect();
    const h = tipEl?.offsetHeight ?? 0;
    setAbove(r.bottom + 6 + h > window.innerHeight - 8 && r.top - 6 - h >= 8);
  };
  return (
    <span className="ai-disabled-wrap" onMouseEnter={place}>
      <button
        ref={btn}
        type="button"
        className="btn btn-ghost btn-xs ai-entry"
        aria-disabled="true"
        aria-describedby={quiet ? undefined : id}
        onFocus={place}
        onBlur={() => setQuiet(false)}
        onClick={(e) => e.preventDefault()}
      >
        <WandSparkles aria-hidden="true" />
        {label}
      </button>
      <span id={id} className={`ai-tip${above ? ' ai-tip--above' : ''}`} role="tooltip">
        {b === 'disabled' && tip ? tip : blockText(b, status)}
      </span>
      {status?.canManage && b === 'disabled' && (
        <Link className="t-caption" to="/settings/ai">
          {t('ai.disabledAdmin')}
        </Link>
      )}
    </span>
  );
}

type View =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'proposal'; text: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'error' };

/**
 * L30-02 : « Assistance IA » d'un champ de texte de bulle. Menu des actions, puis aperçu
 * avant/après sous le champ ; rien n'est écrit avant « Appliquer » (règles communes §0).
 */
export function AiWrite({
  ws,
  lang,
  fieldKey,
  text,
  title,
  onApply,
  onAll,
  slot,
}: {
  ws: string;
  /** Langue de la démo (la réponse est rédigée dans cette langue). */
  lang: string;
  fieldKey: string;
  text: string;
  title: string;
  /** `undo` : retour au texte d'avant (Annuler du toast), le repère « IA » est alors retiré. */
  onApply: (next: string, before: string, undo?: boolean) => void;
  /** « Pour toutes les étapes » (Corriger l'orthographe seulement). */
  onAll?: () => void;
  /**
   * Recette de conformité de l'Assistant (12/12) : dans le panneau, le menu est un bouton icône seul posé dans le
   * champ (à gauche, place du « + » de la maquette) ; il s'y affiche par un portail, l'aperçu reste à sa place.
   */
  slot?: HTMLElement | null;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const blockText = useBlockText();
  const { status, ready } = useAiStatus(ws);
  const [view, setView] = useState<View>({ kind: 'idle' });
  const [last, setLast] = useState<{ action: WriteAction; tone?: Tone; variant: number } | null>(null);
  const [announce, setAnnounce] = useState('');
  // L48-B §5 : quota du mois épuisé, « Limite atteinte » avec les chiffres et la date de remise à zéro
  const quota = useAiQuotaGate(status);
  const ctrl = useRef<AbortController | null>(null);
  const before = useRef(text);
  // Coupée par TutoClick pendant une demande : l'entrée désactivée reprendra le focus
  const justCut = useRef(false);
  useEffect(() => () => ctrl.current?.abort(), []);
  // L30 §0 7 bis : Arrêter pendant l'état « en cours », puis Appliquer, ou le menu après une erreur ou un refus
  const entry = useRef<HTMLSpanElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  usePhaseFocus(view.kind, [preview, entry], {
    busy: 'stop',
    proposal: 'result',
    idle: 'main',
    error: 'main',
    blocked: 'main',
  });
  // Le champ change (autre hotspot) : l'aperçu en cours est abandonné
  useEffect(() => {
    ctrl.current?.abort();
    setView({ kind: 'idle' });
  }, [fieldKey]);

  // L46 : nom des variables (catalogue prédéfini, sinon nom déduit de la clé)
  const catalog = useVarCatalog([]);
  const labelOf = (key: string) => catalog.find((c) => c.key === key)?.label ?? labelFromKey(key);
  // L30 §0 7 bis : jamais « désactivée » avant l'arrivée du statut (ni s'il est en erreur, 7 ter)
  const b = status && aiBlock(status, 'write');
  // Dans le champ du panneau (slot) ou à sa place habituelle
  const place = (node: ReactNode) => (slot ? createPortal(node, slot) : node);
  // Zone d'annonce gardée dans les deux affichages : « Indisponible » n'est annoncé que par elle
  const live = (
    <span className="sr-only" role="status">
      {announce}
    </span>
  );
  // Statut arrivé pendant une action (7 bis) : son message reste affiché en role="alert" dans l'aperçu
  if (
    (b === 'disabled' || b === 'role' || b === 'unavailable') &&
    view.kind !== 'busy' &&
    view.kind !== 'blocked'
  )
    return (
      <>
        {place(
          <DisabledEntry
            status={status}
            label={t('ai.write.menu')}
            autoFocus={b === 'unavailable' && justCut.current}
          />,
        )}
        {live}
      </>
    );

  const run = async (action: WriteAction, tone?: Tone, variant = 0) => {
    setLast({ action, tone, variant });
    // L30 §0 7 bis : état « en cours » dès le choix, puis attente du statut (null : erreur, le serveur décide)
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    before.current = text;
    setAnnounce('');
    setView({ kind: 'busy' });
    const s = await ready();
    if (c.signal.aborted) return setView({ kind: 'idle' });
    if (s && quota.gate('write', s)) return setView({ kind: 'idle' });
    const blocked = s && aiBlock(s, 'write');
    if (blocked) return setView({ kind: 'blocked', message: blockText(blocked, s) });
    try {
      const r = await callAi<{ text: string }>(
        ws,
        'write',
        lang,
        { action, tone, text, title, variant },
        c.signal,
      );
      setView({ kind: 'proposal', text: r.text });
      setAnnounce(t('ai.ready'));
    } catch (e) {
      if (e instanceof AiRequestError && e.code === 'ABORTED') return setView({ kind: 'idle' });
      if (e instanceof AiRequestError && e.code === 'AI_QUOTA_WORKSPACE') {
        setView({ kind: 'idle' });
        return quota.show('write', e.renewsOn, undefined, s);
      }
      if (e instanceof AiRequestError && e.code === 'AI_QUOTA_USER')
        return setView({ kind: 'blocked', message: blockText('userQuota', s) });
      if (e instanceof AiRequestError && e.code === 'AI_DISABLED')
        return setView({ kind: 'blocked', message: t('ai.disabled') });
      if (e instanceof AiRequestError && e.code === 'UNAVAILABLE') {
        // Une seule annonce (role=status) ; l'entrée désactivée prend le relais à l'écran
        justCut.current = true;
        setAnnounce(t('ai.unavailable'));
        return setView({ kind: 'idle' });
      }
      setView({ kind: 'error' });
    }
  };

  const items: Array<MenuItem | MenuRadioGroup | 'separator'> = [
    { label: t('ai.write.simplify'), onSelect: () => void run('simplify'), disabled: !text.trim() },
    { label: t('ai.write.shorten'), onSelect: () => void run('shorten'), disabled: !text.trim() },
    { label: t('ai.write.spelling'), onSelect: () => void run('spelling'), disabled: !text.trim() },
    ...(!text.trim()
      ? [{ label: t('ai.write.fromTitle'), onSelect: () => void run('from_title'), disabled: !title.trim() }]
      : []),
    {
      radios: {
        label: t('ai.write.tone'),
        value: '',
        options: [
          { value: 'neutral', label: t('ai.write.neutral'), icon: <Equal /> },
          { value: 'warm', label: t('ai.write.warm'), icon: <Heart /> },
          { value: 'formal', label: t('ai.write.formal'), icon: <Briefcase /> },
        ],
        onChange: (v) => text.trim() && void run('tone', v as Tone),
      },
    },
  ];
  if (onAll) items.push('separator', { label: t('ai.write.all'), onSelect: onAll });

  const lost = view.kind === 'proposal' ? lostVariables(before.current, view.text) : [];
  const apply = () => {
    if (view.kind !== 'proposal') return;
    const prev = before.current;
    markAiApplied(fieldKey, view.text);
    onApply(view.text, prev);
    setView({ kind: 'idle' });
    toast(t('ai.applied'), {
      label: t('ai.undo'),
      durationMs: 8000,
      onClick: () => onApply(prev, view.text, true),
    });
  };

  return (
    <>
      {place(
        <span className="ai-write" ref={entry} data-focus-main="">
          {slot ? (
            // Bouton icône seul ; nom accessible et infobulle « Assistance IA » ; menu au-dessus du champ
            <Menu
              label={t('ai.write.menu')}
              placement="top-start"
              tip
              icon={<WandSparkles aria-hidden="true" />}
              items={items}
            />
          ) : (
            <Menu
              label={t('ai.write.menu')}
              align="start"
              trigger={{ icon: <WandSparkles aria-hidden="true" />, text: t('ai.write.menu'), chevron: true }}
              items={items}
            />
          )}
        </span>,
      )}
      {quota.dialog}
      {live}
      {view.kind !== 'idle' && (
        <div
          ref={preview}
          className="ai-preview"
          role="group"
          aria-label={t('ai.proposal')}
          aria-busy={view.kind === 'busy'}
        >
          <h4>{t('ai.proposal')}</h4>
          {view.kind === 'busy' && (
            <>
              <p className="ai-after">{t('ai.busy')}</p>
              <div className="ai-progress" aria-hidden="true" />
              <div className="ai-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  data-focus="stop"
                  onClick={() => ctrl.current?.abort()}
                >
                  {t('ai.stop')}
                </button>
              </div>
            </>
          )}
          {view.kind === 'blocked' && (
            <>
              <p className="ai-after" role="alert">
                {view.message}
              </p>
              <div className="ai-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setView({ kind: 'idle' })}
                >
                  {t('common.close')}
                </button>
              </div>
            </>
          )}
          {view.kind === 'error' && (
            <>
              <p className="ai-after" role="alert">
                {aiBlock(status, 'write') === 'unavailable' ? t('ai.unavailable') : t('ai.error')}
              </p>
              <div className="ai-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => last && void run(last.action, last.tone, last.variant)}
                >
                  {t('ai.retry')}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setView({ kind: 'idle' })}
                >
                  {t('ai.ignore')}
                </button>
              </div>
            </>
          )}
          {view.kind === 'proposal' && (
            <>
              {before.current.trim() && (
                <p className="ai-before">
                  <span className="sr-only">{t('ai.beforeSr')} </span>
                  {/* L46 (recette du 02/12) : variables en pastilles, jamais la clé */}
                  <VarText text={before.current} labelOf={labelOf} />
                </p>
              )}
              <p className="ai-after">
                <span className="sr-only">{t('ai.afterSr')} </span>
                <VarText text={view.text} labelOf={labelOf} />
              </p>
              {lost.map((v) => (
                <p key={v} className="alert alert-warning ai-lost" role="alert">
                  <TriangleAlert aria-hidden="true" />
                  {t('ai.lostVar', { name: labelOf(v) })}
                </p>
              ))}
              <p className="ai-mention">
                <Sparkles aria-hidden="true" />
                {t('ai.mention')}
              </p>
              <div className="ai-actions">
                <button type="button" className="btn btn-primary btn-sm" data-focus="result" onClick={apply}>
                  {t('ai.apply')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setView({ kind: 'idle' })}
                >
                  {t('ai.ignore')}
                </button>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => last && void run(last.action, last.tone, last.variant + 1)}
                >
                  {t('ai.another')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
