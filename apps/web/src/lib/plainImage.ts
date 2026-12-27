import { isImageOnly, sanitizeSvg } from '@flowdsiml/core';

/**
 * Image réduite à ses pixels : un fichier qui ne contient que son image est rendu tel quel, sans perte ; sinon il est
 * redessiné dans le sens où il s'affiche. Sert à l'import et à la publication.
 */
export async function plainImage(src: Blob): Promise<Blob> {
  if (isImageOnly(new Uint8Array(await src.arrayBuffer()))) return src;
  const bmp = await createImageBitmap(src);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/webp', 0.92),
  );
}

/** Même chose pour un fichier choisi par la personne, avec l'extension qui va avec. */
export async function plainFile(file: Blob): Promise<{ file: Blob; ext: 'png' | 'jpg' | 'webp' }> {
  const out = await plainImage(file);
  return { file: out, ext: out.type === 'image/png' ? 'png' : out.type === 'image/jpeg' ? 'jpg' : 'webp' };
}

/** Logo choisi par la personne (espace, Centre, démo) : un SVG est nettoyé, une autre image réduite à ses pixels. */
export async function plainLogoFile(
  file: Blob,
): Promise<{ file: Blob; ext: 'png' | 'jpg' | 'webp' | 'svg' }> {
  if (file.type !== 'image/svg+xml') return plainFile(file);
  const clean = sanitizeSvg(await file.text());
  if (clean === null) throw new Error('SVG_REJECTED');
  return { file: new Blob([clean], { type: file.type }), ext: 'svg' };
}
