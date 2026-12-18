import {
  CONTENT_DELETE_TOOLS,
  planDeleteCta,
  planDeleteForm,
  planDeleteImageLayer,
} from './agentContentDeletes';
import { IMAGE_LAYER_TOOLS, planAddImageLayer, planSetImageLayer } from './agentImageLayers';
import { NEXT_RULES_TOOLS, planSetNextRules } from './agentNextRules';
import { FORM_FIELD_TOOLS, planAddFormField, planSetFormField } from './agentFormFields';
import { safeExternalUrl } from '@flowdsiml/manifest';
import type { ChapterRow, FormRow, HotspotRow, QuestionRow, StepRow } from '../pages/editor/types';
import { planStructure, STRUCTURE_TOOLS, type StructOp } from './agentStructure';
import { MEDIA_TOOLS, planMedia } from './agentMedia';
import { SETTINGS_TOOLS, planSettings } from './agentSettings';
import { DELETE_TOOLS, planDelete, type DeleteOp } from './agentDeletes';
import { PUBLISH_TOOLS, planPublish } from './agentPublish';
import { ACCESS_TOOLS, planAccess } from './agentAccess';
import { VOICE_TOOLS, planVoice } from './agentVoice';
import { VOICE_DELETE_TOOLS, planDeleteVoice } from './agentVoiceDelete';
import { THEME_TOOLS, planTheme } from './agentTheme';
import { PLAYER_SETTINGS_TOOLS, planPlayerSettings } from './agentPlayerSettings';
import { SPOTLIGHT_TOOLS, planSpotlight } from './agentSpotlight';
import { BLUR_TOOLS, planBlur } from './agentBlur';
import {
  VARIABLE_TOOLS,
  planAddVariable,
  planApplyVariable,
  planDeleteVariable,
  planSetVariable,
} from './agentVariables';
import { ADD_HOTSPOT_TOOLS, planAddHotspot } from './agentAddHotspot';
import { REPLACE_CAPTURE_TOOLS, planReplaceCapture, type MediaRow } from './agentReplaceCapture';
import { planTranslate, TRANSLATE_TOOLS } from './agentTranslate';
import { planShare, SHARE_TOOLS, type ShareLinkRow } from './agentShare';
import { asVideo } from '../pages/editor/video/videoModel';

/**
 * AGENT-01 A3a : modifications (classe M) calculées avant d'être appliquées (docs/tech/assistant-agent.md §1.5, §1.6).
 * Fonctions pures : l'entrée du modèle est validée contre la démo ouverte, puis traduite en changements de lignes
 * (valeurs avant / après des seuls champs touchés) et en aperçu. Rien n'est écrit ici : l'éditeur applique les
 * changements (useDemoEditor, agentApply) et les annule (agentUndo). Testé par agentEdits.test.ts.
 *
 * Outils de ce lot : set_texts, set_step, set_hotspot, set_cta.
 */
