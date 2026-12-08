#!/usr/bin/env node
/**
 * Garde des feuilles de style (docs/tech/plan-css.md, §4.1). Les feuilles sont globales : ce script
 * empêche que le chevauchement entre fichiers augmente. Il refuse, par rapport à la liste des écarts
 * connus (scripts/css-ecarts.json) :
 *   - propriété : une classe définie dans plus de fichiers qu'avant. Un fichier « définit » une classe
 *     quand elle est la cible finale d'un de ses sélecteurs (« .a .b » définit b ; « .b.is-on » définit b,
 *     la première classe de la cible). Exception décidée par le propriétaire (2 décembre 2026) : adapter une
 *     classe commune des maquettes dans la feuille d'une zone est permis quand le sélecteur commence par une
 *     classe de cette zone (« .cap-anim .help » dans la feuille qui définit cap-anim). Les classes communes sont
 *     celles de packages/ui et des feuilles générées depuis les maquettes (COMMON) ;
 *   - socle : une classe fd-* stylée seule hors de packages/ui (« .fd-btn » ; « .cm-bar .fd-btn » est permis) ;
 *   - éléments nus : un sélecteur sans classe, identifiant ni attribut (« button », « h2 ») hors de packages/ui ;
 *   - mortes : une classe stylée qu'aucun code ne pose (ni en toutes lettres, ni par un début « tg-${…} »).
 * La liste ne peut que diminuer : un écart résolu doit en sortir (--update), un écart nouveau est refusé.
 * Il AVERTIT sans refuser (règle D18 : un fichier = un sujet ; 600 lignes n'est qu'un signal) :
 *   - taille : un fichier de plus de 600 lignes (les feuilles générées mises à part), ou un fichier gelé
 *     (déjà trop long, ou en cours de découpage) qui grossit.
 * Il refuse aussi, sans liste d'exceptions :
 *   - famille : une règle écrite hors de la feuille de sa famille. La carte des familles
 *     (scripts/css-familles.json) dit, pour chaque feuille découpée, quel préfixe de classe va dans quelle
 *     feuille. Mode d'emploi : docs/tech/css-ou-ranger.md.
 * Usage : node scripts/check-css-scope.mjs            contrôle
 *         node scripts/check-css-scope.mjs --update   retire de la liste les écarts résolus (n'ajoute rien)
 *         node scripts/check-css-scope.mjs --init     réécrit toute la liste (retour arrière seulement : à relire)
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LIST = join(ROOT, 'scripts/css-ecarts.json');
const CARTES = join(ROOT, 'scripts/css-familles.json');
export const MAX_LINES = 600;
/** Feuilles générées : jamais éditées à la main, donc hors du contrôle de taille et des règles mortes. */
export const GENERATED = [
  'packages/ui/src/tokens.css',
  'apps/web/src/styles/maquette.css',
  'apps/web/src/styles/maquette-peau.css',
];
const SOCLE = 'packages/ui/src/';
/** Feuilles des classes communes : le socle et les feuilles générées depuis les maquettes de l'UX. */
export const COMMON = [SOCLE, 'apps/web/src/styles/maquette.css', 'apps/web/src/styles/maquette-peau.css'];
const isCommon = (file) => COMMON.some((c) => file.startsWith(c));
/** Feuilles chargées ensemble : une classe n'entre en conflit qu'à l'intérieur d'une même application. */
export const BUNDLES = {
  web: ['apps/web/src', 'packages/ui/src', 'packages/orb/src', 'packages/player-core/src'],
  player: ['apps/player/src', 'packages/ui/src', 'packages/orb/src', 'packages/player-core/src'],
  extension: ['apps/extension/entrypoints', 'apps/extension/lib', 'packages/ui/src'],
};
const SKIP = new Set(['node_modules', 'dist', '.output', '.wxt', '.turbo', 'coverage']);
/** Blocs dont le contenu est une liste de règles. Les autres (@keyframes, @font-face…) ne sont pas lus. */
const GROUPING = /^@(media|supports|container|layer|scope|document)\b/;

