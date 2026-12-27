/**
 * L16 : parties pures du paquet SCORM (manifeste IMS, page d'entrée, configuration du lecteur hors ligne, nom du
 * fichier). Partagées par l'app (paquet assemblé dans le navigateur) et, en L27 (b), par la fonction Edge `exports`.
 */
import { hasHtmlMask, publishedDataset, slugify } from '@flowdsiml/core';
import type { Manifest } from '@flowdsiml/manifest';

export type ScormVersion = '1.2' | '2004';
/** Critère de réussite : toutes les étapes vues (par défaut) ou quiz réussi avec un score minimum. */
export type PassCriterion = { kind: 'steps' } | { kind: 'quiz'; min: number };

export interface ScormOptions {
  version: ScormVersion;
  pass: PassCriterion;
  /** Envoyer aussi les statistiques à TutoClick (désactivé par défaut). */
  stats: boolean;
}

const xml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

/** Nom du fichier : {slug}-scorm12.zip ou {slug}-scorm2004.zip. */
export const scormFileName = (title: string, version: ScormVersion) =>
  `${slugify(title, 60)}-scorm${version === '1.2' ? '12' : '2004'}.zip`;

/** imsmanifest.xml (SCORM 1.2 ou 2004 4e édition), un seul SCO. */
export function imsManifest(
  version: ScormVersion,
  args: { id: string; title: string; files: string[]; mastery: number | null },
): string {
  const title = xml(args.title || 'Module');
  const files = args.files.map((f) => `      <file href="${xml(f)}"/>`).join('\n');
  if (version === '1.2')
    return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="tutoclick-${xml(args.id)}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="org">
    <organization identifier="org">
      <title>${title}</title>
      <item identifier="item" identifierref="res" isvisible="true">
        <title>${title}</title>${args.mastery !== null ? `\n        <adlcp:masteryscore>${args.mastery}</adlcp:masteryscore>` : ''}
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html">
${files}
    </resource>
  </resources>
</manifest>
`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="tutoclick-${xml(args.id)}" version="1"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3"
  xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>2004 4th Edition</schemaversion>
  </metadata>
  <organizations default="org">
    <organization identifier="org">
      <title>${title}</title>
      <item identifier="item" identifierref="res">
        <title>${title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res" type="webcontent" adlcp:scormType="sco" href="index.html">
${files}
    </resource>
  </resources>
</manifest>
`;
}

/** Page d'entrée du SCO. */
export function indexHtml(title: string, lang: string): string {
  const t = title.replace(/[<>&"]/g, '');
  return `<!doctype html>
<html lang="${lang === 'en' ? 'en' : 'fr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<link rel="stylesheet" href="tutoclick.css">
</head>
<body>
<div id="root"></div>
<script src="package.js"></script>
<script src="tutoclick.js"></script>
</body>
</html>
`;
}

/**
 * Manifeste mis dans un paquet. Une démo publiée avant l'application des masquages au fichier en garde un d'avant : même
 * règle qu'à l'ouverture en ligne (open-demo, fixedWhenMasked). Ni valeur d'avant modification, ni enregistrement vivant
 * d'une page dont un contenu est masqué ou remplacé, ni titre de la page d'origine, ni ligne du jeu de données que tout
 * visiteur ne voit pas.
 */
export function packagedManifest(m: Manifest): Manifest {
  return {
    ...m,
    dataset: m.dataset ? publishedDataset(m.dataset) : m.dataset,
    steps: m.steps?.map((s) =>
      s.html
        ? {
            ...s,
            html: {
              ...s.html,
              title: '',
              live: hasHtmlMask(s.html.ops) ? null : s.html.live,
              ops: s.html.ops.map((o) => {
                const { before: _avant, ...rest } = o as typeof o & { before?: unknown };
                return rest as typeof o;
              }),
            },
          }
        : s,
    ),
  };
}

/** Configuration lue par le lecteur hors ligne (window.TUTOCLICK_PACKAGE). */
export function packageJs(manifest: Manifest, opts: ScormOptions, trackUrl: string): string {
  const cfg = {
    manifest: packagedManifest(manifest),
    scorm: opts.version,
    pass: opts.pass,
    stats: opts.stats ? { trackUrl } : null,
  };
  return `window.TUTOCLICK_PACKAGE = ${JSON.stringify(cfg)};\n`;
}