type Patch = Record<string, unknown>;
export interface Change {
  table: 'steps' | 'hotspots' | 'chapters' | 'demos' | 'quiz_questions' | 'variables' | 'forms';
  id: string;
  before: Patch;
  after: Patch;
}
/** Champ montré dans l'aperçu : texte (différence mot à mot) ou réglage (« Placement : Auto → Haut »). */
export type PreviewField =
  | 'title'
  | 'body'
  | 'buttonLabel'
  | 'placement'
  | 'pulse'
  | 'ctaLabel'
  | 'ctaDestination'
  | 'pauseTitle'
  | 'pauseBody'
  // Structure (A3b)
  | 'newStep'
  | 'newStepBody'
  | 'position'
  | 'chapterTitle'
  | 'chapterSteps'
  // Médias et liens (A3c)
  | 'zoom'
  | 'crop'
  | 'action'
  // Quiz, voix et design (A3d)
  | 'voiceScript'
  | 'captions'
  | 'player'
  | 'orbLook'
  | 'orbPlace'
  | 'primary'
  | 'hotspotColor'
  | 'radius'
  | 'background'
  | 'surface'
  | 'textColor'
  | 'onPrimary'
  | 'font'
  | 'buttonRadius'
  | 'gradient'
  | 'frameStyle'
  | 'addressBar'
  | 'address'
  | 'tabs'
  | 'tabTitle'
  | 'windowButtons'
  | 'phone'
  | 'logo'
  | 'contrast'
  // Réglages du lecteur (A3d, §3.5)
  | 'language'
  | 'autoplay'
  | 'progress'
  | 'checklist'
  | 'checklistTitle'
  | 'checklistPosition'
  // Projecteur de la démo (outils « plus tard », groupe 2)
  | 'spotlight'
  | 'spotlightSize'
  | 'spotlightDim'
  // Zones floutées d'une étape (nombre avant → après)
  | 'blurZones'
  // Variable de l'espace créée (« Libellé|valeur par défaut »)
  | 'newVariable'
  | 'varLabel'
  | 'varDefault'
  | 'deletedVariable'
  | 'question'
  | 'newQuestion'
  | 'deletedStep'
  | 'deletedBubble'
  | 'deletedChapter'
  | 'deletedQuestion'
  | 'deletedVoice'
  | 'deletedCta'
  | 'deletedImage'
  | 'deletedForm'
  // Images posées sur la capture (agent-01-outils-plus-tard.md §1, §2)
  | 'layerAdded'
  | 'layerAltAdded'
  | 'layerPos'
  | 'layerSize'
  | 'layerOpacity'
  | 'layerAlt'
  | 'layerHidden'
  // Suite de l'étape (§3) : une ligne par règle, puis « Sinon »
  | 'ruleLine'
  | 'ruleElse'
  // Champs du formulaire (§4)
  | 'formFieldNew'
  | 'formFieldLabel'
  | 'formFieldRequired'
  | 'spotOn'
  | 'spotWhere'
  | 'spotText';
export interface PreviewLine {
  field: PreviewField;
  kind: 'text' | 'setting';
  before: string;
  after: string;
  /** Où, dans la démo : numéro de l'étape, et de la bulle s'il y a lieu. */
  step: number;
  bubble?: number;
}
/** Champ de texte où l'agent pose un lien (« dans Étape 3 · Corps de la bulle »). */
export type LinkPart = 'stepTitle' | 'stepBody' | 'bubbleTitle' | 'bubbleBody' | 'text';
/** Une adresse d'origine inconnue et ce qu'on en montre : son domaine réel, où elle a été lue, son texte cliquable. */
export interface LinkSpot {
  url: string;
  host: string;
  origin?: { n: number; part: 'step' | 'bubble'; b?: number };
  label?: string;
  where?: { n: number; part: LinkPart };
}
/** Fenêtre MODAL-01 d'une action C : ce qui est supprimé, combien, réversible ou non. */
export interface ConfirmSpec {
  kind:
    | 'delete_steps'
    | 'delete_hotspots'
    | 'delete_chapter'
    | 'delete_questions'
    | 'delete_quiz'
    | 'publish_demo'
    | 'unpublish_demo'
    | 'set_access_mode'
    | 'set_allowed_domains'
    | 'set_password'
    | 'generate_voice'
    | 'delete_voice'
    | 'create_share_link'
    | 'revoke_share_link'
    | 'unknown_link'
    | 'delete_cta'
    | 'delete_image_layer'
    | 'delete_form'
    | 'set_variable'
    | 'delete_variable'
    | 'bulk';
  count: number;
  /** Ce qui part (« Étape 4 · Paramètres ») : numéro, bulle, texte ; mis en mots par la fenêtre. */
  items: Array<{ n: number; b?: number; text: string }>;
  /** Question visée (« Supprimer la question 3 ? ») quand il n'y en a qu'une. */
  n?: number;
  /** Mode d'accès visé (C3). */
  mode?: string;
  /** Outil d'une M passée en C par le seuil des 25 (C5). */
  tool?: string;
  /** Titre du chapitre ou de la démo visés. */
  title?: string;
  /** Bouton d'action supprimé (§1 quinquies) : domaine de sa destination, jamais l'adresse complète ; null sans destination. */
  domain?: string | null;
  /** Lien à désactiver : nom ou date de création, et ses 4 derniers caractères (« Lien du 3 déc. 2026 (…k3f9) »). */
  link?: { name: string; at: string; tail: string };
  /** Adresse d'origine inconnue (AGENT-01 §1 bis) : l'adresse, son domaine réel (xn--) et où l'agent l'a lue. */
  url?: string;
  host?: string;
  origin?: { n: number; part: 'step' | 'bubble'; b?: number };
  /** Lien posé dans un texte (spec 1f380e52) : « Ajouter ce lien au texte ? », une fenêtre par adresse. */
  inText?: boolean;
  links?: LinkSpot[];
  /** Variable utilisée ailleurs (§1 quater) : titres des autres démos lisibles, démos non visibles, lignes avant → après. */
  demos?: string[];
  hidden?: number;
  lines?: Array<{ field: 'label' | 'value'; before: string; after: string }>;
  /** Voix off (C4) : durée estimée en secondes, et étapes dont l'audio actuel sera remplacé. */
  seconds?: number;
  replaced?: number;
}

