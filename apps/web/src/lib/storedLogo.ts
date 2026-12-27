import { isImageOnly, sanitizeSvg } from '@flowdsiml/core';
import { supabase } from './supabase';

/**
 * Logo de l'espace ou du Centre déjà déposé, remis à la même adresse sous la forme qu'il aurait s'il était déposé
 * aujourd'hui (plainImage.ts). Appelé quand un administrateur enregistre les réglages : rien ne change à l'écran, ni dans la
 * base, et une page publiée en profite sans être republiée. Une seule fois par logo et par visite. Tout échec laisse le
 * fichier en place, sans message : l'enregistrement des réglages n'en dépend pas.
 */
const done = new Set<string>();

export async function refreshLogo(path: string | null | undefined): Promise<void> {
  if (!path || done.has(path)) return;
  done.add(path);
  const files = supabase.storage.from('branding');
  try {
    const { data, error } = await files.download(path);
    if (error) throw error;
    const file = await renewed(data, path);
    if (!file) return;
    const up = await files.update(path, file, { contentType: file.type });
    if (up.error) throw up.error;
  } catch {
    done.delete(path);
  }
}

/** Fichier à remettre, ou null s'il est déjà à jour. */
async function renewed(file: Blob, path: string): Promise<Blob | null> {
  if (!path.endsWith('.svg')) return redrawn(file);
  const src = await file.text();
  // Ce qui est actif ou externe part toujours ; le nettoyage complet, seulement si le dessin restant est le même
  const passive = withoutActive(src);
  if (passive === null) return null;
  const clean = sanitizeSvg(src);
  const out = clean !== null && (await sameDrawing(passive, clean)) ? clean : passive;
  return out === src ? null : new Blob([out], { type: 'image/svg+xml' });
}

// ===== SVG sans rien d'actif ni d'externe, dessin gardé =====
const ACTIVE = /^(script|foreignobject|iframe|object|embed|handler|listener)$/i;
const EMBEDDED = /^(#|data:image\/(png|jpe?g|webp|gif)[;,])/i;

/** Le même texte s'il n'y a rien à retirer ; null si le fichier est illisible. */
function withoutActive(src: string): string | null {
  const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') return null;
  let removed = 0;
  for (const el of [...doc.querySelectorAll('*')]) {
    // Une animation peut poser elle-même un lien ou un gestionnaire
    const target = el.getAttribute('attributeName') ?? '';
    if (ACTIVE.test(el.localName) || /^on|href$/i.test(target.trim())) {
      el.remove();
      removed++;
      continue;
    }
    for (const a of [...el.attributes])
      if (/^on/i.test(a.localName) || (/^href$/i.test(a.localName) && !EMBEDDED.test(a.value.trim()))) {
        el.removeAttributeNode(a);
        removed++;
      }
  }
  return removed ? new XMLSerializer().serializeToString(doc.documentElement) : src;
}

/** Image réduite à ses pixels, dans son format : l'adresse, donc l'extension, ne change pas. */
async function redrawn(file: Blob): Promise<Blob | null> {
  if (isImageOnly(new Uint8Array(await file.arrayBuffer()))) return null;
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, file.type, 0.95));
  // Format que le navigateur ne sait pas écrire : il rendrait un PNG
  if (out?.type !== file.type) throw new Error('toBlob');
  return out;
}

// ===== Comparaison de deux SVG tels qu'ils s'affichent =====
const SIDE = 128;

async function pixels(svg: string): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = SIDE;
  canvas.height = SIDE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, SIDE, SIDE);
  return ctx.getImageData(0, 0, SIDE, SIDE).data;
}

async function sameDrawing(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([pixels(a), pixels(b)]);
  return x.every((v, i) => Math.abs(v - y[i]!) <= 2);
}