/** Remplace commentaires et chaînes par des espaces, sans changer les positions ni les lignes. */
function blank(css) {
  return css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) =>
    m.replace(/[^\n]/g, ' '),
  );
}

/** Découpe une liste de sélecteurs sur les virgules hors parenthèses et crochets. */
export function splitSelectors(prelude) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of prelude) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Sélecteurs d'une feuille, avec leur ligne. Les règles des blocs @media, @supports… sont incluses. */
export function parseSelectors(css) {
  const text = blank(css);
  const out = [];
  const walk = (start, end) => {
    let i = start;
    while (i < end) {
      let j = i;
      while (j < end && text[j] !== '{' && text[j] !== ';' && text[j] !== '}') j++;
      if (j >= end || text[j] !== '{') {
        i = j + 1;
        continue;
      }
      let depth = 1;
      let k = j + 1;
      while (k < end && depth > 0) {
        if (text[k] === '{') depth++;
        else if (text[k] === '}') depth--;
        k++;
      }
      const prelude = text.slice(i, j).trim();
      if (GROUPING.test(prelude)) walk(j + 1, k - 1);
      else if (!prelude.startsWith('@')) {
        if (text.slice(j + 1, k - 1).includes('{'))
          throw new Error(`règles imbriquées non prises en charge par le garde : « ${prelude} »`);
        const line = text.slice(0, i + text.slice(i, j).search(/\S/)).split('\n').length;
        for (const selector of splitSelectors(prelude)) out.push({ selector, line });
      }
      i = k;
    }
  };
  walk(0, text.length);
  return out;
}

const CLASS = /\.(-?[_a-zA-Z][\w-]*)/g;
const classes = (s) => [...s.matchAll(CLASS)].map((m) => m[1]);

/** Retire le contenu des parenthèses et des crochets (« :not(.x) », « [data-a="b"] »). */
function flat(selector) {
  let out = '';
  let depth = 0;
  for (const ch of selector) {
    if (ch === '(' || ch === '[') depth++;
    if (depth === 0) out += ch;
    if (ch === ')' || ch === ']') depth--;
  }
  return out;
}

/**
 * Lecture d'un sélecteur : sa cible (première classe du dernier maillon), s'il style une classe fd-*
 * seule, s'il ne vise que des éléments nus.
 */
export function analyse(selector) {
  const all = classes(selector);
  const last = flat(selector)
    .trim()
    .split(/\s*[>+~]\s*|\s+/)
    .pop();
  const target = classes(last);
  return {
    defines: target[0] ?? null,
    // première classe du sélecteur, « .mk » (racine des écrans des maquettes) mise à part
    first: classes(flat(selector)).find((c) => c !== 'mk') ?? null,
    fdAlone: target.some((c) => c.startsWith('fd-')) && all.every((c) => c.startsWith('fd-')),
    bare: all.length === 0 && !/[#[]/.test(selector),
  };
}

function* cssFiles(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names.sort()) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* cssFiles(p);
    else if (name.endsWith('.css')) yield p;
  }
}

/** Fichiers CSS du dépôt, regroupés par application : { chemin: { css, bundles } }. */
function readRepo() {
  const files = {};
  for (const [bundle, roots] of Object.entries(BUNDLES))
    for (const r of roots)
      for (const f of cssFiles(join(ROOT, r))) {
        const rel = relative(ROOT, f).replaceAll('\\', '/');
        files[rel] ??= { css: readFileSync(f, 'utf8'), bundles: [] };
        files[rel].bundles.push(bundle);
      }
  return files;
}

/**
 * État mesuré d'un ensemble de fichiers ({ chemin: { css, bundles } }) :
 *   propriete { classe: nombre de fichiers qui la définissent } (seulement si > 1, au pire d'une application)
 *   socle     [ « fichier | sélecteur » ]      nus [ « fichier | sélecteur » ]
 *   taille    { fichier: lignes } (seulement au-dessus de MAX_LINES)
 */
