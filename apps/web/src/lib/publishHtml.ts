/**
 * Publication d'une page HTML : ce que l'auteur a masqué ou remplacé ne se lit plus dans les fichiers publiés.
 *  - copie fixe : ses opérations sont appliquées au fichier (packages/core, bakeHtmlOps) ;
 *  - enregistrements vivants de toute la démo : ceux qui contiennent encore une valeur d'origine ne sont pas publiés, et
 *    leur page reste en copie fixe (le lecteur réunit les données de toutes les pages).
 */
import { bakeHtmlOps, hasHtmlMask, liveHolds, maskedValues, type HtmlOp } from '@flowdsiml/core';
import { supabase } from './supabase';

export interface PublishedHtml {
  url: string;
  ops?: HtmlOp[];
  links?: Array<{ sel: string }>;
  live?: { url: string } | null;
  fixed?: boolean;
}
interface Edited {
  ops: HtmlOp[];
  /** Sélecteurs du manifeste (liens, points chauds) : leurs attributs sont gardés. */
  selectors: string[];
}
interface Copy {
  from: string;
  to: string;
  bucket?: string;
}

async function textOf(c: Copy): Promise<string> {
  const { data, error } = await supabase.storage.from(c.bucket!).download(c.from);
  if (error) throw error;
  return data.text();
}

/** Pages à réécrire (chemin publié → opérations) et enregistrements à ne pas publier (`held`, chemins publiés). */
export async function htmlEdits(
  demoId: string,
  steps: ReadonlyArray<{ html?: PublishedHtml | null; hotspots?: Array<{ sel?: string | null }> }>,
  copies: readonly Copy[],
): Promise<{ pages: Map<string, Edited>; held: Set<string> }> {
  const pages = new Map<string, Edited>();
  for (const s of steps)
    if (s.html && hasHtmlMask(s.html.ops))
      pages.set(`${demoId}/${s.html.url}`, {
        ops: s.html.ops!,
        selectors: [...(s.html.links ?? []), ...(s.hotspots ?? [])].flatMap((x) => (x.sel ? [x.sel] : [])),
      });
  const held = new Set<string>();
  const lives = copies.filter((c) => c.bucket === 'html_live');
  if (!pages.size || !lives.length) return { pages, held };
  const values = new Set<string>();
  for (const c of copies) {
    const page = c.bucket === 'html' ? pages.get(c.to) : undefined;
    if (page) for (const v of maskedValues(await textOf(c), page.ops)) values.add(v);
  }
  // Un à la fois : un enregistrement peut peser 30 Mo
  for (const c of lives) if (liveHolds(await textOf(c), values)) held.add(c.to);
  return { pages, held };
}

/** Fichier publié d'une page modifiée. */
export const bakePage = async (file: Blob, page: Edited) =>
  new Blob([await bakeHtmlOps(await file.text(), page.ops, redrawImage, page.selectors)], {
    type: 'text/html',
  });

/** Image d'une page HTML refaite à la même taille : illisible (flou) ou vide (publication, bakeHtmlOps). */
async function redrawImage(src: string, how: 'blur' | 'blank'): Promise<string | null> {
  // Seule une image écrite dans la page se relit ; une adresse extérieure est remplacée par un pixel vide
  if (!src.startsWith('data:image/')) return null;
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(4096, Math.max(1, img.naturalWidth));
  canvas.height = Math.min(4096, Math.max(1, img.naturalHeight));
  if (how === 'blur') {
    // Réduction puis agrandissement : c'est elle qui rend l'image illisible, comme pour une capture
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(canvas.width / 16));
    small.height = Math.max(1, Math.round(canvas.height / 16));
    small.getContext('2d')!.drawImage(img, 0, 0, small.width, small.height);
    canvas.getContext('2d')!.drawImage(small, 0, 0, canvas.width, canvas.height);
  }
  return canvas.toDataURL('image/webp', 0.8);
}