export interface Edit {
  tool: string;
  /** Cible de la carte (« Étape 3 · Bulle 2 ») : étape de la première ligne ; `count` lignes en tout. */
  step: number;
  part:
    | 'step'
    | 'bubble'
    | 'cta'
    | 'texts'
    | 'newStep'
    | 'move'
    | 'chapter'
    | 'zoom'
    | 'crop'
    | 'voice'
    | 'voiceSettings'
    | 'playerSettings'
    | 'spotlight'
    | 'variable'
    | 'theme'
    | 'question'
    | 'quiz'
    | 'delete'
    | 'publish'
    | 'access'
    | 'voiceGen'
    | 'share'
    // Formulaire de la démo (champs) : la cible est dans le libellé, sans étape
    | 'form';
  bubble?: number;
  /** Titre du chapitre visé (cible « Chapitre « Vente » »). */
  chapter?: string;
  count: number;
  changes: Change[];
  preview: PreviewLine[];
  /** Action de structure (création, ordre, suppression) faite par l'éditeur ; `changes` porte le reste. */
  struct?: StructOp | DeleteOp;
  /** Action C : la fenêtre de confirmation à ouvrir avant toute exécution (§3.2). */
  confirm?: ConfirmSpec;
  /** Libellé exact du bouton cliqué dans la fenêtre (Historique : « Confirmé : « … » »). */
  confirmLabel?: string;
  /** Adresse posée après confirmation (AGENT-01 §1 bis) : carte « Lien ajouté · domaine », détail « Confirmée par vous ». */
  link?: {
    url: string;
    host: string;
    inText?: boolean;
    links?: Array<Pick<LinkSpot, 'url' | 'label' | 'where'>>;
  };
  /** Action sans changement de ligne, faite par le panneau après le clic (C2) ; jamais annulée par « Tout annuler ». */
  action?: 'publish' | 'unpublish' | 'access' | 'domains' | 'password' | 'link_create' | 'link_off';
  /**
   * Lien de partage (C, outils reportés §4) : nom demandé ; une fois créé, son adresse, montrée dans la carte seule.
   * Lien désactivé : son identifiant, sa date de création et ses 4 derniers caractères.
   */
  share?: { name: string; url?: string; id?: string; at?: string; tail?: string };
  /**
   * Capture remplacée (replace_capture) : étape, ancienne image, image de la médiathèque, et ce qui peut ne plus
   * correspondre si les proportions changent.
   */
  /** add_image_layer : image de la médiathèque à copier dans les captures puis à poser sur l'étape. */
  imageLayer?: {
    stepId: string;
    media: { id: string; name: string; path: string; mime: string };
    alt: string;
  };
  /** set_next_rules : étapes que le changement rend injoignables (encart attention de l'aperçu). */
  unreachable?: number[];
  /** Valeurs du libellé de ligne (« Champ « Téléphone » modifié »). */
  labelParams?: Record<string, string>;
  /** Libellé de ligne propre à un cas (« Masquer l’image »), à la place de celui de l'outil. */
  labelKey?: string;
  capture?: {
    stepId: string;
    before: string | null;
    media: { id: string; name: string; path: string; mime: string; at: string };
    mismatch: { bubbles: number; blurs: number; zoom: boolean } | null;
    /** Nouvelle capture de l'étape, une fois remplacée. */
    after?: string;
  };
  /** Textes traduits (translate_texts) : langue cible, dans le libellé (« 12 textes traduits en anglais »). */
  lang?: string;
  /** Bulle ajoutée (add_hotspot) : capture de l'étape et boîte de l'élément visé, pour la vignette de la carte. */
  spot?: {
    image: string | null;
    rect: { x: number; y: number; w: number; h: number } | null;
    /** Recadrage de l'étape : la vignette montre le cadre, comme le lecteur (la boîte y est relative). */
    crop?: { x: number; y: number; w: number; h: number } | null;
    /** Taille de la capture (pixels), pour les proportions du cadre. */
    size?: { width: number; height: number } | null;
  };
  /** Accès visé (C3) : mode ou domaines ; jamais de mot de passe ici. */
  access?: { mode?: string; domains?: string[] };
  /**
   * Voix off à générer (C4) : script de chaque étape (`text` lu, `raw` gardé comme transcription) et durée estimée ;
   * une fois faite, `result` dit la durée réellement générée et l'étape à écouter.
   */
  voice?: {
    steps: Array<{ id: string; n: number; text: string; raw: string }>;
    seconds: number;
    result?: { seconds: number; first: { n: number; path: string }; missed: number };
  };
}
export type EditError =
  | 'UNKNOWN_TARGET'
  | 'BAD_INPUT'
  | 'BAD_URL'
  | 'NO_CHANGE'
  | 'NOT_YET'
  | 'NO_SCRIPT'
  | 'NO_ELEMENT'
  | 'VARS_CHANGED'
  // Variable de l'espace utilisée ailleurs (modifier) ou utilisée (supprimer) : fenêtre C pas encore livrée
  | 'VAR_USED'
  // Derniers outils « plus tard » (agent-01-outils-plus-tard.md) : refus dits en mots, avec leurs valeurs (`params`)
  | 'NO_CAPTURE'
  | 'MEDIA_NOT_FOUND'
  | 'LAYERS_FULL'
  | 'LAYER_NOT_FOUND'
  | 'RULES_MAX'
  | 'RULE_SELF'
  | 'RULE_TARGET'
  | 'RULE_VAR'
  | 'RULE_QUESTION'
  | 'RULE_OP'
  | 'NO_FORM'
  | 'FORM_EMAIL_DUP'
  | 'FORM_EMAIL_REQUIRED'
  | 'FORM_FIELDS_MAX';