export function measure(files) {
  const owners = {};
  const socle = new Set();
  const nus = new Set();
  const taille = {};
  const lignes = {};
  // Première lecture : sélecteurs de chaque fichier, classes définies par fichier, classes communes
  const read = {};
  const defs = {};
  const common = new Set();
  for (const [file, { css }] of Object.entries(files)) {
    read[file] = parseSelectors(css).map(({ selector }) => ({ selector, ...analyse(selector) }));
    defs[file] = new Set(read[file].map((a) => a.defines).filter(Boolean));
    if (isCommon(file)) for (const c of defs[file]) common.add(c);
  }
  /** Adaptation locale permise : classe commune en cible, sélecteur ouvert par une classe propre à ce fichier. */
  const adapts = (file, a) =>
    !isCommon(file) &&
    common.has(a.defines) &&
    a.first !== null &&
    a.first !== a.defines &&
    !a.first.startsWith('fd-') &&
    !common.has(a.first) &&
    defs[file].has(a.first);
  for (const [file, { css, bundles }] of Object.entries(files)) {
    const n = css.split('\n').length - (css.endsWith('\n') ? 1 : 0);
    lignes[file] = n;
    if (n > MAX_LINES && !GENERATED.includes(file)) taille[file] = n;
    const inSocle = file.startsWith(SOCLE);
    for (const a of read[file]) {
      const { selector } = a;
      if (!inSocle && a.fdAlone) socle.add(`${file} | ${selector}`);
      if (!inSocle && a.bare) nus.add(`${file} | ${selector}`);
      // Une classe fd-* n'a de propriétaire que dans le socle ; ailleurs c'est une adaptation (contrôle « socle »)
      if (!a.defines || (a.defines.startsWith('fd-') && !inSocle)) continue;
      if (adapts(file, a)) continue;
      for (const b of bundles) ((owners[a.defines] ??= {})[b] ??= new Set()).add(file);
    }
  }
  const propriete = {};
  const fichiers = {};
  for (const [cls, per] of Object.entries(owners)) {
    const worst = Math.max(...Object.values(per).map((s) => s.size));
    if (worst > 1) {
      propriete[cls] = worst;
      fichiers[cls] = [...new Set(Object.values(per).flatMap((s) => [...s]))].sort();
    }
  }
  return { propriete, socle: [...socle].sort(), nus: [...nus].sort(), taille, lignes, fichiers };
}

/**
 * Familles : chaque règle d'une feuille découpée est dans la feuille de sa famille.
 * cartes = { "chemin/du/sommaire.css": { "feuille.css": ["préfixe", …, "*"] } } ; les feuilles sont données
 * par rapport au dossier du sommaire, « * » désigne la feuille du reste (plusieurs feuilles peuvent l'être). Le plus long préfixe l'emporte
 * (« insp-fold » avant « insp »). Une règle est à sa place si :
 *   - sa cible (première classe du dernier maillon, fd-* mises à part) appartient à un préfixe de cette feuille ;
 *   - ou elle adapte une classe commune (maquettes, socle, fd-*) et commence par une classe définie dans
 *     cette feuille (« .wh-table .badge » dans la feuille de wh-table) : l'adaptation suit sa zone ;
 *   - ou sa cible n'appartient à aucun préfixe de la carte, et la règle est dans la feuille d'une des
 *     classes de son sélecteur, ou dans la feuille du reste si sa première classe n'a pas de famille.
 * Le sommaire ne contient que des @import, et importe chaque feuille de sa carte.
 */
