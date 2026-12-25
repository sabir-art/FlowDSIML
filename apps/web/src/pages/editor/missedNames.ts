import { matchText } from '@flowdsiml/core';
import { asOps } from './html/htmlModel';
import type { DemoEditor } from './useDemoEditor';
import type { StepRow } from './types';

/**
 * Démos enregistrées avant le 25/12 : la détection à la capture laissait passer les noms à accent ou à apostrophe
 * (« Élodie LEFÈVRE »). Le bilan de Publier relit donc les textes que l'éditeur a : titre et bulles de l'étape, copie
 * d'une page HTML. Le texte écrit dans une image ne se relit pas ; les boutons et liens relevés à la capture sont
 * traités avec leur boîte (detections.ts). Aucun nom n'est envoyé ni
 * enregistré : le bilan gardé à la publication ne reçoit que les numéros des étapes.
 */

/**
 * Motif d'avant. Un nom qu'il voyait déjà en entier a été masqué à la capture, ou gardé exprès par l'auteur : il
 * n'est pas signalé de nouveau à chaque publication.
 */
const BEFORE = /\b[A-ZÉÈ][a-zà-ÿ]+(?:-[A-ZÉÈ][a-zà-ÿ]+)?[ ]+[A-ZÉÈ]{2,}(?:[- ][A-ZÉÈ]{2,})*\b/g;

/** Noms que la détection d'avant ne voyait pas, ou seulement en partie. */
export function missedNames(text: string): string[] {
  const seen = new Set(text.match(BEFORE) ?? []);
  return matchText(text)
    .filter((m) => m.type === 'name')
    .map((m) => text.slice(m.start, m.end))
    .filter((n) => !seen.has(n));
}

/** Opérations de l'éditeur qui retirent le texte d'origine du fichier publié. */
const HIDES = ['blur', 'mask', 'hide', 'remove', 'text'];

/** Noms encore lisibles dans la copie d'une page, une fois les masquages de l'éditeur appliqués. */
export function namesInPage(html: string, ops: ReturnType<typeof asOps>): string[] {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const hidden = ['script', 'style', 'noscript', 'template', '[data-fd-blurred]'];
  for (const el of d.querySelectorAll(hidden.join(','))) el.remove();
  for (const o of ops)
    if (HIDES.includes(o.op))
      try {
        for (const el of d.querySelectorAll(o.sel)) el.remove();
      } catch {
        /* sélecteur illisible : rien n'est masqué */
      }
  const out: string[] = [];
  // Page masquée en entier : plus de corps
  const walk = d.createTreeWalker(d.body ?? d, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push(...missedNames(n.nodeValue ?? ''));
  for (const o of ops) if (o.op === 'text' && typeof o.value === 'string') out.push(...missedNames(o.value));
  return out;
}

const plain = (html: string | null | undefined) =>
  new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent ?? '';

type Step = Pick<StepRow, 'id' | 'title' | 'kind' | 'html_path' | 'html_ops'>;

/** Copies des pages HTML de la démo, par chemin. Une page illisible est absente : elle n'arrête pas la publication. */
export async function readPages(editor: Pick<DemoEditor, 'steps' | 'imageUrls'>) {
  const pages = new Map<string, string>();
  await Promise.all(
    editor.steps.map(async (s) => {
      const url = s.kind === 'html' && s.html_path ? editor.imageUrls[s.html_path] : undefined;
      if (!url) return;
      const r = await fetch(url).catch(() => null);
      if (r?.ok) pages.set(s.html_path!, await r.text());
    }),
  );
  return pages;
}

/** Nombre de noms oubliés par étape ; un même nom ne compte qu'une fois dans une étape. */
export function missedByStep(
  steps: readonly Step[],
  hotspots: ReadonlyArray<{ step_id: string; title: string; body: string | null }>,
  pages: ReadonlyMap<string, string>,
): number[] {
  return steps.map((s) => {
    const names = missedNames(s.title);
    for (const h of hotspots)
      if (h.step_id === s.id) names.push(...missedNames(h.title), ...missedNames(plain(h.body)));
    const page = s.kind === 'html' && s.html_path ? pages.get(s.html_path) : undefined;
    if (page) names.push(...namesInPage(page, asOps(s.html_ops)));
    return new Set(names).size;
  });
}
