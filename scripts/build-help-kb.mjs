// Assistant agent (docs/tech/assistant-agent.md §4.1, §4.2) : base de connaissance de l'aide, en FR et en EN.
// Sources : les articles d'aide PUBLIÉS dans l'app (apps/web/src/aide/*.md et aide/en/*.md). Jamais rien sous docs/ :
// specs et brouillons y décrivent des fonctions pas encore livrées, que l'agent présenterait comme existantes.
// Les visites guidées (apps/web/public/help) n'existent qu'en français : elles entreront dans la base quand leur
// version anglaise existera. D5 (12/12) : le français est la référence, l'anglais est facultatif.
// `node scripts/build-help-kb.mjs` régénère supabase/functions/_shared/ai/help-kb.{fr,en}.json ;
// `node scripts/build-help-kb.mjs --check` échoue si la base n'est plus à jour, si une fiche anglaise n'a pas de
// fiche française ou si une fiche est vide (CI).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SOURCES = { fr: 'apps/web/src/aide', en: 'apps/web/src/aide/en' };
export const OUT = (lang) => `supabase/functions/_shared/ai/help-kb.${lang}.json`;

/** Garde : aucune source sous docs/. */
export function assertSource(path) {
  if (/^docs\//.test(path.replace(/\\/g, '/'))) throw new Error(`Source interdite (docs/) : ${path}`);
  return path;
}

/** En-tête YAML simple (clé: valeur) et corps. */
export function parseArticle(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  if (m)
    for (const line of m[1].split('\n')) {
      const i = line.indexOf(':');
      if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  return { meta, body: (m ? m[2] : md).trim() };
}

/** Texte lisible : sans balises Markdown d'emphase ni liens, espaces réduits. */
export const plain = (s) =>
  s
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

/** Mots-clés d'une fiche : mots de 4 lettres ou plus, en minuscules, sans accents, uniques, triés. */
export const words = (s) =>
  [
    ...new Set(
      s
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .match(/[a-z0-9]{4,}/g) ?? [],
    ),
  ].sort();

/** Fiches d'un article : l'introduction, puis une par section « ## ». */
export function cards(slug, md) {
  const { meta, body } = parseArticle(md);
  const parts = body.split(/^## +/m);
  const out = [];
  parts.forEach((part, i) => {
    const [head, ...rest] =
      i === 0 ? ['', part] : [part.split('\n')[0], part.split('\n').slice(1).join('\n')];
    const text = plain(i === 0 ? part : rest.join('\n'));
    if (!text) return;
    const titre = i === 0 ? (meta.title ?? slug) : `${meta.title ?? slug} · ${plain(head)}`;
    out.push({
      id: `${slug}#${i}`,
      article: slug,
      titre,
      section: meta.section ?? '',
      texte: text,
      mots: words(`${titre} ${text}`),
    });
  });
  return out;
}

export function build(base = root) {
  const kb = {};
  for (const [lang, dir] of Object.entries(SOURCES)) {
    const abs = join(base, assertSource(dir));
    const files = readdirSync(abs)
      .filter((f) => f.endsWith('.md'))
      .sort();
    kb[lang] = {
      version: 1,
      lang,
      cards: files.flatMap((f) => cards(f.replace(/\.md$/, ''), readFileSync(join(abs, f), 'utf8'))),
    };
  }
  return kb;
}

/**
 * D5 (12/12) : le français est la référence, l'anglais est facultatif. Une fiche anglaise doit avoir sa fiche
 * française ; une fiche française sans anglais est permise. Chaque fiche a un texte non vide.
 */
export function parity(kb) {
  const ids = (l) => kb[l].cards.map((c) => c.id);
  const fr = new Set(ids('fr'));
  const missing = [...ids('en')].filter((i) => !fr.has(i)).map((i) => `fr : ${i}`);
  for (const l of ['fr', 'en'])
    for (const c of kb[l].cards) if (!c.texte.trim()) missing.push(`${l} : ${c.id} vide`);
  return missing;
}

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const kb = build();
  const gaps = parity(kb);
  if (gaps.length) {
    console.error(
      `Base d'aide : fiche anglaise sans fiche française, ou fiche vide :\n  ${gaps.join('\n  ')}`,
    );
    process.exit(1);
  }
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const lang of Object.keys(SOURCES)) {
    const path = join(root, OUT(lang));
    const want = json(kb[lang]);
    let have = '';
    try {
      have = readFileSync(path, 'utf8');
    } catch {}
    if (have === want) continue;
    if (check) {
      console.error(`Base d'aide à régénérer : ${relative(root, path)} (node scripts/build-help-kb.mjs)`);
      stale++;
    } else writeFileSync(path, want);
  }
  if (stale) process.exit(1);
  if (!check) console.log(`Base d'aide : ${kb.fr.cards.length} fiches en FR et en EN`);
}
