import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '@flowdsiml/core';
import { AgentVoiceNote } from './AgentVoiceNote';
import { AgentSpotThumb } from './AgentSpotThumb';
import { AgentCaptureNote, AgentCaptureSwap } from './AgentCaptureSwap';
import { AgentShareLink } from './AgentShareLink';
import { RuleElse, RuleLine, UnreachableNote } from './AgentRuleLine';
import { reversible } from './agentShare';
import { Check, CircleAlert, RefreshCw, Shield, Undo2 } from 'lucide-react';
import { VarText } from '../components/VarChip';
import type { ActRow, Item } from './agentRun';
import type { Decision } from './useAgentRun';
import type { PreviewLine } from './agentEdits';
import type { TFunction } from 'i18next';
import { spotAlt, targetText, whereText } from './agentTargetText';

/** Alt de la vignette d'add_hotspot, depuis les lignes « Sur » et la position en mots ; sans elles, l'alt générique. */
function thumbAlt(t: TFunction, step: number, preview: PreviewLine[]): string | undefined {
  const on = preview.find((l) => l.field === 'spotOn')?.after;
  const where = preview.find((l) => l.field === 'spotWhere')?.after;
  return on && where ? spotAlt(t, step, on, where) : undefined;
}

/**
 * AGENT-01 A3a : plan proposé et carte d'actions d'une demande (AGENT-01 §2.2, §5 ; planche HD : `ai-plan`, `act`).
 * Balisage de la planche, classes au préfixe de la zone (`ai-ag-`). Rien ici ne change d'écran ni de sélection : les
 * boutons répondent à la carte, l'éditeur applique sur place.
 */
type Plan = Extract<Item, { kind: 'plan' }>;
type Act = Extract<Item, { kind: 'act' }>;

export function PlanCard({
  item,
  onDecide,
  onToggle,
  onEditRequest,
}: {
  item: Plan;
  onDecide: (d: Decision) => void;
  onToggle: (line: number) => void;
  /** « Modifier la demande » : la demande revient dans le champ. */
  onEditRequest: () => void;
}) {
  const { t } = useTranslation();
  const n = item.lines.length;
  const checked = item.checked.filter(Boolean).length;
  const waiting = item.state === 'waiting';
  return (
    <div className="ai-as-msg is-assistant">
      <div className="ai-ag-plan" role="group" aria-label={t('agent.plan.title', { count: n })}>
        <p className="ai-ag-plan__head">{t('agent.plan.title', { count: n })}</p>
        <ol className="ai-ag-plan__list">
          {item.lines.map((l, i) => (
            <li key={i}>
              <label>
                {waiting && <input type="checkbox" checked={item.checked[i]} onChange={() => onToggle(i)} />}
                <span>
                  {l.target && <span className="ai-ag-muted">{l.target} · </span>}
                  {l.label}
                </span>
                {l.confirm && (
                  <span className="ai-ag-plan__confirm">
                    <Shield aria-hidden="true" />
                    {t('agent.plan.confirm')}
                  </span>
                )}
              </label>
            </li>
          ))}
        </ol>
        {waiting ? (
          <div className="ai-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              aria-disabled={checked === 0 || undefined}
              onClick={() =>
                checked > 0 &&
                onDecide({ kind: 'launch', lines: item.checked.flatMap((c, i) => (c ? [i] : [])) })
              }
            >
              {t('agent.plan.launch')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onDecide({ kind: 'decline' });
                onEditRequest();
              }}
            >
              {t('agent.plan.edit')}
            </button>
          </div>
        ) : (
          <p className="ai-ag-note">
            {t(item.state === 'launched' ? 'agent.plan.launched' : 'agent.plan.declined')}
          </p>
        )}
      </div>
    </div>
  );
}

/** AGENT-03 : suppressions rétablissables 30 jours depuis l'Historique. */
const RESTORABLE: ReadonlySet<string> = new Set([
  'delete_steps',
  'delete_hotspots',
  'delete_questions',
  'delete_quiz',
  'delete_voice',
]);