export type EditResult =
  { ok: true; edit: Edit } | { ok: false; code: EditError; params?: Record<string, string | number> };

export interface EditSnapshot {
  steps: Array<
    Pick<
      StepRow,
      | 'id'
      | 'title'
      | 'body'
      | 'options'
      | 'cta'
      | 'video'
      | 'kind'
      | 'chapter_id'
      | 'zoom'
      | 'blurs'
      | 'image_path'
      | 'voice_transcript'
      | 'voice_path'
      | 'voice_duration_ms'
      | 'element_meta'
      | 'html_meta'
      | 'image_width'
      | 'image_height'
      | 'gate_form_id'
    >
  >;
  hotspots: Array<
    Pick<
      HotspotRow,
      | 'id'
      | 'step_id'
      | 'position'
      | 'title'
      | 'body'
      | 'placement'
      | 'pulse'
      | 'x'
      | 'y'
      | 'w'
      | 'h'
      | 'action'
    >
  >;
  chapters?: Array<Pick<ChapterRow, 'id' | 'title' | 'position'>>;
  /** Démo ouverte (réglages de voix et de thème, A3d). */
  demo?: { id: string; settings: unknown; title?: string; status?: string } | null;
  /** Règle d'accès actuelle de la démo (Partager › Accès), sans le mot de passe (C3). */
  access?: { mode: string; domains: string[] } | null;
  questions?: Array<Pick<QuestionRow, 'id' | 'prompt' | 'position'>>;
  /** Formulaires de la démo (delete_form, §1 quinquies). */
  forms?: Array<Pick<FormRow, 'id' | 'title' | 'fields'>>;
  /** Images de la médiathèque de l'espace (replace_capture). */
  media?: MediaRow[];
  /** Polices importées dans la médiathèque (set_theme, A3d). */
  fonts?: MediaRow[];
  /** Adresse publique d'un fichier de la médiathèque (logo du thème, A3d). */
  publicUrl?: (path: string) => string;
  /** Liens de partage de la démo (revoke_share_link), sans jeton. */
  links?: ShareLinkRow[];
  /** Variables de l'espace : valeur par défaut lue à la place de {{clé}} dans un script de voix off (C4). */
  variables?: Array<{ key: string; default_value: string; id?: string; label?: string }>;
  /** Usages de la variable visée, lus juste avant le calcul (variable_usage) : démo ouverte, autres démos. */
  usage?: {
    key: string;
    here: number;
    elsewhere: number;
    /** §1 quater : titres des autres démos lisibles qui l'utilisent, et nombre de démos que la personne ne voit pas. */
    demos?: string[];
    hidden?: number;
  };
}

