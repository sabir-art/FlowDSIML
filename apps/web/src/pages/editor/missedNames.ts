import { useEffect, useMemo, useState } from 'react';
import { matchText } from '@flowdsiml/core';
import type { Json } from '@flowdsiml/supabase-types';
import { asOps } from './html/htmlModel';
import { isHidden } from './hiddenSteps';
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

type Step = Pick<StepRow, 'id' | 'title' | 'kind' | 'html_path' | 'html_ops' | 'element_meta'> & {
  options?: unknown;
};

// ───────────────────────── Noms ignorés par l'auteur (ED-07) ─────────────────────────
// Rangés avec les détections de l'étape (`element_meta.pii`), que la base compte déjà dans son bilan : une empreinte, jamais
// le nom. Un texte modifié donne un autre nom, donc une autre empreinte : il redevient à vérifier.

type Entry = { type?: string; ignored?: boolean; key?: string } | null;
const entriesOf = (s: Pick<StepRow, 'element_meta'>): Entry[] => {
  const pii = (s.element_meta as { pii?: unknown } | null)?.pii;
  return Array.isArray(pii) ? (pii as Entry[]) : [];
};

/** Empreinte courte d'un nom (cyrb53). */
export function nameKey(name: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of name) {
    const n = c.codePointAt(0)!;
    a = Math.imul(a ^ n, 2654435761);
    b = Math.imul(b ^ n, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Nom fictif mis à la place d'un vrai (« Masquer ») : toujours le même pour un même nom, dans toute la démo. */
export function fakeName(name: string, fakes: readonly string[]): string {
  return fakes[parseInt(nameKey(name), 36) % fakes.length] ?? '';
}

export const isIgnored = (s: Pick<StepRow, 'element_meta'>, name: string) => {
  const key = nameKey(name);
  return entriesOf(s).some((e) => e?.ignored === true && e.key === key);
};

/** `element_meta` avec un nom ignoré, ou de nouveau à vérifier. */
export function setIgnored(s: Pick<StepRow, 'element_meta'>, name: string, on: boolean): NonNullable<Json> {
  const key = nameKey(name);
  const rest = entriesOf(s).filter((e) => e?.key !== key);
  return {
    ...((s.element_meta as Record<string, unknown> | null) ?? {}),
    pii: on ? [...rest, { type: 'name', ignored: true, key }] : rest,
  } as unknown as NonNullable<Json>;
}

// ───────────────────────── Lecture des pages ─────────────────────────

/** Copies déjà lues, par chemin (le fichier d'un chemin ne change pas). */
const copies = new Map<string, Promise<string>>();
function readPage(path: string, url: string): Promise<string> {
  let p = copies.get(path);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
    copies.set(path, p);
    p.catch(() => copies.delete(path));
  }
  return p;
}

/** Noms lisibles dans la page HTML de l'étape, ignorés compris, chacun une fois. */
export function usePageNames(editor: Pick<DemoEditor, 'imageUrls'>, step: StepRow): string[] {
  const path = step.kind === 'html' ? step.html_path : null;
  const url = path ? editor.imageUrls[path] : undefined;
  const [page, setPage] = useState<{ path: string; html: string } | null>(null);
  useEffect(() => {
    if (!path || !url) return;
    let alive = true;
    readPage(path, url).then(
      (html) => alive && setPage({ path, html }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [path, url]);
  return useMemo(
    () => (page && page.path === path ? [...new Set(namesInPage(page.html, asOps(step.html_ops)))] : []),
    [page, path, step.html_ops],
  );
}

/** Copies des pages HTML de la démo, par chemin. Une page illisible est absente : elle n'arrête pas la publication. */
export async function readPages(editor: Pick<DemoEditor, 'steps' | 'imageUrls'>) {
  const pages = new Map<string, string>();
  await Promise.all(
    editor.steps.map(async (s) => {
      const url = s.kind === 'html' && s.html_path ? editor.imageUrls[s.html_path] : undefined;
      if (!url) return;
      const html = await readPage(s.html_path!, url).catch(() => null);
      if (html !== null) pages.set(s.html_path!, html);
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
    // Étape masquée : rien n'en est publié
    if (isHidden(s)) return 0;
    const names = missedNames(s.title);
    for (const h of hotspots)
      if (h.step_id === s.id) names.push(...missedNames(h.title), ...missedNames(plain(h.body)));
    const page = s.kind === 'html' && s.html_path ? pages.get(s.html_path) : undefined;
    if (page) names.push(...namesInPage(page, asOps(s.html_ops)));
    return [...new Set(names)].filter((n) => !isIgnored(s, n)).length;
  });
}