/** Où, dans la démo : « Étape 3 · Bulle 2 », « Étape 3 · Bouton d’action », « 3 textes ». */
function where(t: (k: string, o?: Record<string, unknown>) => string, row: ActRow) {
  const e = row.edit;
  if (!e) return '';
  // Traduction : les étapes touchées (« Étapes 1 à 5 »), le nombre est déjà dans le libellé
  if (e.tool === 'translate_texts') {
    const ns = e.preview.map((l) => l.step);
    const [a, b] = [Math.min(...ns), Math.max(...ns)];
    return a === b ? t('editor.stepN', { n: a }) : t('agent.act.where.stepRange', { a, b });
  }
  if (e.part === 'texts' && e.count > 1) return t('agent.act.where.texts', { count: e.count });
  if (e.part === 'chapter') return t('agent.act.where.chapter', { title: e.chapter ?? '' });
  // Champs du formulaire : le libellé dit déjà la cible (« Champ ajouté au formulaire »)
  if (e.part === 'form') return '';
  const step = t('editor.stepN', { n: e.step });
  if (e.part === 'bubble') return `${step} · ${t('agent.act.where.bubble', { n: e.bubble })}`;
  if (e.part === 'cta') return `${step} · ${t('agent.act.where.cta')}`;
  if (e.part === 'voiceSettings') return t('agent.act.where.voiceSettings');
  if (e.part === 'playerSettings') return t('agent.act.where.playerSettings');
  if (e.part === 'spotlight') return t('agent.act.where.spotlight');
  if (e.part === 'variable') return t('agent.act.where.variables');
  if (e.part === 'theme') return t('agent.act.where.theme');
  if (e.part === 'question') return t('agent.act.where.question', { n: e.bubble });
  // Une seule question ajoutée : « Quiz · Question 4 » (recette UX A3d)
  if (e.part === 'publish') return t('agent.act.where.demo');
  if (e.part === 'access') return t('agent.act.where.access');
  if (e.part === 'share') return t('agent.act.where.share');
  // Suppressions C1 : la cible commence par la zone (confirmations §3.1)
  if (e.part === 'delete') {
    if (e.tool === 'delete_chapter') return t('agent.act.where.chapter', { title: e.chapter ?? '' });
    // Quiz entier, formulaire (§1 quinquies) : le libellé (« Quiz supprimé », « Formulaire supprimé ») dit la cible
    if (e.tool === 'delete_quiz' || e.tool === 'delete_form') return '';
    if (e.tool === 'delete_questions')
      return e.count === 1 && e.bubble
        ? t('agent.act.where.question', { n: e.bubble })
        : t('agent.act.where.quiz', { count: e.count });
    if (e.tool === 'delete_hotspots' && e.count === 1 && e.bubble)
      return `${step} · ${t('agent.act.where.bubble', { n: e.bubble })}`;
    if (e.tool === 'delete_hotspots') return t('agent.act.where.bubbles', { count: e.count });
    return e.count === 1 ? step : t('agent.act.where.steps', { count: e.count });
  }
  if (e.part === 'quiz')
    return e.count === 1 && e.bubble
      ? t('agent.act.where.question', { n: e.bubble })
      : t('agent.act.where.quiz', { count: e.count });
  if (e.part === 'voiceGen') return e.count === 1 ? step : t('agent.act.where.steps', { count: e.count });
  if (e.part === 'voice') return `${step} · ${t('editor.rail.voice')}`;
  if (e.part === 'zoom') return `${step} · ${t('editor.rail.zoom')}`;
  if (e.part === 'crop') return `${step} · ${t('editor.rail.crop')}`;
  return step;
}

// ===== Libellé d'une ligne =====
function RowLabel({ row }: { row: ActRow }) {
  const { t } = useTranslation();
  const { place, text } = labelOf(t, row);
  return (
    <span className="ai-ag-act__lab">
      {place && <span className="ai-ag-muted">{place} · </span>}
      {row.state === 'refused' || row.state === 'cancelled' ? (
        <s className="ai-ag-act__struck">{text}</s>
      ) : (
        text
      )}
    </span>
  );
}

