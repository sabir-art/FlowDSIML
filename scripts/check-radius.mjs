#!/usr/bin/env node
/**
 * Contrôle CI RADIUS-01 §3 (docs/ux/specs/radius-01.md) : les rayons de l'application passent par les jetons
 * de famille (--fd-radius-control, -control-sm, -tag, -detail, -surface, -overlay, -round).
 * Échoue sur :
 *  1. un border-radius à valeur littérale (px, rem, %) dans apps/web/src et packages/ui/src (hors tokens.css),
 *     hors `0` et hors `50 %` (famille Rond : avatars, points, interrupteurs), sauf exception listée avec sa raison
 *     dans scripts/rayons-exceptions.json ;
 *  2. un sélecteur de contrôle (.fd-btn, .fd-input, .fd-sel, .btn, .input, .select, .textarea, .segmented, .fd-tabs,
 *     .stg-search, .stg-group, toute classe en « -btn ») dont le rayon n'est pas var(--fd-radius-control) ou
 *     var(--fd-radius-control-sm), sauf exception listée.
 * Les fichiers générés depuis les maquettes sont contrôlés aussi : on corrige alors la source (docs/ux/maquettes).
 * Usage : node scripts/check-radius.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const ROOTS = ['apps/web/src', 'packages/ui/src'];
// tokens.css définit les jetons : ses valeurs sont la source, pas un écart.
const SKIP = new Set(['node_modules', 'dist', 'tokens.css']);

// ---------- Analyse d'une feuille ----------

const RADIUS = /^border(-(top|bottom)-(left|right))?-radius$|^border-(start|end)-(start|end)-radius$/;
const LITERAL = /(^|[\s(,])(\d*\.?\d+)(px|rem|em|%)/;
const CONTROL_VALUE = /^var\(--fd-radius-control(-sm)?\)$/;
const CONTROL_CLASS =
  /\.(fd-btn|fd-input|fd-sel|btn|input|select|textarea|segmented|fd-tabs|stg-search|stg-group|[\w-]+-btn)(?![\w-])/;

/** Déclarations de rayon d'un texte CSS : sélecteur, valeur, ligne (base 1). */
export function radii(css) {
  const out = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const stack = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      stack.push(text.slice(start, i).trim());
      start = i + 1;
    } else if (ch === '}') {
      stack.pop();
      start = i + 1;
    } else if (ch === ';') {
      const decl = text.slice(start, i);
      const m = /^\s*([\w-]+)\s*:\s*([\s\S]+)$/.exec(decl);
      if (m && RADIUS.test(m[1])) {
        const line = text.slice(0, i).split('\n').length;
        const selector = [...stack].reverse().find((s) => !s.startsWith('@')) ?? '';
        out.push({ selector: selector.replace(/\s+/g, ' '), value: m[2].trim().replace(/\s+/g, ' '), line });
      }
      start = i + 1;
    }
  }
  return out;
}

/** Le sélecteur vise-t-il un contrôle (dernier composé de l'un des sélecteurs de la liste) ? */
export function isControl(selector) {
  return selector
    .split(/,(?![^(]*\))/)
    .map(
      (s) =>
        s
          .trim()
          .split(/\s*[\s>+~]\s*(?![^(]*\))/)
          .pop() ?? '',
    )
    .some((last) => CONTROL_CLASS.test(last.replace(/::?[\w-]+(\([^)]*\))?/g, '')));
}

/** Écarts d'une feuille : { line, selector, value, regle } ; regle 1 (littéral) ou 2 (contrôle). */
export function findRadiusIssues(css) {
  const out = [];
  for (const r of radii(css)) {
    // Un calc() dérivé d'un jeton (« calc(var(--fd-radius-surface) - 1px) », imbrication) compte comme un jeton.
    const value = r.value
      .replace(/\s*!important$/, '')
      .replace(/calc\([^()]*var\(--[\w-]+\)[^()]*\)/g, 'var(--calc)');
    const parts = value.split(/\s+/);
    const literal = parts.some((p) => LITERAL.test(p) && !/^var\(/.test(p) && p !== '50%');
    if (literal) out.push({ ...r, regle: 1 });
    else if (
      isControl(r.selector) &&
      !parts.every((p) => CONTROL_VALUE.test(p) || p === '0' || p === 'inherit')
    )
      out.push({ ...r, regle: 2 });
  }
  return out;
}

// ---------- Exceptions écrites ----------

// ---------- Parcours ----------

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (name.endsWith('.css')) yield p;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const exceptions = JSON.parse(
    readFileSync(join(ROOT, 'scripts/rayons-exceptions.json'), 'utf8'),
  ).exceptions;
  const sansRaison = exceptions.filter((e) => !e.raison?.trim());
  let bad = 0;
  const used = new Set();
  for (const r of ROOTS)
    for (const f of files(join(ROOT, r))) {
      const rel = relative(ROOT, f);
      for (const issue of findRadiusIssues(readFileSync(f, 'utf8'))) {
        // Une exception couvre un fichier, un sélecteur exact et une valeur exacte ; sa raison est obligatoire.
        const ex = exceptions.find(
          (e) => e.fichier === rel && e.selecteur === issue.selector && e.valeur === issue.value,
        );
        if (ex) {
          used.add(ex);
          continue;
        }
        const why = issue.regle === 1 ? 'valeur en dur' : 'contrôle hors rayon de contrôle';
        console.log(`${rel}:${issue.line}  ${issue.selector} { border-radius: ${issue.value} }  (${why})`);
        bad++;
      }
    }
  const stale = exceptions.filter((e) => !used.has(e));
  for (const e of stale) console.log(`exception sans objet : ${e.fichier}  ${e.selecteur}  ${e.valeur}`);
  for (const e of sansRaison) console.log(`exception sans raison : ${e.fichier}  ${e.selecteur}`);
  if (bad || stale.length || sansRaison.length) {
    console.error(
      `\n${bad} rayon(s) hors jetons de famille (RADIUS-01). Utilisez --fd-radius-control, -control-sm, -tag, -detail,` +
        ` -surface, -overlay ou -round ; sinon, une exception avec sa raison dans scripts/rayons-exceptions.json.`,
    );
    process.exit(1);
  }
  console.log(`Rayons : tous par les jetons de famille (${exceptions.length} exceptions écrites).`);
}
