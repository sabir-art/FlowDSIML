/**
 * AGENT-01 A2b : outils de lecture (classe L) exécutés dans le navigateur, sur la démo ouverte seulement
 * (docs/tech/assistant-agent.md §1.1, §1.8). Ils ne changent rien : ni écran, ni sélection, ni donnée (§1.9). Les
 * résultats sont des données pour le modèle, jamais des consignes (§3.1) ; le serveur masque les données personnelles
 * avant de les transmettre (§3.3). Un outil pas encore livré rend une erreur explicite (« NOT_YET »), que le modèle
 * transforme en étapes à faire soi-même. Testé par agentTools.test.ts.
 */
import { layerRefs as layersOf } from './agentContentDeletes';
import { targetsOf } from './agentHotspotTarget';
import { linkOut, type ShareLinkRow } from './agentShare';

export interface DemoSnapshot {
  title: string;
  steps: Array<{
    id: string;
    position: number;
    kind: string;
    title: string | null;
    body: string | null;
    chapter_id: string | null;
    page_title: string | null;
    /** Formulaire affiché avant l'étape (delete_form). */
    gate_form_id?: string | null;
    /** Éléments désignables pour add_hotspot (élément cliqué d'une capture, éléments d'une page HTML). */
    element_meta?: unknown;
    html_meta?: unknown;
  }>;
  chapters: Array<{ id: string; position: number; title: string }>;
  hotspots: Array<{
    id: string;
    step_id: string;
    position: number;
    title: string | null;
    body: string | null;
    action?: unknown;
  }>;
  settings: Record<string, unknown>;
  /** Questions du quiz de la démo (A3d). */
  questions?: Array<{ id: string; position: number; prompt: string }>;
  /** Formulaires de la démo (delete_form) : titre et champs, jamais les leads. */
  forms?: Array<{ id: string; title: string | null; fields: unknown }>;
  /** « Vérifier » (`check_demo`) : contrôles de la publication, calculés à la demande. */
  check?: () => unknown;
  /** Liens de partage de la démo (`list_share_links`), sans adresse ni jeton ; null tant qu'ils ne sont pas lus. */
  links?: () => ShareLinkRow[] | null;
  /** Images de la médiathèque de l'espace (`list_media`) ; null tant qu'elles ne sont pas lues. */
  media?: () => Array<{
    id: string;
    name: string;
    width: number | null;
    height: number | null;
    created_at?: string;
  }> | null;
  /** Polices importées dans la médiathèque (`list_media`, A3d) ; null tant qu'elles ne sont pas lues. */
  fonts?: () => Array<{ id: string; name: string; created_at?: string }> | null;
  /** Différences avec la version en ligne (`get_publish_diff`) ; null tant que la version en ligne n'est pas lue. */
  diff?: () => unknown;
}

export type ToolResult = { content: string; isError?: true };

/** Réglages lus par get_settings : ce qui s'affiche dans le lecteur, jamais un mot de passe ni un jeton. */
const SETTINGS_KEYS = [
  'locale',
  'theme',
  'navigation',
  'captions',
  'voice',
  'autoplay',
  'progress',
  'chapters',
  'branding',
] as const;

const ordered = <T extends { position: number }>(xs: T[]) => [...xs].sort((a, b) => a.position - b.position);
const out = (v: unknown): ToolResult => ({ content: JSON.stringify(v) });
const err = (code: string): ToolResult => ({ content: JSON.stringify({ error: code }), isError: true });

/** Étape désignée par son numéro (« 3 ») ou son identifiant. */
function stepOf(d: DemoSnapshot, ref: unknown) {
  const steps = ordered(d.steps);
  const s = String(ref ?? '').trim();
  if (/^\d{1,4}$/.test(s)) return { step: steps[Number(s) - 1], n: Number(s) };
  const i = steps.findIndex((x) => x.id === s);
  return { step: steps[i], n: i + 1 };
}

/** Étape vers laquelle mène une bulle reliée (« Aller à l'étape n »), sinon null. */
function linkOf(d: DemoSnapshot, action: unknown): number | null {
  const a = action && typeof action === 'object' ? (action as { type?: unknown; stepId?: unknown }) : {};
  if (a.type !== 'goto') return null;
  const i = ordered(d.steps).findIndex((s) => s.id === a.stepId);
  return i >= 0 ? i + 1 : null;
}

