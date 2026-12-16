/**
 * L16 : paquet SCORM d'un module, assemblé dans le navigateur (fflate, MIT). Il contient le lecteur
 * hors ligne, le manifeste et les captures de la version PUBLIÉE (flous déjà incrustés à la
 * publication). Aucun appel à TutoClick depuis le paquet, sauf option « statistiques » cochée.
 */
import { zipSync, strToU8, type Zippable } from 'fflate';
import { parseManifest } from '@flowdsiml/manifest';
import { demoForPackage, signedPublishedUrls, versionNumber } from './api';
import { SUPABASE_URL } from '../../lib/env';
import { ExportRefused, exportFailed, exportTicket } from '../export/exportTicket';
import {
  imsManifest,
  indexHtml,
  packageJs,
  scormFileName,
  type ScormOptions,
} from '@flowdsiml/exports/scorm';

// Parties pures déplacées dans packages/exports (L27 b) ; réexportées pour les écrans de Diffuser
export {
  imsManifest,
  indexHtml,
  packageJs,
  scormFileName,
  type PassCriterion,
  type ScormOptions,
  type ScormVersion,
} from '@flowdsiml/exports/scorm';

/** Plafond du paquet (spec L16 §4). */
export const MAX_PACKAGE_BYTES = 500 * 1024 * 1024;

/** Échec de génération, avec la cause affichée (capture illisible : numéro d'étape). */
export class ScormBuildError extends Error {
  constructor(
    readonly code: 'UNPUBLISHED' | 'IMAGE' | 'TOO_BIG' | 'SERVER' | 'REFUSED',
    /** Capture illisible : numéro de l'étape (à partir de 1) et identifiant (lien vers l'éditeur). */
    readonly step: { n: number; id: string } | null = null,
    /** L27 (a) : refus du ticket par le serveur (règle, plafond, cause inconnue). */
    readonly refusal: ExportRefused | null = null,
  ) {
    super(code);
  }
}

export interface ScormBuild {
  bytes: Uint8Array;
  name: string;
  versionId: string;
  versionNumber: number;
}

/**
 * L27 (a) : ticket du serveur d'abord (règle de l'espace, accès, journal des exports) : sans lui, rien n'est fabriqué ;
 * un échec ou une annulation ensuite passe la ligne du journal en « Échec ».
 */
