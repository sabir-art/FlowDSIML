import { manifestSchema, type Manifest } from '@flowdsiml/manifest';
import { plainLogo } from '../../lib/publishMasks';
import { isHidden } from './hiddenSteps';

/**
 * Publication · résumé des différences avec la version en ligne (docs/ux/specs/publication-differences.md §2, §3).
 * Compare le manifeste publié (`demo_versions.manifest`) au manifeste du brouillon (`buildDraftManifest`), par
 * identifiant : une ligne par catégorie non vide, dans l'ordre de la spec. L'accès, les liens, les commentaires et les
 * notes n'y sont pas (ils ne passent pas par la publication). Fonction pure, partagée par le dialogue de publication et
 * par l'agent (`get_publish_diff`). Testé par publishDiff.test.ts.
 */
export type DiffTone = 'add' | 'mod' | 'mov' | 'del';
export type DiffTarget =
  | { kind: 'step'; n: number; title: string }
  | { kind: 'steps'; list: number[] }
  | { kind: 'keys'; keys: string[] };
export interface DiffLine {
  /** Clé de la ligne (`editor.publishDiff.line.<key>`). */
  key: string;
  tone: DiffTone;
  count: number;
  target?: DiffTarget;
}
export type PublishDiff =
  | { kind: 'first'; steps: number }
  | { kind: 'same'; at: string }
  | { kind: 'changes'; at: string; total: number; lines: DiffLine[] }
  | { kind: 'error' };

type Step = Manifest['steps'][number];
type Rec = Record<string, unknown>;
const json = (v: unknown) => JSON.stringify(v ?? null);
const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
/** Une étape, ou la liste des étapes (numéros dans le brouillon). */
const steps = (ns: number[]): DiffTarget =>
  ns.length === 1 ? { kind: 'steps', list: ns } : { kind: 'steps', list: [...ns].sort((a, b) => a - b) };

/** Ce qui compte pour une bulle : texte, place, action (spec §2). */
const bubble = (h: Step['hotspots'][number]) =>
  json([h.title, h.body, h.x, h.y, h.w, h.h, h.placement, h.action, h.cta, h.style]);
const rect = (m: Rec) => json([m.x, m.y, m.w, m.h, m.kind ?? null]);

/** Réglages du thème et du lecteur comparés, avec leur nom affiché (clés `editor.publishDiff.theme.*`). */
const THEME_KEYS: Array<[string, string[]]> = [
  ['primary', ['primary', 'onPrimary']],
  ['hotspot', ['hotspot']],
  ['background', ['background', 'backgroundGradient', 'surface']],
  ['text', ['text']],
  ['font', ['fontFamily', 'fontUrl']],
  ['radius', ['radius']],
  ['buttonRadius', ['buttonRadius']],
  ['logo', ['logoUrl', 'showBranding']],
  ['progress', ['progress']],
  ['frame', ['frame']],
];
const PLAYER_KEYS: Array<[string, string[]]> = [
  ['captions', ['captions']],
  ['player', ['player']],
  ['orb', ['orbLook']],
  ['orbPlace', ['orbPlace']],
];
function changedKeys(a: Rec, b: Rec, groups: Array<[string, string[]]>) {
  return groups.filter(([, keys]) => keys.some((k) => json(a[k]) !== json(b[k]))).map(([name]) => name);
}