/** Libellés qui portent le nombre (« 2 étapes supprimées ») : la cible ne le répète pas. */
/** Outils dont la ligne « En attente » dit l'action à faire (« Ajouter une bulle »). */
// Derniers outils « plus tard » (agent-01-outils-plus-tard.md) : infinitif tant que la ligne n'est pas faite
const PENDING_TODO = new Set([
  'add_hotspot',
  'replace_capture',
  'translate_texts',
  'add_image_layer',
  'set_image_layer',
  'set_next_rules',
  'add_form_field',
  'set_form_field',
]);
/** Textes traduits montrés dans les détails avant « et 9 autres ». */
const MAX_SHOWN = 3;
const COUNTED = new Set(['set_texts', 'delete_steps', 'delete_hotspots', 'delete_questions']);

/**
 * Règle UX des confirmations : « À confirmer » et « Annulée par vous » disent l'action à l'infinitif
 * (« Supprimer 2 étapes ») ; les autres états, le participe (« 2 étapes supprimées »).
 */
/** §1 bis : libellés de la carte d'un lien confirmé, bouton d'action ou texte (spec 1f380e52). */
const linkKey = (l: { inText?: boolean }) => (l.inText ? 'textLink' : 'ctaLink');

export function labelOf(t: (k: string, o?: Record<string, unknown>) => string, row: ActRow) {
  const count = row.edit?.count ?? row.count ?? 1;
  // Langue cible dans le libellé (« Traduire 12 textes en anglais ») ; absente tant que la ligne n'a pas son aperçu
  const lang = row.edit?.lang ? t(`agent.act.langIn.${row.edit.lang}`) : '';
  // Outils reportés (spec agent-01-outils-reportes.md) : l'infinitif aussi « En attente » de « Appliquer »
  const todo =
    row.state === 'confirm' ||
    row.state === 'refused' ||
    (row.state === 'pending' && PENDING_TODO.has(row.tool));
  // AGENT-01 §1 bis : bouton dont l'adresse a demandé une confirmation (« Ajouter un lien », « Lien ajouté · domaine »)
  const extra: Record<string, string | number> = row.edit?.labelParams ?? row.errorParams ?? {};
  // Champ du formulaire sans nom connu (refus avant calcul) : « Modifier un champ du formulaire »
  const key = row.edit?.link
    ? linkKey(row.edit.link)
    : (row.edit?.labelKey ??
      (row.tool === 'set_form_field' && !extra.name ? 'set_form_field_bare' : row.tool));
  const host = row.edit?.link?.host ?? '';
  const done = t(`agent.act.tool.${key}`, {
    count,
    lang,
    host,
    ...extra,
    defaultValue: t('agent.act.tool.default'),
  });
  const infinitive = t(`agent.act.todo.${key}`, {
    count,
    lang,
    ...extra,
    defaultValue: t('agent.act.todo.default', { count }),
  });
  // Règle C3 : seule une ligne « Faite » passe au participe ; échouée, elle garde « non … » ou l'infinitif
  const text = (
    todo
      ? infinitive
      : row.state === 'failed'
        ? t(`agent.act.notDone.${row.tool}`, { count, defaultValue: infinitive })
        : row.state === 'running'
          ? t(`agent.act.running.${row.tool}`, { count, defaultValue: done })
          : done
  ).trim();
  if (!row.edit) return { place: '', text };
  // §1 bis, lien dans un texte : la cible est le champ qui porte le lien (« Étape 3 · Corps de la bulle »)
  const spot = row.edit.link?.inText ? row.edit.link.links?.[0]?.where : undefined;
  if (spot)
    return {
      place: `${t('editor.stepN', { n: spot.n })} · ${t(`agent.confirm.unknown_link.part.${spot.part}`)}`,
      text,
    };
  // La cible se réduit à la zone : rien pour des étapes, des textes ou des bulles ; « Quiz » pour des questions.
  if (COUNTED.has(row.tool) && count > 1)
    return { place: row.tool === 'delete_questions' ? t('agent.act.where.quizZone') : '', text };
  return { place: where(t, row), text };
}