export function familyErrors(files, cartes) {
  const out = [];
  // classes communes (socle et maquettes) et classes définies par chaque feuille, comme dans measure()
  const common = new Set();
  const defs = {};
  for (const [file, { css }] of Object.entries(files)) {
    defs[file] = new Set(
      parseSelectors(css)
        .map(({ selector }) => analyse(selector).defines)
        .filter(Boolean),
    );
    if (isCommon(file)) for (const c of defs[file]) common.add(c);
  }
  const adapts = (file, a) =>
    a.defines !== null &&
    (common.has(a.defines) || a.defines.startsWith('fd-')) &&
    a.first !== null &&
    a.first !== a.defines &&
    !a.first.startsWith('fd-') &&
    !common.has(a.first) &&
    defs[file].has(a.first);
  for (const [summary, carte] of Object.entries(cartes)) {
    const dir = summary.slice(0, summary.lastIndexOf('/') + 1);
    const keys = [];
    const rests = [];
    for (const [f, prefixes] of Object.entries(carte))
      for (const p of prefixes) {
        if (p === '*') rests.push(dir + f);
        else keys.push([p, dir + f]);
      }
    keys.sort((a, b) => b[0].length - a[0].length);
    const owner = (c) =>
      keys.find(([k]) => c === k || c.startsWith(`${k}-`) || c.startsWith(`${k}_`))?.[1] ?? null;
    const sum = files[summary];
    if (!sum) {
      out.push(`famille : le sommaire ${summary} de la carte n'existe pas`);
      continue;
    }
    if (parseSelectors(sum.css).length)
      out.push(
        `famille : ${summary} est un sommaire, il ne contient que des @import. Écrivez la règle dans la feuille de sa famille.`,
      );
    for (const f of Object.keys(carte)) {
      const file = dir + f;
      if (!files[file]) {
        out.push(`famille : ${file} est dans la carte de ${summary} mais n'existe pas`);
        continue;
      }
      if (!sum.css.includes(`@import './${f}';`)) out.push(`famille : ${summary} n'importe pas ${f}`);
      for (const { selector, line } of parseSelectors(files[file].css)) {
        const a = analyse(selector);
        const target = a.defines;
        // une classe fd-* n'a de propriétaire que dans le socle : ailleurs, la règle suit les autres classes
        const home = target && (!target.startsWith('fd-') || file.startsWith(SOCLE)) ? owner(target) : null;
        if (home === file || adapts(file, a)) continue;
        if (home) {
          out.push(`famille : ${file}:${line} « ${selector} » : la classe .${target} va dans ${home}`);
          continue;
        }
        const cs = classes(selector).filter((c) => c !== 'mk');
        const owners = new Set(cs.map(owner).filter(Boolean));
        // la feuille du reste reçoit les règles dont la première classe n'a pas de famille
        const restOk = rests.includes(file) && (cs.length === 0 || !owner(cs[0]));
        if (owners.has(file) || restOk || (!rests.length && owners.size === 0)) continue;
        out.push(
          `famille : ${file}:${line} « ${selector} » va dans ${[...owners].join(' ou ') || rests.join(' ou ')} (carte de ${summary})`,
        );
      }
    }
  }
  return out;
}

/**
 * Classes mortes : stylées (cible d'un sélecteur) dans une feuille écrite à la main, mais posées par aucun
 * code. « Posée » : le mot figure dans une source, ou une source écrit un début suivi d'une partie
 * calculée (« tg--${couleur} », « 'sw--' + nom ») dont la classe est une suite.
 * sources : texte de tous les fichiers de code (ts, tsx, html) des applications.
 */