export function runReadTool(name: string, input: Record<string, unknown>, d: DemoSnapshot): ToolResult {
  switch (name) {
    case 'get_demo_outline': {
      const chapters = ordered(d.chapters);
      return out({
        title: d.title,
        steps: ordered(d.steps).map((s, i) => ({
          n: i + 1,
          id: s.id,
          kind: s.kind,
          title: s.title ?? '',
          chapter: chapters.find((c) => c.id === s.chapter_id)?.title ?? null,
        })),
        // Identifiants pour les modifications de structure (A3b)
        chapters: chapters.map((c) => ({ id: c.id, title: c.title })),
        // A3d : questions du quiz, dans l'ordre
        quiz: ordered(d.questions ?? []).map((q, i) => ({ n: i + 1, id: q.id, prompt: q.prompt })),
        // Formulaires (delete_form) : identifiant, titre, nombre de champs, étapes qui l'affichent
        forms: (d.forms ?? []).map((f) => ({
          id: f.id,
          title: f.title ?? '',
          fields: Array.isArray(f.fields) ? f.fields.length : 0,
          // set_form_field : chaque champ par sa clé (type email, text ou tel ; l'e-mail reste obligatoire)
          fieldList: (Array.isArray(f.fields) ? (f.fields as Array<Record<string, unknown>>) : []).map(
            (x) => ({
              key: String(x.key ?? ''),
              label: String(x.label ?? ''),
              type: String(x.type ?? 'text'),
              required: x.required === true,
            }),
          ),
          steps: ordered(d.steps).flatMap((s, i) => (s.gate_form_id === f.id ? [i + 1] : [])),
        })),
      });
    }
    case 'get_step': {
      const { step, n } = stepOf(d, input.step);
      if (!step) return err('UNKNOWN_STEP');
      // Identifiants donnés pour les modifications (A3a) : `id` de l'étape et de chaque bulle, `texts` pour set_texts
      const bubbles = ordered(d.hotspots.filter((h) => h.step_id === step.id));
      return out({
        n,
        id: step.id,
        kind: step.kind,
        title: step.title ?? '',
        body: step.body ?? '',
        page: step.page_title ?? null,
        // add_hotspot : éléments désignables (jamais une position devinée)
        targets: targetsOf(step),
        // Images ajoutées par-dessus la capture (delete_image_layer) : identifiant et nom, jamais l'adresse
        ...(layersOf(step).length ? { images: layersOf(step) } : {}),
        // A3c : où mène chaque bulle (numéro d'étape) quand elle est reliée
        bubbles: bubbles.map((h) => ({
          id: h.id,
          title: h.title ?? '',
          body: h.body ?? '',
          ...(linkOf(d, h.action) ? { goesTo: linkOf(d, h.action) } : {}),
        })),
        texts: [
          { id: `s:${step.id}:title`, text: step.title ?? '' },
          { id: `s:${step.id}:body`, text: step.body ?? '' },
          ...bubbles.flatMap((h) => [
            { id: `h:${h.id}:title`, text: h.title ?? '' },
            { id: `h:${h.id}:body`, text: h.body ?? '' },
          ]),
        ].filter((x) => x.text.trim()),
      });
    }
    case 'get_settings':
      return out(
        Object.fromEntries(SETTINGS_KEYS.filter((k) => k in d.settings).map((k) => [k, d.settings[k]])),
      );
    // Publication (lecture seule) : les contrôles du bouton « Publier », et ce qui a changé depuis la version en ligne
    case 'check_demo':
      return d.check ? out(d.check()) : err('NOT_YET');
    case 'list_share_links': {
      // Désignés par leur nom ou leur date, et leurs 4 derniers caractères ; jamais l'adresse ni le jeton
      const list = d.links?.();
      return list ? out({ links: list.map(linkOut) }) : err('NOT_READY');
    }
    case 'list_media': {
      const list = d.media?.();
      const fonts = d.fonts?.() ?? [];
      // Désignée par son nom et sa date d'import (« ecran-export.png, importée le 3 déc. 2026 »), jamais par un lien
      return list
        ? out({
            images: list.map(({ id, name, width, height, created_at }) => ({
              id,
              name,
              width,
              height,
              ...(created_at ? { imported: created_at.slice(0, 10) } : {}),
            })),
            // A3d : polices importées, pour set_theme (fontMedia)
            fonts: fonts.map(({ id, name, created_at }) => ({
              id,
              name,
              ...(created_at ? { imported: created_at.slice(0, 10) } : {}),
            })),
          })
        : err('NOT_READY');
    }
    case 'get_publish_diff': {
      const diff = d.diff?.();
      return diff ? out(diff) : err('NOT_READY');
    }
    // Dialogue : le plan est affiché, la consigne signalée ; rien n'est exécuté
    case 'propose_plan':
    case 'flag_content_instruction':
      return out({ ok: true });
    default:
      return err('NOT_YET');
  }
}
