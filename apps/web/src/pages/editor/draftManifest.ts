import { pageMasks } from '../../lib/publishMasks';
import { DEFAULT_FRAME, ORB_PLACES } from '@flowdsiml/manifest';
import { asOps, htmlMasked, scrollOf } from './html/htmlModel';
import { heldNow } from './html/heldPages';
import { isHidden, skipHidden } from './hiddenSteps';
import type { StepRow } from './types';
import { MANIFEST_SCHEMA_VERSION, manifestSchema, type Manifest } from '@flowdsiml/manifest';
import type { DemoEditor } from './useDemoEditor';
import {
  asAction,
  asAnswers,
  asBeforeAfter,
  asCta,
  asFields,
  asMasks,
  asRects,
  asSettings,
  asStepOptions,
  asZoom,
  freeSpotlightOf,
} from './types';
import { asVideo } from './video/videoModel';
import { playedCuts } from './video/cutEnds';
import { guideStepsOf } from './html/sandboxGuide';
import { questionErrors } from './quizValidation';

/**
 * Manifeste de prévisualisation construit côté client (miroir de publish_demo en SQL),
 * avec les URLs signées des captures privées. Jamais publié tel quel.
 */
export function buildDraftManifest(ed: DemoEditor, workspaceName = ''): Manifest {
  // Pages retenues à cause d'un texte masqué ailleurs : même rendu qu'une fois publiées, si le calcul est fait
  const held = heldNow(ed);
  const demo = ed.demo!;
  const settings = asSettings(demo.settings);
  const all = manifestSchema.parse({
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    demoId: demo.id,
    versionId: 'preview',
    workspaceId: demo.workspace_id,
    // EDT-12 : nom du workspace, comme dans le manifeste publié (migration 131500)
    workspaceName,
    title: demo.title,
    device: demo.device === 'mobile' ? ('mobile' as const) : ('desktop' as const),
    viewport: null,
    // A8 : démo guidée ou Sandbox
    kind: demo.kind === 'sandbox' ? ('sandbox' as const) : ('guided' as const),
    sandbox: demo.kind === 'sandbox' ? sandboxOf(demo.sandbox, ed.steps) : null,
    locale: settings.locale ?? 'fr',
    // EXT-02 §6.4 : réglages de la voix pour toute la démo (mêmes défauts que la publication)
    spotlight: (() => {
      const sp = freeSpotlightOf(settings);
      return sp.enabled
        ? { size: sp.size, dim: sp.dim, fixedOnReducedMotion: sp.fixedOnReducedMotion }
        : null;
    })(),
    voice: {
      captions: settings.voice?.captions !== false,
      player:
        settings.voice?.player === 'bar' || settings.voice?.player === 'orb'
          ? settings.voice.player
          : 'bubble',
      orbLook:
        settings.voice?.orbLook === 'medallion' || settings.voice?.orbLook === 'pearl'
          ? settings.voice.orbLook
          : 'aura',
      // L62 : coin choisi pour l'orbe (comme à la publication : seulement avec le lecteur Orbe)
      orbPlace:
        settings.voice?.player === 'orb' &&
        ORB_PLACES.includes(settings.voice.orbPlace ?? 'auto') &&
        settings.voice.orbPlace
          ? settings.voice.orbPlace
          : 'auto',
    },
    publishedAt: new Date().toISOString(),
    // L25-03 : cadre par défaut tant qu'il n'a pas été réglé (comme à la publication)
    theme: { frame: DEFAULT_FRAME, ...(settings.theme ?? {}) },
    variables: ed.variables.map((v) => ({ key: v.key, label: v.label, default: v.default_value })),
    chapters: ed.chapters.map((c) => ({ id: c.id, title: c.title })),
    steps: ed.steps.map((s) => ({
      id: s.id,
      chapterId: s.chapter_id,
      kind: s.kind,
      image: s.image_path
        ? {
            url: ed.imageUrls[s.image_path] ?? '',
            width: s.image_width ?? 1280,
            height: s.image_height ?? 800,
          }
        : null,
      // L17 : Avant / Après (null tant que la capture « Avant » manque, comme publish_demo)
      beforeAfter:
        s.kind === 'before_after' && s.before_image_path
          ? (() => {
              const ba = asBeforeAfter(s.options);
              return {
                layout: ba.layout,
                labels: ba.labels,
                notes: ba.notes,
                before: {
                  url: ed.imageUrls[s.before_image_path] ?? '',
                  width: s.before_image_width ?? 1280,
                  height: s.before_image_height ?? 800,
                },
                beforeBlurs: asMasks(s.before_blurs),
              };
            })()
          : null,
      // A8 : page HTML (URL signée du bucket html) ; liens résolus comme à la publication
      html:
        s.kind === 'html' && s.html_path
          ? {
              url: ed.imageUrls[s.html_path] ?? '',
              ops: asOps(s.html_ops).filter((o) => o.op !== 'link' || ed.steps.some((x) => x.id === o.value)),
              title: String((s.html_meta as { title?: string } | null)?.title ?? ''),
              viewport: (s.html_meta as { viewport?: { w: number; h: number } } | null)?.viewport ?? null,
              scroll: scrollOf(s.html_meta),
              links: resolveLinks(s, ed.steps),
              // D16 : toute page qui a son enregistrement est vivante (mêmes règles que la publication)
              live:
                s.html_live_path && ed.imageUrls[s.html_live_path] && !htmlMasked(s) && !held.has(s.id)
                  ? { url: ed.imageUrls[s.html_live_path]!, keep: [] }
                  : null,
              fixed: htmlMasked(s) || held.has(s.id),
            }
          : null,
      // F7 : vidéo (URL signée du bucket videos) pour l'aperçu
      video:
        s.kind === 'video' && s.video_path && s.video_duration_ms
          ? (() => {
              const v = asVideo(s.video);
              return {
                url: ed.imageUrls[s.video_path] ?? '',
                durationMs: s.video_duration_ms,
                cuts: playedCuts(s),
                pauses: v.pauses,
                captions: v.captions,
                captionsDefault: v.captionsDefault || v.hasVoice,
                autoplayMuted: v.autoplayMuted,
                hasVoice: v.hasVoice,
                hasSound: v.hasSound,
                frames: Object.fromEntries(
                  Object.entries(v.frames).map(([k, path]) => [k, ed.imageUrls[path] ?? '']),
                ),
                // VIDEO-ZOOM-01 §1 : bulle webcam, comme à la publication (sans fichier, pas de bulle)
                webcam:
                  s.webcam_path && ed.imageUrls[s.webcam_path]
                    ? {
                        url: ed.imageUrls[s.webcam_path],
                        ...(v.webcam ?? { show: true, pos: 'br', size: 'm' }),
                      }
                    : null,
              };
            })()
          : null,
      // L62 : voix off de l'étape (adresse signée du bucket voices), comme à la publication : sans elle
      // l'Aperçu restait muet
      voice:
        s.voice_path && ed.imageUrls[s.voice_path] && s.voice_duration_ms
          ? {
              src: ed.imageUrls[s.voice_path]!,
              durationMs: Math.min(120000, Math.max(1, Math.round(s.voice_duration_ms))),
              transcript: (s.voice_transcript ?? '').trim().slice(0, 4000),
              autoplay: s.voice_autoplay !== false,
            }
          : null,
      title: s.title,
      body: s.body,
      blurs: asRects(s.blurs),
      zoom: asZoom(s.zoom),
      cta: asCta(s.cta),
      gateFormId: s.gate_form_id,
      // L25-01 : page entière par son adresse signée (aperçu du défilement), jamais son chemin
      options: (() => {
        const parsed = asStepOptions(s.options);
        // Images ajoutées visibles, par leur adresse signée (jamais leur chemin)
        const images = (parsed.images ?? [])
          .filter((l) => !l.hidden && l.path && ed.imageUrls[l.path])
          .map((l) => ({ ...l, path: undefined, name: undefined, url: ed.imageUrls[l.path!] }));
        const o = { ...parsed, images: images.length ? images : undefined };
        const fp = o.fullPage;
        return fp
          ? {
              ...o,
              fullPage: {
                ...fp,
                path: undefined,
                url: fp.path ? (ed.imageUrls[fp.path] ?? '') : fp.url,
                // L'aperçu défile sur la page telle qu'elle sera publiée, masques de l'étape compris
                masks: pageMasks(s.blurs, fp) ?? fp.masks,
              },
            }
          : o;
      })(),
      hotspots: ed.hotspots
        .filter((h) => h.step_id === s.id)
        .map((h) => ({
          id: h.id,
          x: h.x,
          y: h.y,
          w: h.w,
          h: h.h,
          title: h.title,
          body: h.body,
          placement: h.placement,
          action: asAction(h.action),
          cta: asCta(h.cta),
          pulse: h.pulse,
          style: settings.mode === 'spotlight' ? 'spotlight' : h.style,
          // A8 : bulle du guide ancrée sur un élément d'une page HTML
          sel: h.sel ?? null,
        })),
    })),
    forms: ed.forms.map((f) => ({
      id: f.id,
      title: f.title,
      description: f.description,
      submitLabel: f.submit_label,
      fields: asFields(f.fields).length
        ? asFields(f.fields)
        : [{ key: 'email', label: 'E-mail', type: 'email', required: true }],
      consentText: f.consent_text,
      skippable: f.skippable,
    })),
    allowedEmbedOrigins: settings.allowedEmbedOrigins ?? [],
    cta: settings.cta ?? null,
    quiz: draftQuiz(ed, settings),
    checklist: settings.checklist?.enabled
      ? {
          title: (settings.checklist.title ?? '').slice(0, 80),
          position: settings.checklist.position ?? 'right',
        }
      : null,
    autoplay: settings.autoplay?.enabled
      ? {
          enabled: true,
          delayMs: Math.min(30000, Math.max(1500, Math.round(settings.autoplay.delayMs || 4000))),
        }
      : null,
  });
  // P2-3 : l'aperçu saute les étapes masquées, comme le lecteur
  return skipHidden(all, ed.steps);
}