/** Outils de modification exécutés par ce module (les autres M arrivent avec A3b à A3d). */
export const EDIT_TOOLS: ReadonlySet<string> = new Set([
  'set_texts',
  'set_step',
  'set_hotspot',
  'set_cta',
  ...STRUCTURE_TOOLS,
  ...MEDIA_TOOLS,
  ...SETTINGS_TOOLS,
  ...DELETE_TOOLS,
  ...PUBLISH_TOOLS,
  ...ACCESS_TOOLS,
  ...VOICE_TOOLS,
  ...VOICE_DELETE_TOOLS,
  ...CONTENT_DELETE_TOOLS,
  ...IMAGE_LAYER_TOOLS,
  ...NEXT_RULES_TOOLS,
  ...FORM_FIELD_TOOLS,
  ...THEME_TOOLS,
  ...PLAYER_SETTINGS_TOOLS,
  ...SPOTLIGHT_TOOLS,
  ...BLUR_TOOLS,
  ...VARIABLE_TOOLS,
  ...ADD_HOTSPOT_TOOLS,
  ...REPLACE_CAPTURE_TOOLS,
  ...TRANSLATE_TOOLS,
  ...SHARE_TOOLS,
]);

const LIMITS = { title: 200, stepBody: 2000, bubbleBody: 4000, buttonLabel: 40, ctaLabel: 80 } as const;
const PLACEMENTS = ['auto', 'top', 'bottom', 'left', 'right'] as const;

// ===== Lecture de l'entrée =====
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Texte optionnel : absent (undefined), ou chaîne dans la limite ; sinon entrée refusée. */
function optText(v: unknown, max: number): string | undefined | false {
  if (v === undefined) return undefined;
  return typeof v === 'string' && v.length <= max ? v : false;
}
const objOf = (v: unknown): Patch => (isObj(v) ? v : {});

// ===== Repères dans la démo =====
function stepRef(snap: EditSnapshot, ref: unknown) {
  const s = String(ref ?? '').trim();
  const i = /^\d{1,4}$/.test(s) ? Number(s) - 1 : snap.steps.findIndex((x) => x.id === s);
  const step = snap.steps[i];
  return step ? { step, n: i + 1 } : null;
}
function hotspotRef(snap: EditSnapshot, id: unknown) {
  const h = snap.hotspots.find((x) => x.id === id);
  if (!h) return null;
  const n = snap.steps.findIndex((s) => s.id === h.step_id) + 1;
  if (n < 1) return null;
  const bubble =
    snap.hotspots
      .filter((x) => x.step_id === h.step_id)
      .sort((a, b) => a.position - b.position)
      .indexOf(h) + 1;
  return { h, n, bubble };
}