export async function buildScormPackage(
  demoId: string,
  opts: ScormOptions,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ScormBuild> {
  const ticket = await exportTicket(demoId, 'scorm').catch((e: unknown) => {
    if (!(e instanceof ExportRefused)) throw new ScormBuildError('SERVER');
    throw /NOT_PUBLISHED/.test(e.message)
      ? new ScormBuildError('UNPUBLISHED')
      : new ScormBuildError('REFUSED', null, e);
  });
  try {
    return await buildScormPackageNow(demoId, opts, onProgress, signal);
  } catch (e) {
    exportFailed(ticket);
    throw e;
  }
}

/**
 * Assemble le paquet de la version publiée. `onProgress` : captures traitées / total (avancement réel).
 * `signal` : « Annuler la génération ».
 */
async function buildScormPackageNow(
  demoId: string,
  opts: ScormOptions,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ScormBuild> {
  const stop = () => {
    if (signal?.aborted) throw new DOMException('Annulé', 'AbortError');
  };
  const { data: d, error } = await demoForPackage(demoId);
  if (error || !d) throw new ScormBuildError('SERVER');
  if (d.status !== 'published' || !d.current_version_id) throw new ScormBuildError('UNPUBLISHED');
  const v = await versionNumber(d.current_version_id);
  if (v.error || !v.data) throw new ScormBuildError('SERVER');
  const number = v.data.number ?? 1;
  stop();

  // Manifeste tel que publié (flous déjà incrustés dans les captures, variables par défaut)
  const jsonPath = `${demoId}/v${number}.json`;
  const sig = await signedPublishedUrls([jsonPath]);
  const jsonUrl = sig.data?.[0]?.signedUrl;
  if (!jsonUrl) throw new ScormBuildError('SERVER');
  const res = await fetch(jsonUrl, { signal }).catch((e: unknown) => {
    stop();
    throw e instanceof ScormBuildError ? e : new ScormBuildError('SERVER');
  });
  if (!res.ok) throw new ScormBuildError('SERVER');
  const manifest = parseManifest(await res.json());
  // Première étape qui utilise chaque capture (cause affichée si elle est illisible)
  const firstStep = new Map<string, { n: number; id: string }>();
  manifest.steps.forEach((s, i) => {
    // L17 : la capture « Avant » d'une étape Avant / Après est embarquée comme les autres
    for (const u of [s.image?.url, s.beforeAfter?.before.url])
      if (u && !/^(https?:|data:|blob:)/.test(u) && !u.includes('..') && !firstStep.has(u))
        firstStep.set(u, { n: i + 1, id: s.id });
  });
  const images = [...firstStep.keys()];
  const files: Zippable = {};
  let total = 0;
  onProgress?.(0, images.length);
  if (images.length) {
    const { data } = await signedPublishedUrls(images.map((p) => `${demoId}/${p}`));
    const urls = new Map((data ?? []).map((s) => [s.path?.slice(demoId.length + 1), s.signedUrl]));
    let done = 0;
    for (const p of images) {
      stop();
      const u = urls.get(p);
      if (!u) throw new ScormBuildError('IMAGE', firstStep.get(p));
      const r = await fetch(u, { signal }).catch(() => null);
      stop();
      if (!r || !r.ok) throw new ScormBuildError(r && r.status >= 500 ? 'SERVER' : 'IMAGE', firstStep.get(p));
      const blob = await r.blob();
      // Capture illisible : vide, autre chose qu'une image, ou impossible à décoder
      const readable =
        blob.size > 0 &&
        (await createImageBitmap(blob).then(
          (b) => (b.close(), true),
          () => false,
        ));
      if (!readable) throw new ScormBuildError('IMAGE', firstStep.get(p));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      total += bytes.length;
      if (total > MAX_PACKAGE_BYTES) throw new ScormBuildError('TOO_BIG');
      // Images déjà compressées : stockées telles quelles
      files[p] = [bytes, { level: 0 }];
      onProgress?.(++done, images.length);
    }
  }

  // L28 035 : pistes de voix off embarquées (le poids du paquet en tient compte)
  const voices = [
    ...new Set(
      manifest.steps
        .map((s) => s.voice?.src)
        .filter((u): u is string => !!u && !/^(https?:|data:|blob:)/.test(u) && !u.includes('..')),
    ),
  ];
  if (voices.length) {
    const { data } = await signedPublishedUrls(voices.map((p) => `${demoId}/${p}`));
    const urls = new Map((data ?? []).map((s) => [s.path?.slice(demoId.length + 1), s.signedUrl]));
    for (const p of voices) {
      stop();
      const u = urls.get(p);
      const r = u ? await fetch(u, { signal }).catch(() => null) : null;
      stop();
      if (!r || !r.ok) throw new ScormBuildError('SERVER');
      const bytes = new Uint8Array(await r.arrayBuffer());
      total += bytes.length;
      if (total > MAX_PACKAGE_BYTES) throw new ScormBuildError('TOO_BIG');
      files[p] = [bytes, { level: 0 }];
    }
  }

  const { js, css } = await import('virtual:tutoclick-offline');
  stop();
  const mastery = opts.pass.kind === 'quiz' ? opts.pass.min : null;
  files['index.html'] = strToU8(indexHtml(manifest.title || d.title, manifest.locale));
  files['package.js'] = strToU8(
    packageJs(manifest, opts, `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/track`),
  );
  files['tutoclick.js'] = strToU8(js);
  files['tutoclick.css'] = strToU8(css);
  files['imsmanifest.xml'] = strToU8(
    imsManifest(opts.version, {
      id: demoId,
      title: manifest.title || d.title,
      files: ['index.html', 'package.js', 'tutoclick.js', 'tutoclick.css', ...images],
      mastery,
    }),
  );
  const bytes = zipSync(files, { level: 6 });
  if (bytes.length > MAX_PACKAGE_BYTES) throw new ScormBuildError('TOO_BIG');
  return {
    bytes,
    name: scormFileName(manifest.title || d.title, opts.version),
    versionId: d.current_version_id,
    versionNumber: number,
  };
}
