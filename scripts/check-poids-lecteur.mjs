#!/usr/bin/env node
/**
 * Garde du poids du lecteur public (apps/player), sur le résultat de la compilation. Tailles compressées (gzip), en milliers
 * d'octets : ce qu'un visiteur télécharge avant de voir une démo.
 *   - demarrage : code et styles demandés par index.html, pour toutes les démos ;
 *   - pageHtml : code lu en plus par une démo qui a une page HTML.
 * Plafond = mesure du 26/12/2026 plus 5 %. Dépassé : cherchez d'abord ce qui a grossi, et ce qui peut se charger à la
 * demande (import dynamique, comme LazyHtmlStep). Ne relevez un plafond qu'avec sa raison, dans decisions-autonomes.md.
 * Usage : pnpm --filter @flowdsiml/player build && node scripts/check-poids-lecteur.mjs [dossier dist]
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

/** Mesuré après l'allègement du 26/12 : 86,0 ; 15,4 ; 31,2 (de 11 à 20 % de marge). */
export const PLAFONDS = { demarrageJs: 97, demarrageCss: 19.3, pageHtml: 36.2 };

const ko = (path) => gzipSync(readFileSync(path), { level: 9 }).length / 1000;

/** Fichiers demandés par index.html : scripts, modules préchargés, feuilles de style. */
export function startFiles(html) {
  const refs = [...html.matchAll(/<(script|link)\b[^>]*?\b(?:src|href)="([^"]+\.(js|css))"/g)];
  return refs.map((m) => m[2].split('/').pop());
}

export function mesure(dist) {
  const assets = join(dist, 'assets');
  const start = startFiles(readFileSync(join(dist, 'index.html'), 'utf8'));
  const somme = (ext) => start.filter((f) => f.endsWith(ext)).reduce((n, f) => n + ko(join(assets, f)), 0);
  const html = readdirSync(assets).filter((f) => /^HtmlStep-.*\.js$/.test(f));
  return {
    demarrageJs: somme('.js'),
    demarrageCss: somme('.css'),
    // Absent : le moteur des pages HTML est revenu dans le démarrage
    pageHtml: html.length === 1 ? ko(join(assets, html[0])) : null,
  };
}

export function ecarts(tailles, plafonds = PLAFONDS) {
  return Object.entries(plafonds).flatMap(([nom, max]) => {
    const n = tailles[nom];
    if (n === null || !(n > 0)) return [`${nom} : introuvable (fichier fusionné ou renommé ?)`];
    return n > max ? [`${nom} : ${n.toFixed(1)} Ko, plafond ${max} Ko`] : [];
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dist = resolve(
    process.argv[2] ?? join(fileURLToPath(new URL('../', import.meta.url)), 'apps/player/dist'),
  );
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`Lecteur non compilé : ${dist}`);
    process.exit(1);
  }
  const t = mesure(dist);
  for (const [nom, n] of Object.entries(t))
    console.log(
      `${nom.padEnd(13)} ${n === null ? 'absent' : `${n.toFixed(1)} Ko`} (plafond ${PLAFONDS[nom]} Ko)`,
    );
  const e = ecarts(t);
  if (e.length) {
    console.error(`Lecteur public trop lourd :\n  ${e.join('\n  ')}`);
    process.exit(1);
  }
}
