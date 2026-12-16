/**
 * L27 (b) : entrée des parties d'export réutilisées par la fonction Edge `exports` (HTML accessible, paquet SCORM).
 * Le script scripts/build-exports-server.mjs en fait une copie groupée dans supabase/functions/_shared/exports/ ;
 * rien ici ne dépend du navigateur.
 */
export { parseManifest } from '@flowdsiml/manifest';
export { brandOf, stepsFromManifest, fileName, demoLang, type ExportDemo } from './model';
export { renderAccessibleHtml } from './accessible';
export { imsManifest, indexHtml, packageJs, scormFileName, type ScormOptions } from './scorm';
// Zip en flux du paquet SCORM (fflate, MIT) : même bibliothèque que l'app
export { Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate';