/** Changements regroupés par ligne : plusieurs champs d'une même ligne n'en font qu'un. */
class Rows {
  private map = new Map<string, Change>();
  set(table: Change['table'], id: string, row: Patch, field: string, value: unknown) {
    const key = `${table}:${id}`;
    const c = this.map.get(key) ?? { table, id, before: {}, after: {} };
    if (!(field in c.before)) c.before[field] = row[field] ?? null;
    c.after[field] = value;
    this.map.set(key, c);
  }
  list = () => [...this.map.values()];
}
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ===== Outils =====
function setTexts(input: Patch, snap: EditSnapshot): EditResult {
  const items = input.items;
  if (!Array.isArray(items) || !items.length || items.length > 100) return { ok: false, code: 'BAD_INPUT' };
  const rows = new Rows();
  const preview: PreviewLine[] = [];
  // Montage vidéo modifié au fil des pauses d'une même étape
  const videos = new Map<string, Patch>();
  for (const it of items) {
    if (!isObj(it) || typeof it.id !== 'string' || typeof it.text !== 'string')
      return { ok: false, code: 'BAD_INPUT' };
    const [kind, id, field, ...rest] = it.id.split(':');
    if ((field !== 'title' && field !== 'body') || !id) return { ok: false, code: 'UNKNOWN_TARGET' };
    if (kind === 's') {
      const r = stepRef(snap, id);
      if (!r || r.step.id !== id) return { ok: false, code: 'UNKNOWN_TARGET' };
      if (it.text.length > (field === 'title' ? LIMITS.title : LIMITS.stepBody))
        return { ok: false, code: 'BAD_INPUT' };
      rows.set('steps', id, r.step as Patch, field, it.text);
      preview.push({ field, kind: 'text', before: r.step[field] ?? '', after: it.text, step: r.n });
    } else if (kind === 'h') {
      const r = hotspotRef(snap, id);
      if (!r) return { ok: false, code: 'UNKNOWN_TARGET' };
      if (it.text.length > (field === 'title' ? LIMITS.title : LIMITS.bubbleBody))
        return { ok: false, code: 'BAD_INPUT' };
      rows.set('hotspots', id, r.h as Patch, field, it.text);
      preview.push({
        field,
        kind: 'text',
        before: r.h[field] ?? '',
        after: it.text,
        step: r.n,
        bubble: r.bubble,
      });
    } else if (kind === 'p') {
      const r = stepRef(snap, id);
      const pauseId = rest.join(':');
      const pause = r && r.step.id === id ? asVideo(r.step.video).pauses.find((p) => p.id === pauseId) : null;
      if (!r || !pause) return { ok: false, code: 'UNKNOWN_TARGET' };
      if (it.text.length > (field === 'title' ? LIMITS.title : LIMITS.stepBody))
        return { ok: false, code: 'BAD_INPUT' };
      const raw = videos.get(id) ?? objOf(r.step.video);
      const pauses = Array.isArray(raw.pauses) ? raw.pauses : [];
      const next = {
        ...raw,
        pauses: pauses.map((p) => (isObj(p) && p.id === pauseId ? { ...p, [field]: it.text } : p)),
      };
      videos.set(id, next);
      rows.set('steps', id, r.step as Patch, 'video', next);
      preview.push({
        field: field === 'title' ? 'pauseTitle' : 'pauseBody',
        kind: 'text',
        before: pause[field] ?? '',
        after: it.text,
        step: r.n,
      });
    } else return { ok: false, code: 'UNKNOWN_TARGET' };
  }
  return done('set_texts', 'texts', rows, preview);
}

function setStep(input: Patch, snap: EditSnapshot): EditResult {
  const r = stepRef(snap, input.step);
  if (!r) return { ok: false, code: 'UNKNOWN_TARGET' };
  const title = optText(input.title, LIMITS.title);
  const body = optText(input.body, LIMITS.stepBody);
  const label = optText(input.buttonLabel, LIMITS.buttonLabel);
  if (title === false || body === false || label === false) return { ok: false, code: 'BAD_INPUT' };
  const rows = new Rows();
  const preview: PreviewLine[] = [];
  const row = r.step as Patch;
  if (title !== undefined) {
    rows.set('steps', r.step.id, row, 'title', title);
    preview.push({ field: 'title', kind: 'text', before: r.step.title ?? '', after: title, step: r.n });
  }
  if (body !== undefined) {
    rows.set('steps', r.step.id, row, 'body', body);
    preview.push({ field: 'body', kind: 'text', before: r.step.body ?? '', after: body, step: r.n });
  }
  if (label !== undefined) {
    const options = objOf(r.step.options);
    rows.set('steps', r.step.id, row, 'options', { ...options, buttonLabel: label });
    const was = typeof options.buttonLabel === 'string' ? options.buttonLabel : '';
    preview.push({ field: 'buttonLabel', kind: 'text', before: was, after: label, step: r.n });
  }
  return done('set_step', 'step', rows, preview);
}