/** F2 : quiz du brouillon (questions valides seulement : l'aperçu reste jouable pendant l'édition). */
function draftQuiz(ed: DemoEditor, settings: ReturnType<typeof asSettings>) {
  const q = settings.quiz ?? {};
  const mode = q.mode === 'survey' ? 'survey' : 'quiz';
  const questions = ed.questions
    .map((x) => ({ ...x, answers: asAnswers(x.answers) }))
    .filter((x) => Object.keys(questionErrors(x, mode)).length === 0)
    .map((x) => ({
      id: x.id,
      type: x.type,
      prompt: x.prompt,
      answers: x.answers,
      explanation: x.explanation,
      stepId: x.step_id,
      points: x.points,
    }));
  if (!questions.length) return null;
  return {
    mode,
    threshold: q.threshold ?? 70,
    attempts: q.attempts ?? 3,
    feedback: q.feedback ?? 'each',
    shuffle: q.shuffle ?? true,
    required: q.required ?? true,
    questions,
  };
}

type PageMeta = { url?: string; links?: Array<{ sel: string; href: string; label?: string }> };
/**
 * Adresse comparable : même règle que publish_demo (html_link_key, migration 20261130090500). Une ancre
 * qui est une route (« #/clients », « #!/clients ») fait partie de l'adresse ; toute autre ancre et la
 * barre finale sont ignorées.
 */
