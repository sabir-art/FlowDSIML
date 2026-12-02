import { describe, expect, it } from 'vitest';
import fr from './fr.json';

/**
 * Espaces de la typographie française (règle du chef du 02/12, `docs/ux/microcopy.md`) :
 * - guillemets « … » et avant ; ! ? : espace fine insécable U+202F ;
 * - avant « : » et entre un nombre et son unité : espace insécable U+00A0 ;
 * - séparateur de milliers : U+202F (comme `Intl.NumberFormat('fr-FR')`) ;
 * - exception : U+00A0 partout dans les e-mails (`email.*`, `distribute.mail.*`).
 * Sans ces espaces, un texte étroit (toast, carte, 390 px) coupe la ligne au mauvais endroit.
 */
const NB = ' ';
const NN = ' ';
const MAIL = ['email.', 'distribute.mail.'];
/** Caractère qui termine un mot ou une citation, avant la ponctuation haute. */
const END = String.raw`[\p{L}\p{N}}»)\]…’'"*]`;
const UNITS = String.raw`(?:ms|s|min|h|Mo|Ko|Go|o|MB|KB|GB|%|px|€)(?![\p{L}\p{N}])`;

const strings = (node: unknown, path = ''): Array<[string, string]> =>
  typeof node === 'string'
    ? [[path, node]]
    : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k))
      : [];

const all = strings(fr);
const isMail = (path: string) => MAIL.some((m) => path.startsWith(m));
/** Chemins des textes où le motif apparaît, avec l'extrait fautif. */
const bad = (re: RegExp, keep: (path: string) => boolean = () => true) =>
  all.filter(([p, v]) => keep(p) && re.test(v)).map(([p, v]) => `${p} : ${JSON.stringify(v.match(re)?.[0])}`);

describe('typographie des textes français (fr.json)', () => {
  it('guillemets « » : U+202F (U+00A0 dans les e-mails), jamais une espace ordinaire', () => {
    expect(bad(/« | »/u)).toEqual([]);
    expect(bad(new RegExp(`«${NB}|${NB}»`, 'u'), (p) => !isMail(p))).toEqual([]);
    expect(bad(new RegExp(`«${NN}|${NN}»`, 'u'), isMail)).toEqual([]);
  });

  it('avant ; ! ? : U+202F (U+00A0 dans les e-mails)', () => {
    expect(bad(new RegExp(`(?<=${END})[ ${NB}][;!?]`, 'u'), (p) => !isMail(p))).toEqual([]);
    expect(bad(new RegExp(`(?<=${END})[ ${NN}][;!?]`, 'u'), isMail)).toEqual([]);
  });

  it('avant « : » : U+00A0', () => {
    expect(bad(new RegExp(`(?:(?<=${END.slice(0, -1)}.])|^)[ ${NN}]:`, 'u'))).toEqual([]);
  });

  it('entre un nombre (ou {{x}}) et son unité : U+00A0', () => {
    expect(bad(new RegExp(`(?:\\d|\\}\\})[ ${NN}]${UNITS}`, 'u'))).toEqual([]);
  });

  it('milliers : U+202F (U+00A0 dans les e-mails)', () => {
    expect(bad(new RegExp(`\\d[ ${NB}]\\d{3}(?!\\d)`, 'u'), (p) => !isMail(p))).toEqual([]);
  });
});