// ===== Thème (A3d, §3.4) =====
/** Couleurs du thème : pastille de 16 px avant / après. */
const COLOR_FIELDS = new Set<PreviewLine['field']>([
  'primary',
  'hotspotColor',
  'background',
  'surface',
  'textColor',
  'onPrimary',
]);
/** Réglages du thème et du lecteur écrits en texte : avant → après sur une ligne (§3.3, recette UX). */
const INLINE = new Set<PreviewLine['field']>([
  'font',
  'buttonRadius',
  'gradient',
  'frameStyle',
  'addressBar',
  'address',
  'tabs',
  'tabTitle',
  'windowButtons',
  'phone',
  'logo',
  'language',
  'autoplay',
  'progress',
  'checklist',
  'checklistTitle',
  'checklistPosition',
  'spotlight',
  'spotlightSize',
  'spotlightDim',
  'blurZones',
  'varLabel',
  'varDefault',
]);
/** Réglages oui / non (cadre du navigateur). */
/** Champs d'une image posée sur la capture : « Position : en haut à gauche → au centre » (une ligne). */
const LAYER_FIELDS = new Set<PreviewLine['field']>([
  'formFieldLabel',
  'layerPos',
  'layerSize',
  'layerOpacity',
  'layerAlt',
  'layerHidden',
]);
const BOOLS = new Set<PreviewLine['field']>([
  'addressBar',
  'tabs',
  'windowButtons',
  'phone',
  'progress',
  'checklist',
]);
/** Rapport de contraste à une décimale, à la façon de la langue (« 1,9 », “1.9”). */
const fmtRatio = (n: number, lang: string) =>
  (Math.floor(n * 10) / 10).toLocaleString(intlLocale(lang), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

/** Nom d'une variable du catalogue (pastille) ; jamais la syntaxe {{…}} montrée à l'auteur (recette UX A3a). */
export type LabelOf = (key: string) => string | undefined;

export function Detail({ line, labelOf }: { line: PreviewLine; labelOf: LabelOf }) {
  const { t, i18n } = useTranslation();
  const value = (v: string) =>
    line.field === 'action' ? (
      v.startsWith('goto:') ? (
        t('agent.act.action.goto', { n: v.slice(5) })
      ) : (
        t(`agent.act.action.${v}`, { defaultValue: v })
      )
    ) : line.field === 'zoom' && v.includes('|on:') ? (
      <>
        {t('agent.act.zoomOn', { scale: v.split('|on:')[0], title: v.split('|on:').slice(1).join('|on:') })}
      </>
    ) : line.field === 'zoom' && v.endsWith('|moved') ? (
      t('agent.act.zoomMoved', { scale: v.slice(0, -6) })
    ) : line.field === 'captions' ? (
      t(v === 'true' ? 'agent.act.on' : 'agent.act.off')
    ) : line.field === 'player' || line.field === 'orbLook' || line.field === 'orbPlace' ? (
      t(`agent.act.${line.field}.${v}`, { defaultValue: v })
    ) : line.field === 'radius' ? (
      t('agent.act.px', { n: v })
    ) : line.field === 'buttonRadius' ? (
      v === 'pill' ? (
        t('agent.act.pill')
      ) : (
        t('agent.act.px', { n: v })
      )
    ) : line.field === 'gradient' ? (
      t(v === 'true' ? 'agent.act.gradientOn' : 'agent.act.gradientOff')
    ) : line.field === 'frameStyle' ? (
      t(`agent.act.frameStyle.${v}`, { defaultValue: v })
    ) : line.field === 'language' ? (
      t(`ai.lang.${v}`, { defaultValue: v })
    ) : line.field === 'autoplay' ? (
      v === 'off' ? (
        t('agent.act.autoplayOff')
      ) : (
        t('agent.act.perStep', { s: Number(v).toLocaleString(intlLocale(i18n.language)) })
      )
    ) : line.field === 'blurZones' ? (
      v === '0' ? (
        t('agent.act.zonesNone')
      ) : (
        t('agent.act.zones', { count: Number(v) })
      )
    ) : line.field === 'spotlight' ? (
      t(v === 'true' ? 'agent.act.spotlightOn' : 'agent.act.spotlightOff')
    ) : line.field === 'spotlightSize' ? (
      t('agent.act.px', { n: v })
    ) : line.field === 'spotlightDim' ? (
      t('agent.act.percent', { n: v })
    ) : line.field === 'checklistPosition' ? (
      t(`editor.advanced.checklist.${v}`, { defaultValue: v })
    ) : line.field === 'font' && v === 'media' ? (
      t('agent.act.fontMedia')
    ) : BOOLS.has(line.field) ? (
      t(v === 'true' ? 'agent.act.on' : 'agent.act.off')
    ) : line.field === 'pulse' ? (
      t(v === 'true' ? 'agent.act.on' : 'agent.act.off')
    ) : line.field === 'placement' ? (
      t(`agent.act.placement.${v}`, { defaultValue: v })
    ) : v ? (
      line.kind === 'text' ? (
        <VarText text={v} labelOf={labelOf} />
      ) : (
        v
      )
    ) : (
      // Valeur absente : « Sans zoom », « Image entière », sinon « (vide) »
      t(`agent.act.emptyOf.${line.field}`, { defaultValue: t('agent.act.empty') })
    );
  // Thème (agent-01-confirmations.md §3.3) : pastille de 16 px pour une couleur, mini-bulle pour l'arrondi, sur une ligne
  // Contraste corrigé avant d'appliquer (§3.4) : une phrase, la couleur demandée et celle appliquée en pastille
  if (line.field === 'contrast') {
    const [, asked = '', ratio = '', applied = '', ratio2 = '', other = ''] = line.after.split('|');
    const r = (x: string) => fmtRatio(Number(x), i18n.language);
    return (
      <span>
        <span className="ai-ag-chip" style={{ '--c': asked } as CSSProperties} aria-hidden="true" />
        {t('agent.act.contrast', {
          asked,
          ratio: r(ratio),
          with: t(`agent.act.contrastWith.${other}`),
          applied,
          ratio2: r(ratio2),
        })}
      </span>
    );
  }
  const color = COLOR_FIELDS.has(line.field);
  if (color || line.field === 'radius' || INLINE.has(line.field)) {
    const shown = (v: string) =>
      INLINE.has(line.field) ? (
        value(v)
      ) : color ? (
        <>
          <span className="ai-ag-chip" style={{ '--c': v } as CSSProperties} aria-hidden="true" />
          {v}
        </>
      ) : (
        <span className="ai-ag-bub" style={{ borderRadius: `${Number(v) || 0}px` }}>
          {t('agent.act.px', { n: v })}
        </span>
      );
    return (
      <>
        <span className="ai-ag-muted">
          {t('agent.act.fieldOf', { field: t(`agent.act.field.${line.field}`) })}
        </span>
        <span className="ai-ag-sw">
          <span className="sr-only">{t('agent.act.before')} </span>
          <s className="ai-ag-muted">{shown(line.before)}</s>
          <span className="ai-ag-muted" aria-hidden="true">
            →
          </span>
          <span className="sr-only">{t('agent.act.after')} </span>
          <span>{shown(line.after)}</span>
        </span>
      </>
    );
  }
  // AGENT-01 (b) : élément relevé d'une capture, avec son rôle (« Sur : bouton « Exporter » »), puis sa position en mots
  if (line.field === 'spotOn' && line.after.startsWith('|el|')) return <>{targetText(t, line.after)}</>;
  if (line.field === 'spotWhere') return <span className="ai-ag-muted">{whereText(t, line.after)}</span>;
  // Bulle ajoutée (add_hotspot) : « Sur : « Exporter » », puis « Texte : … », sans « avant »
  if (line.field === 'spotOn' || line.field === 'spotText')
    return (
      <>
        <span className="ai-ag-muted">
          {t('agent.act.fieldOf', { field: t(`agent.act.field.${line.field}`) })}{' '}
        </span>
        {line.field === 'spotText' ? (
          <VarText text={line.after} labelOf={labelOf} />
        ) : line.after === '|clicked' ? (
          t('agent.spot.clicked')
        ) : (
          t('agent.spot.element', { label: line.after })
        )}
      </>
    );
  // Champs du formulaire (§4) : « Nouveau champ : Téléphone (téléphone, facultatif) », « Obligatoire : non → oui »
  if (line.field === 'formFieldNew') {
    let f: { label: string; type: string; required: boolean };
    try {
      f = JSON.parse(line.after) as typeof f;
    } catch {
      return null;
    }
    return (
      <span>
        {t('agent.act.formField.new', {
          label: f.label,
          type: t(`agent.act.formField.type.${f.type}`),
          req: t(f.required ? 'agent.act.formField.required' : 'agent.act.formField.optional'),
        })}
      </span>
    );
  }
  if (line.field === 'formFieldRequired')
    return (
      <span>
        {t('agent.act.formField.requiredLine', {
          before: t(line.before === 'true' ? 'agent.act.formField.yes' : 'agent.act.formField.no'),
          after: t(line.after === 'true' ? 'agent.act.formField.yes' : 'agent.act.formField.no'),
        })}
      </span>
    );
  // Suite de l'étape (§3) : une règle en mots, puis « Sinon »
  if (line.field === 'ruleLine') return <RuleLine json={line.after} labelOf={labelOf} />;
  if (line.field === 'ruleElse') return <RuleElse json={line.after} />;
  // ===== Images posées sur la capture (agent-01-outils-plus-tard.md §1, §2) =====
  if (line.field === 'layerAdded') return <span>{t('agent.act.layer.added', { name: line.after })}</span>;
  if (line.field === 'layerAltAdded')
    return (
      <span>{line.after ? t('agent.act.layer.alt', { alt: line.after }) : t('agent.act.layer.altNone')}</span>
    );
  if (line.field === 'layerPos' && line.after === '|same') return <span>{t('agent.act.layer.nudged')}</span>;
  if (LAYER_FIELDS.has(line.field)) {
    const fmt = (v: string, after: boolean) =>
      line.field === 'formFieldLabel'
        ? v
        : line.field === 'layerPos'
          ? t(`agent.act.layer.zone.${v}`)
          : line.field === 'layerSize'
            ? t(after ? 'agent.act.layer.widthOf' : 'agent.act.percent', { n: v })
            : line.field === 'layerOpacity'
              ? t('agent.act.percent', { n: v })
              : line.field === 'layerHidden'
                ? t(v === 'true' ? 'agent.act.layer.hidden' : 'agent.act.layer.shown')
                : v
                  ? t('agent.act.layer.quoted', { v })
                  : t('agent.act.layer.none');
    return (
      <>
        {line.field !== 'layerHidden' && (
          <span className="ai-ag-muted">
            {t('agent.act.fieldOf', { field: t(`agent.act.field.${line.field}`) })}
          </span>
        )}
        <span className="ai-ag-sw">
          <span className="sr-only">{t('agent.act.before')} </span>
          <s className="ai-ag-muted">{fmt(line.before, false)}</s>
          <span className="ai-ag-muted" aria-hidden="true">
            →
          </span>
          <span className="sr-only">{t('agent.act.after')} </span>
          <span>{fmt(line.after, true)}</span>
        </span>
      </>
    );
  }
  // Variable de l'espace supprimée (utilisée nulle part) : une phrase
  if (line.field === 'deletedVariable')
    return <span>{t('agent.act.deletedVariable', { label: line.before })}</span>;
  // Variable de l'espace créée : une phrase, sans « avant » (AGENT-01 confirmations §1 quater)
  if (line.field === 'newVariable') {
    const [label = '', ...rest] = line.after.split('|');
    const value = rest.join('|');
    return (
      <span>
        {value
          ? t('agent.act.newVariable', { label, value })
          : t('agent.act.newVariableNoDefault', { label })}
      </span>
    );
  }
  // Création d'une question : pas d'« avant » ; l'énoncé, puis la bonne réponse (recette UX A3d)
  if (line.field === 'newQuestion') {
    const [prompt, correct] = line.after.split('\n');
    return (
      <>
        <span className="ai-ag-muted">
          {t('agent.act.fieldOf', { field: t('agent.act.field.newQuestion') })}{' '}
        </span>
        <span>{prompt}</span>
        <br />
        <span className="ai-ag-muted">{t('agent.act.correctAnswer')} </span>
        <span>{correct}</span>
      </>
    );
  }
  return (
    <>
      <span className="ai-ag-muted">
        {t('agent.act.fieldOf', { field: t(`agent.act.field.${line.field}`) })}{' '}
      </span>
      <span className="sr-only">{t('agent.act.before')} </span>
      <s className="ai-ag-muted">{value(line.before)}</s>
      <br />
      <span className="sr-only">{t('agent.act.after')} </span>
      <span>{value(line.after)}</span>
    </>
  );
}

export function ActCard({
  item,
  labelOf,
  gaveUp,
  onRetry,
  onDecide,
  onUndo,
  imageOf,
}: {
  item: Act;
  labelOf: LabelOf;
  /** Adresse signée d'une capture de la démo (vignette d'une bulle ajoutée). */
  imageOf: (path: string) => string | undefined;
  /** Essais automatiques épuisés (éditeur) : « Non enregistré » en rouge, avec « Réessayer ». */
  gaveUp: boolean;
  onRetry: () => void;
  onDecide: (cardId: string, d: Decision) => void;
  onUndo: (rows: ActRow[]) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rows = item.rows;
  const count = (s: ActRow['state']) => rows.filter((r) => r.state === s).length;
  const done = count('done');
  // « Tout annuler » : seulement s'il y a une ligne faite qu'on sait défaire (pas publier ni dépublier)
  const undoable = rows.filter((r) => r.state === 'done' && reversible(r.edit)).length;
  const pending = rows.filter((r) => r.state === 'pending');
  const sum = (
    ['done', 'running', 'confirm', 'failed', 'pending', 'refused', 'cancelled', 'declined'] as const
  )
    .map((s) => (count(s) ? t(`agent.act.sum.${s}`, { count: count(s) }) : ''))
    .filter(Boolean)
    .join(' · ');
  const progress = rows.length ? (done + count('failed')) / rows.length : 0;
  const title = t('agent.act.title', { count: rows.length });
  return (
    <div className="ai-ag-act" role="group" aria-label={title}>
      <div className="ai-ag-act__head">
        <b>{title}</b>
        <span className="ai-ag-act__sum">{sum}</span>
        <button
          type="button"
          className="ai-ag-act__toggle"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {t(open ? 'agent.act.hide' : 'agent.act.details')}
        </button>
      </div>
      <div className="ai-ag-act__bar">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
      <ul className="ai-ag-act__list">
        {rows.map((r) => (
          <li key={r.cardId}>
            <div className="ai-ag-act__row">
              <span className={`ai-ag-st is-${r.state}`}>
                {r.state === 'cancelled' && <Undo2 aria-hidden="true" />}
                {t(`agent.act.state.${r.state}`)}
              </span>
              <RowLabel row={r} />
              {r.state === 'pending' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onDecide(r.cardId, { kind: 'apply' })}
                >
                  {t('agent.act.apply')}
                </button>
              )}
            </div>
            {r.edit?.voice && <AgentVoiceNote row={r} />}
            {/* AGENT-03 §3 : après une suppression, où la rétablir une fois la conversation fermée */}
            {r.state === 'done' && RESTORABLE.has(r.tool) && (
              <p className="ai-ag-act__wait">{t('agent.act.restorable')}</p>
            )}
            {r.state === 'failed' && r.error && !r.edit?.voice && (
              <p className="ai-ag-act__error">
                {t(`agent.act.error.${r.error}`, {
                  ...r.errorParams,
                  defaultValue: t('agent.act.error.generic'),
                })}
              </p>
            )}
            {/* Fenêtre annulée : ce qui n'a pas eu lieu (« Rien n’a été supprimé. ») */}
            {r.state === 'refused' && (
              <p className="ai-ag-act__wait">
                {t(`agent.act.refused.${r.edit?.link ? linkKey(r.edit.link) : r.tool}`, {
                  defaultValue: t('agent.act.refusedNote'),
                })}
              </p>
            )}
            {/* §1 quinquies : formulaire rétabli, mais l'étape a reçu un autre formulaire depuis */}
            {r.state === 'cancelled' && !!r.rewire && (
              <p className="ai-ag-act__wait">{t('agent.act.rewireForm', { n: r.rewire })}</p>
            )}
            {r.state === 'cancelled' && !!r.kept && (
              <p className="ai-ag-act__wait">{t('agent.act.kept', { count: r.kept })}</p>
            )}
            {/* AGENT-01 §1 bis : lien confirmé, l'adresse complète et « Confirmée par vous » */}
            {open && r.edit?.link && r.state === 'done' && (
              <>
                {r.edit.link.inText ? (
                  // Lien dans un texte : « « Se connecter » → adresse complète »
                  (r.edit.link.links ?? [r.edit.link]).map((l, i) => (
                    <p key={i} className="ai-ag-act__detail">
                      {'label' in l && l.label
                        ? t('agent.act.linkTo', { label: l.label, url: l.url })
                        : l.url}
                    </p>
                  ))
                ) : (
                  <p className="ai-ag-act__detail">{r.edit.link.url}</p>
                )}
                <p className="ai-ag-act__detail ai-ag-muted">{t('agent.act.confirmedByYou')}</p>
              </>
            )}
            {open &&
              !(r.edit?.link && r.state === 'done') &&
              r.edit?.preview.slice(0, r.tool === 'translate_texts' ? MAX_SHOWN : undefined).map((l, i) => (
                <p key={i} className="ai-ag-act__detail">
                  <Detail line={l} labelOf={labelOf} />
                </p>
              ))}
            {/* Traduction : les 3 premiers textes, puis « et 9 autres » (outils reportés §3) */}
            {open && r.tool === 'translate_texts' && (r.edit?.preview.length ?? 0) > MAX_SHOWN && (
              <p className="ai-ag-act__detail ai-ag-muted">
                {t('agent.act.more', { count: (r.edit?.preview.length ?? 0) - MAX_SHOWN })}
              </p>
            )}
            {/* Lien créé : visible dans la carte seule, toujours affiché (pas dans les détails) */}
            {r.state === 'done' && r.edit?.share?.url && (
              <AgentShareLink url={r.edit.share.url} name={r.edit.share.name} />
            )}
            {!!r.edit?.unreachable?.length && r.state !== 'cancelled' && (
              <UnreachableNote steps={r.edit.unreachable} />
            )}
            {r.edit?.capture && r.state !== 'cancelled' && (
              <AgentCaptureNote capture={r.edit.capture} step={r.edit.step} />
            )}
            {open && r.edit?.capture && (
              <AgentCaptureSwap capture={r.edit.capture} step={r.edit.step} imageOf={imageOf} />
            )}
            {open && r.edit?.spot?.image && (
              <AgentSpotThumb
                url={imageOf(r.edit.spot.image)}
                rect={r.edit.spot.rect}
                step={r.edit.step}
                crop={r.edit.spot.crop ?? null}
                size={r.edit.spot.size ?? null}
                alt={thumbAlt(t, r.edit.step, r.edit.preview)}
              />
            )}
          </li>
        ))}
      </ul>
      {item.save &&
        (item.save === 'retry' && gaveUp ? (
          <p className="ai-ag-act__save is-failed">
            <CircleAlert aria-hidden="true" />
            <span className="ai-ag-act__fail">{t('agent.act.save.failed')}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              {t('agent.act.retry')}
            </button>
          </p>
        ) : (
          <p className={`ai-ag-act__save is-${item.save}`}>
            {item.save === 'saved' && <Check aria-hidden="true" />}
            {item.save === 'retry' && <RefreshCw aria-hidden="true" />}
            {t(`agent.act.save.${item.save}`)}
          </p>
        ))}
      {(pending.length > 0 || undoable > 0) && (
        <div className="ai-ag-act__foot">
          {pending.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => pending.forEach((r) => onDecide(r.cardId, { kind: 'applyAll' }))}
              >
                {t('agent.act.applyAll')}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => pending.forEach((r) => onDecide(r.cardId, { kind: 'ignoreAll' }))}
              >
                {t('agent.act.ignore')}
              </button>
            </>
          )}
          {undoable > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onUndo(rows)}>
              {t('agent.act.undoAll')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
