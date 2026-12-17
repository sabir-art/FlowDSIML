import { describe, expect, it } from 'vitest';
import {
  inspect,
  looksLikeMarkup,
  middleName,
  overMessage,
  pdfFacts,
  sizeLabel,
  sniffBinary,
  MB,
} from './attachFiles';

const bytes = (s: string) => new TextEncoder().encode(s);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const pdf = (pages: number, extra = '') =>
  bytes(
    `%PDF-1.4\n1 0 obj << /Type /Pages /Count ${pages} >> endobj\n` +
      Array.from({ length: pages }, (_, i) => `${i + 2} 0 obj << /Type /Page >> endobj\n`).join('') +
      `${extra}trailer << >>\n%%EOF\n`,
  );

describe('fichiers joints : type lu sur le contenu (§1)', () => {
  it('reconnaît PNG, JPEG, WebP et PDF à leurs premiers octets', () => {
    expect(sniffBinary(PNG)).toBe('png');
    expect(sniffBinary(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffBinary(bytes('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(sniffBinary(bytes('%PDF-1.7'))).toBe('pdf');
    expect(sniffBinary(bytes('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });
  it('un .png qui contient du HTML est refusé (type)', () => {
    expect(inspect('photo.png', 40, bytes('<!doctype html><script>x</script>'))).toEqual({ refusal: 'type' });
  });
  it('SVG et HTML sont refusés, même nommés .txt', () => {
    expect(inspect('logo.svg', 40, bytes('<svg/>')).refusal).toBe('type');
    expect(inspect('page.txt', 40, bytes('  <html><body>x</body></html>')).refusal).toBe('type');
    expect(looksLikeMarkup('\uFEFF<?xml version="1.0"?>')).toBe(true);
    expect(looksLikeMarkup('Un texte < 3 lignes')).toBe(false);
  });
  it('images reconnues puis refusées pour cette mise en ligne (décision du 17/12)', () => {
    expect(inspect('capture.png', 12, PNG)).toEqual({ kind: 'png', refusal: 'image' });
    expect(inspect('photo.jpg', 4, new Uint8Array([0xff, 0xd8, 0xff, 0xe0])).refusal).toBe('image');
  });
  it('accepte TXT, MD et CSV en UTF-8, refuse un binaire nommé .txt', () => {
    expect(inspect('notes.md', 10, bytes('# Titre\nTexte'))).toEqual({ kind: 'md' });
    expect(inspect('a.csv', 10, bytes('a;b\n1;2'))).toEqual({ kind: 'csv' });
    expect(inspect('x.txt', 4, new Uint8Array([0x41, 0, 0x42, 0x43])).refusal).toBe('type');
    expect(inspect('x.txt', 2, new Uint8Array([0xc3, 0x28])).refusal).toBe('type');
    expect(inspect('rapport.docx', 4, bytes('PK\u0003\u0004')).refusal).toBe('type');
  });
});

describe('fichiers joints : limites (§1, §5)', () => {
  it('plus de 10 Mo : « size », avant toute lecture du contenu', () => {
    expect(inspect('grand.png', 11 * MB, PNG)).toEqual({ refusal: 'size' });
  });
  it('texte de plus de 100 000 caractères, CSV de plus de 5 000 lignes : « long »', () => {
    expect(inspect('long.txt', 1, bytes('a'.repeat(100_001))).refusal).toBe('long');
    expect(inspect('l.csv', 1, bytes('x\n'.repeat(5_001))).refusal).toBe('long');
    expect(inspect('l.csv', 1, bytes('x\n'.repeat(5_000))).refusal).toBeUndefined();
  });
  it('PDF : pages comptées, mot de passe, fichier abîmé', () => {
    expect(pdfFacts(pdf(3))).toEqual({ encrypted: false, pages: 3, complete: true });
    expect(inspect('a.pdf', 1, pdf(3))).toEqual({ kind: 'pdf', pages: 3 });
    expect(inspect('a.pdf', 1, pdf(31)).refusal).toBe('long');
    expect(inspect('a.pdf', 1, pdf(2, '/Encrypt 9 0 R\n')).refusal).toBe('password');
    expect(inspect('a.pdf', 1, bytes('%PDF-1.4\n1 0 obj')).refusal).toBe('broken');
  });
  it('3 fichiers et 20 Mo au plus par message', () => {
    expect(overMessage([{ size: 1 }, { size: 1 }], 1)).toBe(false);
    expect(overMessage([{ size: 1 }, { size: 1 }, { size: 1 }], 1)).toBe(true);
    expect(overMessage([{ size: 9 * MB }, { size: 9 * MB }], 3 * MB)).toBe(true);
  });
});

describe('fichiers joints : affichage (§4.2)', () => {
  it('coupe le nom au milieu en gardant l’extension', () => {
    expect(middleName('offre.pdf')).toBe('offre.pdf');
    const cut = middleName('offre-commerciale-detaillee-2026.pdf');
    expect(cut.length).toBe(24);
    expect(cut.startsWith('offre-')).toBe(true);
    expect(cut.endsWith('-2026.pdf')).toBe(true);
  });
  it('taille en Mo ou Ko, à la française', () => {
    expect(sizeLabel(2.4 * MB, 'fr')).toBe('2,4\u00a0Mo');
    expect(sizeLabel(830 * 1024, 'fr')).toBe('830\u00a0Ko');
  });
});
