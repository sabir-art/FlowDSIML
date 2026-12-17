// AGENT-01 §4.1 (c) « Joindre un fichier » (spec agent-01-fichier-joint §1) : texte d'un PDF, extrait côté serveur,
// page par page. pdf.js (unpdf, version serveur) lit le texte seulement : aucun script du PDF n'est exécuté
// (isEvalSupported: false), les pièces jointes, formulaires et liens sont ignorés. Un PDF protégé par un mot de
// passe, abîmé, de plus de 30 pages ou de plus de 100 000 caractères est refusé (§5).
import { extractText, getDocumentProxy } from 'npm:unpdf@0.12.1';
import { PDF_PAGES_MAX, TEXT_CHARS_MAX, type Refusal } from './attachments.ts';

export async function pdfText(
  bytes: Uint8Array,
): Promise<{ text: string; pages: number } | { refusal: Refusal }> {
  let doc: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    // Copie : pdf.js détache le tampon qu'on lui donne
    doc = await getDocumentProxy(bytes.slice(), {
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      stopAtErrors: true,
      // Erreurs seulement (pas d'avertissement de police au journal)
      verbosity: 0,
    });
  } catch (e) {
    return { refusal: (e as { name?: string })?.name === 'PasswordException' ? 'password' : 'broken' };
  }
  try {
    if (doc.numPages < 1) return { refusal: 'broken' };
    if (doc.numPages > PDF_PAGES_MAX) return { refusal: 'long' };
    const { text } = await extractText(doc, { mergePages: false });
    const pages = (Array.isArray(text) ? text : [text]).map((p) => p.replace(/[ \t]+\n/g, '\n').trim());
    const joined = pages.map((p, i) => `--- Page ${i + 1} ---\n${p}`).join('\n\n');
    if (joined.length > TEXT_CHARS_MAX) return { refusal: 'long' };
    return { text: joined, pages: doc.numPages };
  } catch {
    return { refusal: 'broken' };
  } finally {
    await doc.destroy().catch(() => {});
  }
}
