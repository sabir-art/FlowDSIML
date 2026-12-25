import { useEffect, useState } from 'react';
import { hasHtmlMask, heldPages } from '@flowdsiml/core';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { asOps, htmlMasked } from './htmlModel';

/**
 * Spec vivant-repli §9 : pages d'un Sandbox qui passeront en copie fixe parce que leur code contient encore un texte
 * masqué ou remplacé sur une AUTRE page. Même calcul qu'à la publication (packages/core, heldPages) ; rien n'est lu
 * tant qu'aucune page n'est modifiée. Rend, pour chaque page, l'étape d'où vient le texte (null : inconnue).
 */
export type Held = ReadonlyMap<string, string | null>;
const NONE: Held = new Map();

/** Dernier calcul, partagé par la bande, l'aperçu et la fenêtre de publication. */
let last: { key: string; run: Promise<Held>; done: Held | null } | null = null;

const htmlSteps = (ed: DemoEditor) =>
  ed.demo?.kind === 'sandbox' ? ed.steps.filter((s) => s.kind === 'html' && s.html_path) : [];

/** Ce dont le résultat dépend, ou null s'il n'y a rien à chercher. */
function keyOf(ed: DemoEditor): string | null {
  const steps = htmlSteps(ed);
  const edited = (s: StepRow) => hasHtmlMask(asOps(s.html_ops));
  if (!steps.some(edited) || !steps.some((s) => s.html_live_path && !htmlMasked(s))) return null;
  // Fichiers pas encore signés : rien à lire pour l'instant
  if (steps.some((s) => !ed.imageUrls[s.html_path!])) return null;
  return JSON.stringify(
    steps.map((s) => [
      s.id,
      s.html_path,
      s.html_live_path,
      asOps(s.html_ops).filter((o) => hasHtmlMask([o])),
    ]),
  );
}

async function text(url: string): Promise<string> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.text();
}

function compute(ed: DemoEditor): Promise<Held> {
  return Promise.all(
    htmlSteps(ed).map(async (s) => {
      const live = s.html_live_path && !htmlMasked(s) ? ed.imageUrls[s.html_live_path] : undefined;
      return {
        id: s.id,
        html: await text(ed.imageUrls[s.html_path!]!),
        ops: asOps(s.html_ops),
        live: live ? () => text(live) : null,
      };
    }),
  ).then(heldPages);
}

/** Résultat déjà connu pour l'état courant de la démo (aperçu) ; sinon aucune page. */
export const heldNow = (ed: DemoEditor): Held => (last?.done && last.key === keyOf(ed) ? last.done : NONE);

/** `ready` : la recherche est finie (ou inutile). Un échec de lecture ne retient aucune page : la publication vérifie. */
export function useHeldPages(ed: DemoEditor): { held: Held; ready: boolean } {
  const key = keyOf(ed);
  const [state, setState] = useState<{ key: string; held: Held } | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    // Une frappe dans un texte remplacé ne relance pas la lecture à chaque lettre
    const timer = window.setTimeout(
      () => {
        if (last?.key !== key) {
          const mine = { key, run: compute(ed).catch(() => NONE), done: null as Held | null };
          last = mine;
          void mine.run.then((h) => (mine.done = h));
        }
        void last!.run.then((held) => alive && setState({ key, held }));
      },
      last?.key === key ? 0 : 600,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // La clé dit tout ce dont le résultat dépend
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!key) return { held: NONE, ready: true };
  return state?.key === key ? { held: state.held, ready: true } : { held: NONE, ready: false };
}
