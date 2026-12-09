/**
 * P1-2 « Depuis une autre démo » (spec editeur-densite-p1.md §2.4) : liens de la suite du parcours des étapes copiées.
 * Un lien vers une étape aussi copiée suit sa copie ; un lien vers une étape non copiée, ou vers un chapitre (les
 * chapitres ne sont pas copiés entre démos), repasse à « Étape suivante ». Liens visés : actions des choix, règles
 * et « Sinon » de l'étape, action des hotspots. Fonction pure, testée par relink.test.ts.
 */
type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const NEXT = { type: 'next' } as const;

/** Action réécrite et nombre de liens repassés à « Étape suivante » (0 ou 1). */
function action(a: unknown, ids: ReadonlyMap<string, string>): [unknown, number] {
  if (!isObj(a)) return [a, 0];
  if (a.type === 'goto') {
    const to = typeof a.stepId === 'string' ? ids.get(a.stepId) : undefined;
    return to ? [{ ...a, stepId: to }, 0] : [NEXT, 1];
  }
  if (a.type === 'chapter') return [NEXT, 1];
  return [a, 0];
}

/** Options d'une étape (choix, règles, « Sinon ») avec leurs liens réécrits. */
export function relinkOptions(options: unknown, ids: ReadonlyMap<string, string>): [unknown, number] {
  if (!isObj(options)) return [options, 0];
  let n = 0;
  const out: Json = { ...options };
  if (Array.isArray(options.choices))
    out.choices = options.choices.map((c) => {
      if (!isObj(c)) return c;
      const [a, k] = action(c.action, ids);
      n += k;
      return { ...c, action: a };
    });
  if (Array.isArray(options.rules))
    out.rules = options.rules.map((r) => {
      if (!isObj(r)) return r;
      const [a, k] = action(r.goto, ids);
      n += k;
      return { ...r, goto: a };
    });
  if ('rulesElse' in options && options.rulesElse !== undefined) {
    const [a, k] = action(options.rulesElse, ids);
    n += k;
    out.rulesElse = a;
  }
  return [out, n];
}

/** Action d'un hotspot avec son lien réécrit. */
export const relinkHotspot = (a: unknown, ids: ReadonlyMap<string, string>) => action(a, ids);