function setHotspot(input: Patch, snap: EditSnapshot): EditResult {
  const r = hotspotRef(snap, input.hotspot);
  if (!r) return { ok: false, code: 'UNKNOWN_TARGET' };
  const title = optText(input.title, LIMITS.title);
  const body = optText(input.body, LIMITS.bubbleBody);
  if (title === false || body === false) return { ok: false, code: 'BAD_INPUT' };
  const placement = input.placement;
  if (placement !== undefined && !PLACEMENTS.includes(placement as (typeof PLACEMENTS)[number]))
    return { ok: false, code: 'BAD_INPUT' };
  if (input.pulse !== undefined && typeof input.pulse !== 'boolean') return { ok: false, code: 'BAD_INPUT' };
  const rows = new Rows();
  const preview: PreviewLine[] = [];
  const at = { step: r.n, bubble: r.bubble };
  const row = r.h as Patch;
  if (title !== undefined) {
    rows.set('hotspots', r.h.id, row, 'title', title);
    preview.push({ field: 'title', kind: 'text', before: r.h.title ?? '', after: title, ...at });
  }
  if (body !== undefined) {
    rows.set('hotspots', r.h.id, row, 'body', body);
    preview.push({ field: 'body', kind: 'text', before: r.h.body ?? '', after: body, ...at });
  }
  if (typeof placement === 'string') {
    rows.set('hotspots', r.h.id, row, 'placement', placement);
    preview.push({ field: 'placement', kind: 'setting', before: r.h.placement, after: placement, ...at });
  }
  if (typeof input.pulse === 'boolean') {
    rows.set('hotspots', r.h.id, row, 'pulse', input.pulse);
    preview.push({
      field: 'pulse',
      kind: 'setting',
      before: String(r.h.pulse),
      after: String(input.pulse),
      ...at,
    });
  }
  const res = done('set_hotspot', 'bubble', rows, preview);
  return res.ok ? { ok: true, edit: { ...res.edit, bubble: r.bubble } } : res;
}

function setCta(input: Patch, snap: EditSnapshot): EditResult {
  const r = stepRef(snap, input.step);
  if (!r) return { ok: false, code: 'UNKNOWN_TARGET' };
  const label = optText(input.label, LIMITS.ctaLabel);
  if (typeof label !== 'string' || !label.trim()) return { ok: false, code: 'BAD_INPUT' };
  // Adresse https seulement, montrée en clair dans l'aperçu ; jamais ouverte par l'agent (§2.4)
  const url = safeExternalUrl(input.destination);
  if (!url) return { ok: false, code: 'BAD_URL' };
  const was = objOf(r.step.cta);
  const rows = new Rows();
  rows.set('steps', r.step.id, r.step as Patch, 'cta', { label: label.trim(), url });
  const preview: PreviewLine[] = [
    { field: 'ctaLabel', kind: 'text', before: String(was.label ?? ''), after: label.trim(), step: r.n },
    { field: 'ctaDestination', kind: 'setting', before: String(was.url ?? ''), after: url, step: r.n },
  ];
  return done('set_cta', 'cta', rows, preview);
}

/** Fin commune : rien qui change réellement → NO_CHANGE ; sinon la carte et ses lignes. */
function done(tool: string, part: Edit['part'], rows: Rows, preview: PreviewLine[]): EditResult {
  const changes = rows.list().filter((c) => !same(c.before, c.after));
  const lines = preview.filter((l) => l.before !== l.after);
  if (!changes.length || !lines.length) return { ok: false, code: 'NO_CHANGE' };
  return {
    ok: true,
    edit: { tool, step: lines[0]!.step, part, count: lines.length, changes, preview: lines },
  };
}