export const normUrl = (u: string) => {
  const i = u.indexOf('#');
  const base = (i < 0 ? u : u.slice(0, i)).replace(/\/$/, '');
  const frag = i < 0 ? '' : u.slice(i);
  return base + (/^#[/!]./.test(frag) ? frag.replace(/\/$/, '') : '');
};
/** Liens d'une page vers une autre page de la démo (même adresse) : même règle que publish_demo. */
export function resolveLinks(s: StepRow, steps: StepRow[]) {
  const links = ((s.html_meta as PageMeta | null)?.links ?? []).slice(0, 300);
  const own = normUrl((s.html_meta as PageMeta | null)?.url ?? '');
  const out: Array<{ sel: string; step: string }> = [];
  for (const l of links) {
    // Un lien vers l'adresse de sa propre page n'est pas relié à une autre page de même adresse
    if (normUrl(l.href) === own) continue;
    const target = steps.find(
      (t) =>
        t.kind === 'html' &&
        t.id !== s.id &&
        !isHidden(t) &&
        normUrl((t.html_meta as PageMeta | null)?.url ?? '') === normUrl(l.href),
    );
    if (target) out.push({ sel: l.sel, step: target.id });
  }
  return out;
}
export function sandboxOf(v: unknown, steps: StepRow[]) {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const ids = new Set(steps.map((s) => s.id));
  const start = typeof o.start === 'string' && ids.has(o.start) ? o.start : (steps[0]?.id ?? null);
  return {
    start,
    autoLink: o.autoLink !== false,
    unlinked: o.unlinked === 'none' || o.unlinked === 'highlight' ? o.unlinked : ('toast' as const),
    guide: o.guide === true,
    keyPages: Array.isArray(o.keyPages)
      ? o.keyPages.filter((k): k is string => typeof k === 'string' && ids.has(k))
      : [],
    // A8 : ordre du guide ; les étapes orphelines sont gardées pour être signalées dans le plan
    guideSteps: guideStepsOf(o),
  };
}
