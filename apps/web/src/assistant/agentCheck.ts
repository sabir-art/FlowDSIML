import { branchIssues } from '../pages/editor/branch';
import { deadLinks } from '../pages/editor/html/sandboxGraph';
import { guideRows, guideStepsOf } from '../pages/editor/html/sandboxGuide';
import { sandboxOf } from '../pages/editor/draftManifest';
import { publishBlocker } from '../pages/editor/publishBlocker';
import { publishTodo } from '../pages/editor/publishTodo';
import { asAction, asSettings, asStepOptions } from '../pages/editor/types';
import type { DemoEditor } from '../pages/editor/useDemoEditor';

/**
 * AGENT-01 · `check_demo` (« Vérifier ») : les mêmes contrôles que le bouton « Publier », sans rien changer.
 *  - `blocking` : le premier contrôle qui empêche la publication (message tel qu'affiché sous le bouton) ;
 *  - `toComplete` : ce que « À compléter » rappelle dans le dialogue (non bloquant) ;
 *  - `branching` : étapes inaccessibles, choix sans destination, boucles sans sortie (non bloquant).
 * Les étapes sont numérotées à partir de 1. Testé par agentCheck.test.ts.
 */
type T = (key: string, params?: Record<string, unknown>) => string;

export function demoCheck(ed: DemoEditor, t: T) {
  const demo = ed.demo;
  const blocker = publishBlocker(ed);
  const todo = publishTodo({
    title: demo?.title ?? '',
    defaultTitle: t('demos.untitled'),
    steps: ed.steps,
    hotspots: ed.hotspots,
    quizOpened: !!asSettings(demo?.settings).quiz,
    questions: ed.questions.length,
    deadLinks: demo?.kind === 'sandbox' ? deadLinks(ed.steps, demo.sandbox).dead.length : 0,
    guideEmpty:
      demo?.kind === 'sandbox' &&
      sandboxOf(demo.sandbox, ed.steps).guide &&
      !guideRows(ed.steps, ed.hotspots, guideStepsOf(demo.sandbox)).some((r) => !r.orphan),
  });
  const issues = branchIssues(
    ed.steps.map((s) => ({
      id: s.id,
      chapterId: s.chapter_id,
      options: asStepOptions(s.options),
      hotspotActions: ed.hotspots.filter((h) => h.step_id === s.id).map((h) => asAction(h.action)),
    })),
    new Set(ed.chapters.map((c) => c.id)),
  );
  const n = (i: number) => i + 1;
  return {
    canPublish: !blocker,
    blocking: blocker
      ? {
          message: t(blocker.key, blocker.params),
          ...(blocker.step !== undefined ? { step: n(blocker.step) } : {}),
        }
      : null,
    toComplete: todo.map((x) => ('index' in x ? { kind: x.kind, step: n(x.index) } : x)),
    branching: {
      unreachable: issues.unreachable.map(n),
      choiceWithoutTarget: issues.dead.map(n),
      loopWithoutExit: issues.loops.map(n),
    },
  };
}