export function deadClasses(files, sources) {
  const words = new Set(sources.match(/[A-Za-z_][\w-]*/g) ?? []);
  const starts = new Set();
  for (const m of sources.matchAll(/([A-Za-z_][\w-]*)(?:\$\{|['"`]\s*\+)/g))
    if (m[1].length >= 2) starts.add(m[1]);
  const alive = (c) => {
    if (words.has(c)) return true;
    for (let i = c.length - 1; i >= 2; i--) if (starts.has(c.slice(0, i))) return true;
    return false;
  };
  const dead = new Set();
  for (const [file, { css }] of Object.entries(files)) {
    if (isCommon(file) || GENERATED.includes(file)) continue;
    for (const { selector } of parseSelectors(css)) {
      const c = analyse(selector).defines;
      if (c && !alive(c)) dead.add(c);
    }
  }
  return [...dead].sort();
}

/** Texte de toutes les sources de code des applications (pour les classes mortes). */
function readSources() {
  const seen = new Set();
  let text = '';
  const walk = (dir) => {
    let names;
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (SKIP.has(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx?|html)$/.test(name) && !/\.test\.tsx?$/.test(name) && !seen.has(p)) {
        seen.add(p);
        text += `${readFileSync(p, 'utf8')}\n`;
      }
    }
  };
  for (const roots of Object.values(BUNDLES)) for (const r of roots) walk(join(ROOT, r));
  for (const app of ['web', 'player'])
    try {
      text += readFileSync(join(ROOT, 'apps', app, 'index.html'), 'utf8');
    } catch {
      // pas de page d'entrée : rien à lire
    }
  return text;
}

/** Compare l'état mesuré à la liste connue : écarts nouveaux (refusés) et écarts résolus (à retirer). */
export function compare(now, known) {
  const nouveaux = [];
  const resolus = [];
  for (const [cls, n] of Object.entries(now.propriete)) {
    const before = known.propriete?.[cls] ?? 1;
    if (n > before)
      nouveaux.push(
        `propriété : .${cls} est définie dans ${n} fichiers (${before} admis) : ${(now.fichiers?.[cls] ?? []).join(', ')}`,
      );
    else if (n < before) resolus.push(`propriété : .${cls} (${before} → ${n} fichiers)`);
  }
  for (const cls of Object.keys(known.propriete ?? {}))
    if (!(cls in now.propriete)) resolus.push(`propriété : .${cls} n'a plus qu'un fichier`);
  for (const [key, label] of [
    ['socle', 'socle : classe fd-* stylée seule hors de packages/ui'],
    ['nus', 'élément nu stylé hors de packages/ui'],
  ]) {
    const before = new Set(known[key] ?? []);
    const after = new Set(now[key]);
    for (const x of after) if (!before.has(x)) nouveaux.push(`${label} : ${x}`);
    for (const x of before) if (!after.has(x)) resolus.push(`${key} : ${x}`);
  }
  if (now.mortes) {
    const before = new Set(known.mortes ?? []);
    const after = new Set(now.mortes);
    for (const c of after)
      if (!before.has(c))
        nouveaux.push(
          `morte : .${c} est stylée mais aucun code ne la pose. Retirez la règle, ou posez la classe.`,
        );
    for (const c of before) if (!after.has(c)) resolus.push(`morte : .${c}`);
  }
  // D18 : la taille est un signal, pas un refus
  const avertissements = [];
  for (const [file, n] of Object.entries(now.taille))
    if (!(file in (known.taille ?? {})) && !(file in (known.gel ?? {})))
      avertissements.push(`taille : ${file} fait ${n} lignes (${MAX_LINES} au plus) : découpez-le`);
  for (const file of Object.keys(known.taille ?? {}))
    if (!(file in now.taille)) resolus.push(`taille : ${file} est repassé sous ${MAX_LINES} lignes`);
  for (const [file, max] of Object.entries(known.gel ?? {})) {
    const n = now.lignes[file] ?? 0;
    if (n > max)
      avertissements.push(
        `gel : ${file} est en cours de découpage et ne doit plus grossir (${n} lignes, ${max} au plus). ` +
          'Écrivez la règle dans la feuille de la sous-fonction.',
      );
    else if (n < max) resolus.push(`gel : ${file} (${max} → ${n} lignes)`);
  }
  return { nouveaux, resolus, avertissements };
}

/** Liste à écrire. « shrink » : ne garde que ce qui était déjà connu, abaissé à l'état mesuré. */
export function nextList(now, known, shrink) {
  const keep = (key) => (shrink ? now[key].filter((x) => (known[key] ?? []).includes(x)) : now[key]);
  const propriete = {};
  for (const cls of Object.keys(now.propriete).sort()) {
    const n = shrink ? Math.min(now.propriete[cls], known.propriete?.[cls] ?? 1) : now.propriete[cls];
    if (n > 1) propriete[cls] = n;
  }
  const taille = {};
  for (const f of Object.keys(now.taille).sort())
    if (!shrink || f in (known.taille ?? {})) taille[f] = now.taille[f];
  const gel = {};
  for (const [f, max] of Object.entries(known.gel ?? {})) {
    const n = now.lignes[f] ?? 0;
    // Un fichier gelé sort de la liste quand il est repassé sous la limite (découpage terminé)
    if (n > MAX_LINES || (!shrink && n > 0)) gel[f] = shrink ? Math.min(max, n) : n;
    if (gel[f] !== undefined) delete taille[f];
  }
  const list = { gel, taille, propriete, socle: keep('socle'), nus: keep('nus') };
  if (now.mortes) list.mortes = keep('mortes');
  return list;
}

function stringify(list) {
  const obj = (o) =>
    Object.keys(o).length
      ? `{\n${Object.entries(o)
          .map(([k, v]) => `    ${JSON.stringify(k)}: ${v}`)
          .join(',\n')}\n  }`
      : '{}';
  const arr = (a) => (a.length ? `[\n${a.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]` : '[]');
  return `{\n  "gel": ${obj(list.gel)},\n  "taille": ${obj(list.taille)},\n  "propriete": ${obj(list.propriete)},\n  "socle": ${arr(list.socle)},\n  "nus": ${arr(list.nus)}${list.mortes ? `,\n  "mortes": ${arr(list.mortes)}` : ''}\n}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const mode = process.argv[2];
  let known = {};
  try {
    known = JSON.parse(readFileSync(LIST, 'utf8'));
  } catch {
    if (mode !== '--init') {
      console.error('scripts/css-ecarts.json illisible ou absent.');
      process.exit(1);
    }
  }
  const repo = readRepo();
  const now = { ...measure(repo), mortes: deadClasses(repo, readSources()) };
  let cartes = {};
  try {
    cartes = JSON.parse(readFileSync(CARTES, 'utf8'));
  } catch {
    console.error('scripts/css-familles.json illisible ou absent.');
    process.exit(1);
  }
  const hors = familyErrors(repo, cartes);
  const total = (l) =>
    `${Object.keys(l.propriete).length} classes définies dans plusieurs fichiers, ${l.socle.length} classes fd-* stylées seules, ` +
    `${l.nus.length} éléments nus, ${(l.mortes ?? []).length} classes mortes, ${new Set([...Object.keys(l.taille), ...Object.keys(l.gel ?? {}).filter((f) => l.gel[f] > MAX_LINES)]).size} fichiers de plus de ${MAX_LINES} lignes`;
  if (mode === '--init' || mode === '--update') {
    const list = nextList(now, known, mode === '--update');
    writeFileSync(LIST, stringify(list));
    console.log(`scripts/css-ecarts.json écrit : ${total(list)}.`);
    if (mode === '--init')
      console.log('--init réécrit toute la liste : relisez le diff, elle ne doit pas grandir.');
  }
  const { nouveaux, resolus, avertissements } = compare(
    now,
    mode ? JSON.parse(readFileSync(LIST, 'utf8')) : known,
  );
  for (const x of hors) console.error(`HORS FAMILLE  ${x}`);
  if (hors.length) {
    console.error(
      `\n${hors.length} règle(s) hors de la feuille de leur famille. Voir docs/tech/css-ou-ranger.md et scripts/css-familles.json.`,
    );
    process.exit(1);
  }
  for (const x of avertissements) console.warn(`AVERTISSEMENT ${x}`);
  if (avertissements.length)
    console.warn(
      `\n${avertissements.length} avertissement(s) de taille, sans refus (D18 : un fichier = un sujet ; découpez par sujet, pas par nombre de lignes).`,
    );
  for (const x of nouveaux) console.error(`NOUVEL ÉCART  ${x}`);
  for (const x of resolus) console.error(`RÉSOLU        ${x}`);
  if (nouveaux.length) {
    console.error(
      `\n${nouveaux.length} nouvel(s) écart(s). Une classe appartient à un seul fichier ; pour adapter une classe ` +
        'commune, combinez-la avec une classe de la zone (« :where(.ma-zone) .fd-btn »). Voir docs/tech/plan-css.md.',
    );
    process.exit(1);
  }
  if (resolus.length) {
    console.error(
      `\n${resolus.length} écart(s) résolu(s) encore dans la liste : lancez « node scripts/check-css-scope.mjs --update » et joignez scripts/css-ecarts.json au commit.`,
    );
    process.exit(1);
  }
  console.log(`Feuilles de style : aucun nouvel écart (${total({ ...now, gel: known.gel })}).`);
}
