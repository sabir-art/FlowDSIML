/**
 * L16 : paquet SCORM d'un module. L27 (b) : fabriqué par le serveur (fonction Edge `exports`, format scorm) et reçu en
 * flux. Il contient le lecteur hors ligne, le manifeste et les captures de la version PUBLIÉE (flous déjà incrustés à
 * la publication). Aucun appel à TutoClick depuis le paquet, sauf option « statistiques » cochée.
 */
import { ExportRefused } from '../export/exportTicket';
import { ExportImageMissing, ExportTooBig, serverScorm } from '../export/exportServer';
import { scormFileName, type ScormOptions } from '@flowdsiml/exports/scorm';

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
 * Paquet de la version publiée, fabriqué par le serveur, qui demande lui-même le ticket (règle de l'espace, accès,
 * journal) : un refus, une capture absente ou un paquet trop lourd arrivent avant tout fichier. `onProgress` :
 * captures reçues / total. `signal` : « Annuler la génération » (le serveur note alors la ligne en « Échec »).
 */
export async function buildScormPackage(
  demoId: string,
  opts: ScormOptions,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ScormBuild> {
  try {
    return await serverScorm(
      demoId,
      opts,
      signal ?? new AbortController().signal,
      scormFileName('module', opts.version),
      onProgress,
    );
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    if (e instanceof ExportRefused)
      throw /NOT_PUBLISHED/.test(e.message)
        ? new ScormBuildError('UNPUBLISHED')
        : new ScormBuildError('REFUSED', null, e);
    if (e instanceof ExportTooBig) throw new ScormBuildError('TOO_BIG');
    if (e instanceof ExportImageMissing) throw new ScormBuildError('IMAGE', e.step);
    throw new ScormBuildError('SERVER');
  }
}
