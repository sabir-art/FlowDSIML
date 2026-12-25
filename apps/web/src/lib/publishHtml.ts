/**
 * Publication d'une page HTML : ce que l'auteur a masqué ou remplacé ne se lit plus dans les fichiers publiés.
 *  - copie fixe : ses opérations sont appliquées au fichier (packages/core, bakeHtmlOps) ;
 *  - enregistrements vivants de toute la démo : ceux qui contiennent encore une valeur d'origine ne sont pas publiés, et
 *    leur page reste en copie fixe (packages/core, heldPages).
 */
import { bakeHtmlOps, hasHtmlMask, heldPages, type HtmlOp } from '@flowdsiml/core';
import { supabase } from './supabase';

export interface PublishedHtml {
  url: string;
  ops?: HtmlOp[];
  links?: Array<{ sel: string }>;
  live?: { url: string } | null;
  fixed?: boolean;
}
interface Copy {
  from: string;
  to: string;
  bucket?: string;
}
export interface HtmlEdits {
  /** Pages modifiées : chemin publié → fichier prêt. */
  pages: Map<string, Blob>;
  /** Enregistrements vivants à ne pas publier (chemins publiés). */
  held: Set<string>;
}

async function textOf(c: Copy): Promise<string> {
  const { data, error } = await supabase.storage.from(c.bucket!).download(c.from);
  if (error) throw error;
  return data.text();
}

/** Fichiers des pages modifiées, et enregistrements à retenir. Rien n'est lu si aucune page n'est modifiée. */
export async function htmlEdits(
  demoId: string,
  steps: ReadonlyArray<{
    id: string;
    html?: PublishedHtml | null;
    hotspots?: Array<{ sel?: string | null }>;
  }>,
  copies: readonly Copy[],
): Promise<HtmlEdits> {
  const pages = new Map<string, Blob>();
  const held = new Set<string>();
  const html = steps.flatMap((s) => (s.html ? [{ ...s, html: s.html }] : []));
  if (!html.some((s) => hasHtmlMask(s.html.ops))) return { pages, held };
  const copyTo = (url: string) => copies.find((c) => c.to === `${demoId}/${url}`);
  const checked = [];
  for (const s of html) {
    const c = copyTo(s.html.url);
    if (!c) continue;
    const ops = s.html.ops ?? [];
    const text = await textOf(c);
    if (hasHtmlMask(ops)) {
      // Attributs dont un lien ou un point chaud se sert : gardés
      const sels = [...(s.html.links ?? []), ...(s.hotspots ?? [])].flatMap((x) => (x.sel ? [x.sel] : []));
      pages.set(c.to, new Blob([await bakeHtmlOps(text, ops, redrawImage, sels)], { type: 'text/html' }));
    }
    const live = s.html.live ? copyTo(s.html.live.url) : undefined;
    checked.push({ id: s.id, html: text, ops, live: live ? () => textOf(live) : null });
  }
  const found = await heldPages(checked);
  for (const s of html) if (s.html.live && found.has(s.id)) held.add(`${demoId}/${s.html.live.url}`);
  return { pages, held };
}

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
