import { describe, expect, it } from 'vitest';
import fr from './fr.json';

/**
 * Espaces de la typographie française (règle du chef du 02/12, `docs/ux/microcopy.md`) :
 * - guillemets « … » et avant ; ! ? : espace fine insécable U+202F ;
 * - avant « : » et entre un nombre et son unité : espace insécable U+00A0 ;
 * - séparateur de milliers : U+00A0, comme `formatNumber` (U+202F s'affiche mal dans la police de l'app, L26-06) ;
 * - exception : U+00A0 partout dans les e-mails (`email.*`, `distribute.mail.*`).
 * - apostrophe : ’, jamais la droite du clavier ;
 * - « e‑mail » : trait d'union insécable U+2011 (arbitrage UX du 25/12) ; exceptions : textes qui partent hors de l'app
 *   (e-mails envoyés, en-têtes de fichiers CSV, fichier « lisez-moi », texte repris dans la démo publiée), en trait d'union ordinaire.
 * Sans ces espaces, un texte étroit (toast, carte, 390 px) coupe la ligne au mauvais endroit.
 */
const NB = ' ';
const NN = ' ';
const MAIL = ['email.', 'distribute.mail.'];
/** Caractère qui termine un mot ou une citation, avant la ponctuation haute. */
const END = String.raw`[\p{L}\p{N}}»)\]…’'"*]`;
const UNITS = String.raw`(?:ms|s|min|h|Mo|Ko|Go|o|MB|KB|GB|%|px|pt|€)(?![\p{L}\p{N}])`;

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

  it('« pt » : jamais de pluriel (revue L4-03)', () => {
    expect(bad(/(?<!\p{L})pts(?!\p{L})/u)).toEqual([]);
  });

  it('apostrophe typographique (’), jamais droite', () => {
    expect(bad(/'/u)).toEqual([]);
  });

  it('milliers : U+00A0', () => {
    expect(bad(new RegExp(`\\d[ ${NN}]\\d{3}(?!\\d)`, 'u'))).toEqual([]);
  });

  it('« e‑mail » : U+2011 à l’écran, trait d’union ordinaire dans les fichiers et les e-mails', () => {
    const dehors = [
      'email.',
      'myData.readme',
      'learners.csv.',
      'share.import.col.',
      'editor.form.defaultDescription',
      'editor.form.emailPro',
    ];
    const sort = (path: string) => dehors.some((x) => path.startsWith(x));
    expect(bad(/e-mail/i, (p) => !sort(p))).toEqual([]);
    expect(bad(/e\u2011mail/i, sort)).toEqual([]);
  });
});