export function planEdit(tool: string, input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  switch (tool) {
    case 'set_texts':
      return setTexts(input, snap);
    case 'set_step':
      return setStep(input, snap);
    case 'set_hotspot':
      return setHotspot(input, snap);
    case 'set_cta':
      return setCta(input, snap);
    default:
      if (STRUCTURE_TOOLS.has(tool)) return planStructure(tool, input, snap);
      if (MEDIA_TOOLS.has(tool)) return planMedia(tool, input, snap);
      if (THEME_TOOLS.has(tool)) return planTheme(input, snap);
      if (PLAYER_SETTINGS_TOOLS.has(tool)) return planPlayerSettings(input, snap);
      if (SPOTLIGHT_TOOLS.has(tool)) return planSpotlight(input, snap);
      if (BLUR_TOOLS.has(tool)) return planBlur(input, snap);
      if (tool === 'apply_variable') return planApplyVariable(input, snap, setTexts);
      if (tool === 'add_variable') return planAddVariable(input, snap);
      if (tool === 'set_variable') return planSetVariable(input, snap);
      if (tool === 'delete_variable') return planDeleteVariable(input, snap);
      if (SETTINGS_TOOLS.has(tool)) return planSettings(tool, input, snap);
      if (DELETE_TOOLS.has(tool)) return planDelete(tool, input, snap);
      if (tool === 'delete_cta') return planDeleteCta(input, snap);
      if (tool === 'delete_image_layer') return planDeleteImageLayer(input, snap);
      if (tool === 'delete_form') return planDeleteForm(input, snap);
      if (tool === 'add_image_layer') return planAddImageLayer(input, snap);
      if (tool === 'set_image_layer') return planSetImageLayer(input, snap);
      if (tool === 'set_next_rules') return planSetNextRules(input, snap);
      if (tool === 'add_form_field') return planAddFormField(input, snap);
      if (tool === 'set_form_field') return planSetFormField(input, snap);
      if (PUBLISH_TOOLS.has(tool)) return planPublish(tool, snap);
      if (ACCESS_TOOLS.has(tool)) return planAccess(tool, input, snap);
      if (VOICE_TOOLS.has(tool)) return planVoice(input, snap);
      if (VOICE_DELETE_TOOLS.has(tool)) return planDeleteVoice(input, snap);
      if (ADD_HOTSPOT_TOOLS.has(tool)) return planAddHotspot(input, snap);
      if (REPLACE_CAPTURE_TOOLS.has(tool)) return planReplaceCapture(input, snap);
      if (TRANSLATE_TOOLS.has(tool)) return planTranslate(input, snap, setTexts);
      if (SHARE_TOOLS.has(tool)) return planShare(tool, input, snap);
      return { ok: false, code: 'NOT_YET' };
  }
}

// ===== Annulation (§1.6) =====
/**
 * Valeurs à remettre pour annuler, champ par champ. Un champ modifié depuis par la personne (valeur actuelle ≠ `after`)
 * est sauté et compté : ses modifications ne sont jamais annulées.
 */
export function undoPatches(
  changes: Change[],
  current: (table: Change['table'], id: string) => Patch | undefined,
): { patches: Change[]; skipped: number } {
  const patches: Change[] = [];
  let skipped = 0;
  for (const c of changes) {
    const row = current(c.table, c.id);
    if (!row) {
      skipped += Object.keys(c.after).length;
      continue;
    }
    const before: Patch = {};
    const after: Patch = {};
    for (const k of Object.keys(c.after)) {
      if (same(row[k], c.after[k])) {
        before[k] = row[k] ?? null;
        after[k] = c.before[k];
      } else skipped++;
    }
    if (Object.keys(after).length) patches.push({ table: c.table, id: c.id, before, after });
  }
  return { patches, skipped };
}

// ===== Aperçu texte : différence mot à mot =====
export type DiffPart = { kind: 'same' | 'removed' | 'added'; text: string };
/** Différence mot à mot (plus longue sous-suite commune), espaces gardés avec leur mot. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.match(/\s*\S+\s*/g) ?? [];
  const b = after.match(/\s*\S+\s*/g) ?? [];
  if (a.length * b.length > 250_000)
    return [
      ...(before ? [{ kind: 'removed' as const, text: before }] : []),
      ...(after ? [{ kind: 'added' as const, text: after }] : []),
    ];
  const key = (w: string) => w.trim();
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lcs[i]![j] =
        key(a[i]!) === key(b[j]!) ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const out: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (key(a[i]!) === key(b[j]!)) {
      push('same', b[j]!);
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) push('removed', a[i++]!);
    else push('added', b[j++]!);
  }
  while (i < a.length) push('removed', a[i++]!);
  while (j < b.length) push('added', b[j++]!);
  return out;
}
