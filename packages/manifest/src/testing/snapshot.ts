/**
 * Instantané des sorties du corpus (non-régression du manifeste). Pour chaque schéma et chaque entrée de
 * base : la sortie de la base en entier, puis, pour chaque mutation, seulement ce qui change par rapport à
 * cette sortie (ou l'échec). Le fichier reste ainsi lisible : une ligne dit ce que devient un champ abîmé.
 */
import { casesFor, MUTATIONS, MUTATIONS_LIGHT } from './corpus';

/**
 * Profondeur des chemins mutés pour les schémas qui en contiennent d'autres : plus bas, chaque sous-schéma
 * (bulle, masque, options, page HTML, vidéo…) a ses propres cas. Les autres schémas sont mutés en entier.
 */
const DEPTH: Record<string, number> = {
  manifestSchema: 3,
  stepSchema: 2,
  stepOptionsSchema: 3,
  htmlStepSchema: 2,
};

type Parser = { safeParse: (v: unknown) => { success: boolean; data?: unknown } };

/** Valeurs que JSON ne garde pas, rendues visibles. */
function encode(v: unknown): unknown {
  if (v === undefined) return '$undefined';
  if (typeof v === 'string' && v.length > 200) return `$chaîne de ${v.length} caractères`;
  if (typeof v === 'number' && !Number.isFinite(v)) return `$${String(v)}`;
  if (Array.isArray(v)) return v.map(encode);
  if (typeof v === 'object' && v !== null)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
  return v;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Écarts entre deux sorties : chemin → nouvelle valeur (`$absent` : clé retirée). */
function diff(a: unknown, b: unknown, path: string, out: Record<string, unknown>) {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out[`${path}.length`] = b.length;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) diff(a[i], b[i], `${path}.${i}`, out);
    for (let i = a.length; i < b.length; i += 1) out[`${path}.${i}`] = encode(b[i]);
    return;
  }
  if (isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b)) out[`${path}.${k}`] = '$absent';
      else if (!(k in a)) out[`${path}.${k}`] = encode(b[k]);
      else diff(a[k], b[k], `${path}.${k}`, out);
    }
    return;
  }
  if (!Object.is(a, b)) out[path] = encode(b);
}

/** Texte de l'instantané : une ligne par cas, pour un diff lisible. */
export function formatResults(results: CorpusResults): string {
  const lines: string[] = ['{'];
  const names = Object.keys(results);
  names.forEach((name, i) => {
    lines.push(` ${JSON.stringify(name)}: [`);
    const list = results[name] ?? [];
    list.forEach((entry, j) => {
      lines.push('  {', `   "base": ${JSON.stringify(entry.base)},`, '   "cases": {');
      const ids = Object.keys(entry.cases);
      ids.forEach((id, k) =>
        lines.push(
          `    ${JSON.stringify(id)}: ${JSON.stringify(entry.cases[id])}${k < ids.length - 1 ? ',' : ''}`,
        ),
      );
      lines.push('   }', `  }${j < list.length - 1 ? ',' : ''}`);
    });
    lines.push(` ]${i < names.length - 1 ? ',' : ''}`);
  });
  lines.push('}', '');
  return lines.join('\n');
}

export type CorpusResults = Record<string, { base: unknown; cases: Record<string, unknown> }[]>;

/** Résultats du corpus pour chaque schéma nommé. */
export function corpusResults(
  schemas: Record<string, Parser>,
  bases: Record<string, unknown[]>,
): CorpusResults {
  const out: CorpusResults = {};
  for (const [name, list] of Object.entries(bases)) {
    const schema = schemas[name];
    if (!schema) throw new Error(`${name} : schéma absent`);
    out[name] = list.map((base) => {
      const ref = schema.safeParse(structuredClone(base));
      const cases: Record<string, unknown> = {};
      for (const c of casesFor(base, name === 'manifestSchema' ? MUTATIONS_LIGHT : MUTATIONS, DEPTH[name])) {
        if (c.id === 'base') continue;
        const r = schema.safeParse(c.input);
        if (!r.success) cases[c.id] = 'échec';
        else if (!ref.success) cases[c.id] = encode(r.data);
        else {
          const d: Record<string, unknown> = {};
          diff(ref.data, r.data, '', d);
          cases[c.id] = Object.keys(d).length === 0 ? 'identique' : d;
        }
      }
      return { base: ref.success ? encode(ref.data) : 'échec', cases };
    });
  }
  return out;
}
