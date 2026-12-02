import { Braces } from 'lucide-react';
import { Fragment } from 'react';

/** L46 (recette du 02/12) : tracé de l'icône « { } » des pastilles (Lucide Braces), pour le champ riche. */
const BRACES = [
  'M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1',
  'M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1',
];

/** Icône « { } » d'une pastille, en DOM (vue de nœud du champ riche). */
export function chipIconElement(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    class: 'var-chip__ic',
  }))
    svg.setAttribute(k, v);
  for (const d of BRACES) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/**
 * L46 : une variable affichée hors d'un champ (réglages, Suite du parcours, Assistant, recherche) : la pastille
 * du catalogue, l'icône « { } » puis le nom seul, jamais la clé.
 */
export function VarChip({
  label,
  gone = false,
  hit,
}: {
  label: string;
  gone?: boolean;
  /** Résultat de Rechercher et remplacer : la pastille entière est surlignée (`cur` : résultat courant). */
  hit?: 'hit' | 'cur';
}) {
  const mod = `${gone ? ' var-chip--gone' : ''}${hit ? ` var-chip--hit${hit === 'cur' ? ' is-cur' : ''}` : ''}`;
  return (
    <span className={`var-chip var-chip--static${mod}`}>
      <Braces className="var-chip__ic" aria-hidden="true" />
      {label}
    </span>
  );
}

const VAR = /\{\{\s*([a-z][a-z0-9_]{0,39})\s*(?:\|[^}]*)?\}\}/g;

/**
 * L46 : un texte stocké (`{{clé}}`, `{{clé|repli}}`) affiché avec ses variables en pastilles, par leur nom
 * (`labelOf`). Une clé inconnue garde son nom déduit, jamais les accolades.
 */
export function VarText({ text, labelOf }: { text: string; labelOf: (key: string) => string | undefined }) {
  const out: Array<string | { key: string }> = [];
  let last = 0;
  for (const m of text.matchAll(VAR)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push({ key: m[1]! });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return (
    <>
      {out.map((p, i) =>
        typeof p === 'string' ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <VarChip key={i} label={labelOf(p.key) ?? p.key.replace(/_/g, ' ')} gone={!labelOf(p.key)} />
        ),
      )}
    </>
  );
}
