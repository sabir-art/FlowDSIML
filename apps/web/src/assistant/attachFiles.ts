/**
 * AGENT-01 §4.1, partie (c) « Joindre un fichier » (docs/ux/specs/agent-01-fichier-joint.md §1 et §5) : contrôles
 * faits dans le navigateur avant tout envoi. Le type est lu sur les premiers octets, jamais sur l'extension seule ;
 * le serveur refait tous ces contrôles. Fonctions pures, sans DOM (l'image est mesurée par useAttachments).
 */

// ===== Limites (§1) =====
export const MB = 1024 * 1024;
export const FILE_MAX = 10 * MB;
export const MESSAGE_FILES_MAX = 3;
export const MESSAGE_BYTES_MAX = 20 * MB;
export const PDF_PAGES_MAX = 30;
export const TEXT_CHARS_MAX = 100_000;
export const CSV_LINES_MAX = 5_000;
export const IMAGE_SIDE_MAX = 8_000;
/**
 * Types proposés par le sélecteur de fichiers (ni SVG, ni HTML, ni documents bureautiques). Décision du chef du 17/12
 * (voie c) : pas d'image pour cette mise en ligne, faute de détection des données personnelles sur une image (§3).
 */
export const ACCEPT = 'application/pdf,text/plain,text/markdown,text/csv,.txt,.md,.csv';

export type FileKind = 'png' | 'jpeg' | 'webp' | 'pdf' | 'txt' | 'md' | 'csv';
/** Raisons de refus, une par ligne du tableau du §5. */
/** `image` : PNG, JPEG ou WebP, refusés pour cette mise en ligne (décision du 17/12, voie c). */
export type Refusal =
  'type' | 'image' | 'size' | 'count' | 'long' | 'big' | 'password' | 'broken' | 'off' | 'network';

// ===== Type lu sur le contenu =====
const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** Image ou PDF reconnu à ses premiers octets, sinon null. */
export function sniffBinary(b: Uint8Array): 'png' | 'jpeg' | 'webp' | 'pdf' | null {
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8)) return 'webp';
  if (startsWith(b, ascii('%PDF-'))) return 'pdf';
  return null;
}

/** Texte UTF-8 strict, ou null (octet nul, UTF-8 invalide). */
export function decodeText(b: Uint8Array): string | null {
  if (b.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return null;
  }
}

/** Un texte qui commence comme du HTML, du SVG ou du XML est refusé (« type »), même nommé .txt ou .md. */
export const looksLikeMarkup = (text: string) =>
  /^\s*<(!doctype|html|head|body|svg|\?xml|script|iframe)\b/i.test(text.replace(/^\uFEFF/, ''));

const textExt = (name: string): 'txt' | 'md' | 'csv' | null => {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  return ext === 'txt' || ext === 'md' || ext === 'csv' ? ext : null;
};

// ===== PDF : mot de passe et nombre de pages, lus sans rien exécuter =====
const latin1 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};
export function pdfFacts(b: Uint8Array): { encrypted: boolean; pages: number; complete: boolean } {
  const s = latin1(b);
  return {
    encrypted: /\/Encrypt\b/.test(s),
    // Chaque page est un objet « /Type /Page » (les nœuds « /Pages » ne comptent pas)
    pages: (s.match(/\/Type\s*\/Page(?![a-z])/gi) ?? []).length,
    complete: /%%EOF\s*$/.test(s.slice(-1024)),
  };
}

// ===== Contrôle d'un fichier =====
export interface Inspected {
  kind?: FileKind;
  refusal?: Refusal;
  pages?: number;
}
/** Contrôle du §1 sur le contenu ; les dimensions d'une image sont mesurées à part (imageRefusal). */
export function inspect(name: string, size: number, bytes: Uint8Array): Inspected {
  if (size > FILE_MAX) return { refusal: 'size' };
  const bin = sniffBinary(bytes);
  if (bin === 'pdf') {
    const f = pdfFacts(bytes);
    if (f.encrypted) return { kind: 'pdf', refusal: 'password' };
    if (!f.complete || f.pages === 0) return { kind: 'pdf', refusal: 'broken' };
    if (f.pages > PDF_PAGES_MAX) return { kind: 'pdf', refusal: 'long', pages: f.pages };
    return { kind: 'pdf', pages: f.pages };
  }
  // Images : reconnues, puis refusées (décision du 17/12) ; le refus ne lit rien de plus
  if (bin) return { kind: bin, refusal: 'image' };
  const ext = textExt(name);
  if (!ext) return { refusal: 'type' };
  const text = decodeText(bytes);
  if (text === null || looksLikeMarkup(text)) return { refusal: 'type' };
  if (text.length > TEXT_CHARS_MAX) return { kind: ext, refusal: 'long' };
  if (ext === 'csv' && text.split(/\r\n|\r|\n/).filter((l) => l.length).length > CSV_LINES_MAX)
    return { kind: ext, refusal: 'long' };
  return { kind: ext };
}

export const imageRefusal = (w: number, h: number): Refusal | undefined =>
  w > IMAGE_SIDE_MAX || h > IMAGE_SIDE_MAX ? 'big' : undefined;

/** 3 fichiers et 20 Mo au plus par message, en comptant les fichiers déjà joints (refusés exclus). */
export const overMessage = (held: { size: number }[], size: number) =>
  held.length >= MESSAGE_FILES_MAX || held.reduce((s, f) => s + f.size, 0) + size > MESSAGE_BYTES_MAX;

// ===== Affichage =====
/** Nom coupé au milieu (« offre-…-2026.pdf ») : l'extension reste visible. */
export function middleName(name: string, max = 24): string {
  if (name.length <= max) return name;
  const tail = Math.ceil((max - 1) * 0.55);
  return `${name.slice(0, max - 1 - tail)}…${name.slice(-tail)}`;
}

/** Taille lisible : « 2,4 Mo », « 830 Ko ». */
export function sizeLabel(bytes: number, lang: string): string {
  const fmt = (n: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n);
  if (bytes >= MB) return `${fmt(bytes / MB)}\u00a0${lang.startsWith('fr') ? 'Mo' : 'MB'}`;
  return `${fmt(Math.max(1, Math.round(bytes / 1024)))}\u00a0${lang.startsWith('fr') ? 'Ko' : 'KB'}`;
}
