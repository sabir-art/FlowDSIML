import { describe, expect, it } from 'vitest';
import { altPatches, titleFromFile } from './fileTitle';

const step = (id: string, title: string, file: string | null, alt_text: string | null = null) => ({
  id,
  kind: 'image' as const,
  title,
  alt_text,
  element_meta: file ? { imported: true, file_name: file } : {},
});

describe('titleFromFile', () => {
  it('retire l’extension, remplace « - » et « _ » par des espaces', () => {
    expect(titleFromFile('devis-1.png')).toBe('devis 1');
    expect(titleFromFile('fiche_usager--v2.final.jpeg')).toBe('fiche usager v2.final');
    expect(titleFromFile('___.webp')).toBe('');
  });
});

describe('altPatches', () => {
  it('titre du fichier : « Capture d’écran de l’étape n », au bon rang', () => {
    expect(altPatches([step('a', 'Accueil', null), step('b', 'devis 1', 'devis-1.png')])).toEqual([
      { id: 'b', alt_text: 'Capture d’écran de l’étape 2' },
    ]);
  });
  it('étape déplacée : numéro repris ; étape renommée : texte d’office retiré', () => {
    expect(
      altPatches([
        step('b', 'devis 1', 'devis-1.png', 'Capture d’écran de l’étape 2'),
        step('c', 'Créer un devis', 'devis-2.png', 'Capture d’écran de l’étape 1'),
      ]),
    ).toEqual([
      { id: 'b', alt_text: 'Capture d’écran de l’étape 1' },
      { id: 'c', alt_text: null },
    ]);
  });
  it('texte saisi par la personne : jamais touché', () => {
    expect(altPatches([step('b', 'devis 1', 'devis-1.png', 'Le formulaire de devis')])).toEqual([]);
  });
});