export function publishDiff(
  live: { manifest: unknown; publishedAt: string } | null,
  draft: Manifest,
  /** Étapes de l'éditeur, masquées comprises : elles donnent les numéros affichés (P2-3). */
  order: ReadonlyArray<{ id: string; options?: unknown }> = draft.steps,
): PublishDiff {
  if (!live) return { kind: 'first', steps: draft.steps.length };
  const parsed = manifestSchema.safeParse(live.manifest);
  if (!parsed.success) return { kind: 'error' };
  const was = parsed.data;
  const at = live.publishedAt;
  const lines: DiffLine[] = [];
  const push = (key: string, tone: DiffTone, count: number, target?: DiffTarget) => {
    if (count > 0) lines.push({ key, tone, count, ...(target ? { target } : {}) });
  };

  // ----- Étapes : ajoutées, supprimées, déplacées -----
  const old = byId(was.steps);
  const now = byId(draft.steps);
  const rank = new Map(order.map((s, i) => [s.id, i + 1]));
  const n = (s: { id: string }) => rank.get(s.id) ?? 0;
  const off = new Set(order.filter(isHidden).map((s) => s.id));
  const added = draft.steps.map((s) => ({ s, n: n(s) })).filter(({ s }) => !old.has(s.id));
  const gone = was.steps.map((s, i) => ({ s, n: i + 1 })).filter(({ s }) => !now.has(s.id));
  const removed = gone.filter(({ s }) => !off.has(s.id));
  // Encore dans l'éditeur, mais masquée : elle quitte la version en ligne sans être supprimée
  const masked = gone.filter(({ s }) => off.has(s.id)).map(({ s }) => ({ s, n: n(s) }));
  const keptNow = draft.steps.filter((s) => old.has(s.id)).map((s) => s.id);
  const keptWas = was.steps.filter((s) => now.has(s.id)).map((s) => s.id);
  const moved = keptNow.filter((id, i) => keptWas[i] !== id).length;
  const one = (x: { s: Step; n: number }[]): DiffTarget | undefined =>
    x.length === 1 ? { kind: 'step', n: x[0]!.n, title: x[0]!.s.title } : undefined;
  push('stepsAdded', 'add', added.length, one(added));
  push('stepsRemoved', 'del', removed.length, one(removed));
  push('stepsHidden', 'del', masked.length, one(masked));
  push('stepsMoved', 'mov', moved);

  // ----- Bulles, titres, zones floutées, voix off : étapes présentes des deux côtés -----
  let bubbles = 0;
  const bubbleSteps: number[] = [];
  const titleSteps: number[] = [];
  const textSteps: number[] = [];
  const voiceSteps: number[] = [];
  let blursAdded = 0;
  let blursRemoved = 0;
  draft.steps.forEach((s) => {
    const p = old.get(s.id);
    if (!p) return;
    const before = byId(p.hotspots);
    const after = byId(s.hotspots);
    const changed =
      s.hotspots.filter((h) => !before.has(h.id) || bubble(before.get(h.id)!) !== bubble(h)).length +
      p.hotspots.filter((h) => !after.has(h.id)).length;
    if (changed) {
      bubbles += changed;
      bubbleSteps.push(n(s));
    }
    if (p.title.trim() !== s.title.trim()) titleSteps.push(n(s));
    if (p.body.trim() !== s.body.trim()) textSteps.push(n(s));
    const was2 = new Set((p.blurs as Rec[]).map(rect));
    const now2 = new Set((s.blurs as Rec[]).map(rect));
    blursAdded += [...now2].filter((r) => !was2.has(r)).length;
    blursRemoved += [...was2].filter((r) => !now2.has(r)).length;
    // Voix off : script ou audio changé (le chemin diffère toujours entre brouillon et version publiée)
    const v = (x: Step) => (x.voice ? json([x.voice.transcript, x.voice.durationMs]) : null);
    if (v(p) !== v(s)) voiceSteps.push(n(s));
  });
  push('bubbles', 'mod', bubbles, steps(bubbleSteps));
  push('titles', 'mod', titleSteps.length, steps(titleSteps));
  push('texts', 'mod', textSteps.length, steps(textSteps));

  // ----- Chapitres -----
  const chWas = byId(was.chapters);
  const chNow = byId(draft.chapters);
  push('chaptersAdded', 'add', draft.chapters.filter((c) => !chWas.has(c.id)).length);
  push(
    'chaptersChanged',
    'mod',
    draft.chapters.filter((c) => chWas.has(c.id) && chWas.get(c.id)!.title !== c.title).length,
  );
  push('chaptersRemoved', 'del', was.chapters.filter((c) => !chNow.has(c.id)).length);

  // ----- Zones floutées -----
  push('blursAdded', 'add', blursAdded);
  push('blursRemoved', 'del', blursRemoved);

  // ----- Quiz, formulaire, voix off -----
  const qWas = byId(was.quiz?.questions ?? []);
  const qNow = byId(draft.quiz?.questions ?? []);
  push('quizAdded', 'add', [...qNow.keys()].filter((id) => !qWas.has(id)).length);
  push(
    'quizChanged',
    'mod',
    [...qNow.values()].filter((q) => qWas.has(q.id) && json(qWas.get(q.id)) !== json(q)).length,
  );
  push('quizRemoved', 'del', [...qWas.keys()].filter((id) => !qNow.has(id)).length);
  const forms = (m: Manifest) => json([...m.forms].sort((a, b) => a.id.localeCompare(b.id)));
  push('form', 'mod', forms(was) !== forms(draft) ? 1 : 0);
  push('voice', 'mod', voiceSteps.length, steps(voiceSteps));

  // ----- Thème et réglages du lecteur : 1 chacun -----
  // Logo publié sous le nom de sa copie réduite (lib/publish.ts) : le même logo
  const copy = draft.theme.logoUrl ? plainLogo(was.demoId, draft.theme.logoUrl)?.url : undefined;
  const shown = copy && copy === was.theme.logoUrl ? { ...draft.theme, logoUrl: copy } : draft.theme;
  const theme = changedKeys(was.theme as Rec, shown as Rec, THEME_KEYS);
  if (theme.length) push('theme', 'mod', 1, { kind: 'keys', keys: theme });
  const player = changedKeys(was.voice as Rec, draft.voice as Rec, PLAYER_KEYS);
  if (player.length) push('player', 'mod', 1, { kind: 'keys', keys: player });

  if (!lines.length) return { kind: 'same', at };
  return { kind: 'changes', at, total: lines.reduce((n, l) => n + l.count, 0), lines };
}
