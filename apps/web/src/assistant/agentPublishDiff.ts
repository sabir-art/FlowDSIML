/**
 * AGENT-01 · `get_publish_diff` : ce qui a changé depuis la version en ligne. Compare le manifeste publié
 * (`demo_versions.manifest`, mêmes identifiants que les lignes de l'éditeur) au brouillon ouvert : étapes ajoutées,
 * retirées, modifiées (titre, texte, bulles, voix off), ordre, titre de la démo. Rien n'est écrit. Fonction pure,
 * testée par agentPublishDiff.test.ts.
 */
interface DraftStep {
  id: string;
  position: number;
  title: string | null;
  body: string | null;
  voice_path?: string | null;
}
interface DraftHotspot {
  id: string;
  step_id: string;
  title: string | null;
  body: string | null;
}
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const same = (a: unknown, b: unknown) => str(a).trim() === str(b).trim();

export type PublishDiff =
  | { published: false }
  | {
      published: true;
      version: number | null;
      unchanged: boolean;
      titleChanged: boolean;
      added: number[];
      removed: string[];
      changed: Array<{ step: number; what: Array<'title' | 'text' | 'bubbles' | 'voice'> }>;
      reordered: boolean;
    };

export function publishDiff(
  live: { manifest: unknown; number?: number | null } | null,
  draft: { title: string; steps: DraftStep[]; hotspots: DraftHotspot[] },
): PublishDiff {
  if (!live || !isRec(live.manifest)) return { published: false };
  const m = live.manifest;
  const was = (Array.isArray(m.steps) ? m.steps : []).filter(isRec);
  const byId = new Map(was.map((s) => [str(s.id), s]));
  const steps = [...draft.steps].sort((a, b) => a.position - b.position);
  const now = new Set(steps.map((s) => s.id));
  const added: number[] = [];
  const changed: Array<{ step: number; what: Array<'title' | 'text' | 'bubbles' | 'voice'> }> = [];
  steps.forEach((s, i) => {
    const p = byId.get(s.id);
    if (!p) return void added.push(i + 1);
    const what: Array<'title' | 'text' | 'bubbles' | 'voice'> = [];
    if (!same(p.title, s.title)) what.push('title');
    if (!same(p.body, s.body)) what.push('text');
    const before = (Array.isArray(p.hotspots) ? p.hotspots : []).filter(isRec);
    const after = draft.hotspots.filter((h) => h.step_id === s.id);
    const bubbles =
      before.length !== after.length ||
      after.some((h) => {
        const b = before.find((x) => str(x.id) === h.id);
        return !b || !same(b.title, h.title) || !same(b.body, h.body);
      });
    if (bubbles) what.push('bubbles');
    if (!!p.voice !== !!s.voice_path) what.push('voice');
    if (what.length) changed.push({ step: i + 1, what });
  });
  const removed = was.filter((s) => !now.has(str(s.id))).map((s) => str(s.title));
  const kept = steps.filter((s) => byId.has(s.id)).map((s) => s.id);
  const order = was.map((s) => str(s.id)).filter((id) => now.has(id));
  const reordered = kept.some((id, i) => order[i] !== id);
  const titleChanged = !same(m.title, draft.title);
  return {
    published: true,
    version: live.number ?? null,
    unchanged: !added.length && !removed.length && !changed.length && !reordered && !titleChanged,
    titleChanged,
    added,
    removed,
    changed,
    reordered,
  };
}
