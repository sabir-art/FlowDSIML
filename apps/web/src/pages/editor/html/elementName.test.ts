import { describe, expect, it } from 'vitest';
import {
  clip,
  crumbLevels,
  elType,
  enPhrase,
  nomDepuisSelecteur,
  nomElement,
  tagOfSelector,
} from './elementName';

// Traduction simulée : les clés de fr.json, sans i18next
const FR: Record<string, string> = {
  'editor.html.types.page': 'Page',
  'editor.html.types.link': 'Lien',
  'editor.html.types.button': 'Bouton',
  'editor.html.types.field': 'Champ',
  'editor.html.types.image': 'Image',
  'editor.html.types.main': 'Zone principale',
  'editor.html.types.block': 'Bloc',
  'editor.html.types.text': 'Texte',
};
const t = (k: string, o?: Record<string, unknown>) =>
  k === 'editor.html.named' ? `${String(o?.type)} « ${String(o?.text)} »` : (FR[k] ?? k);

describe('r109 B1 : nomElement', () => {
  it('donne le type en français selon la balise ou le rôle', () => {
    expect(elType({ tag: 'A' })).toBe('link');
    expect(elType({ tag: 'div', role: 'button' })).toBe('button');
    expect(elType({ tag: 'h3' })).toBe('heading');
    expect(elType({ tag: 'span' })).toBe('text');
    expect(elType({ tag: 'body' })).toBe('page');
  });
  it('ajoute le texte visible entre guillemets, coupé à 24 caractères', () => {
    expect(nomElement({ tag: 'b', text: ' 312 ' }, t)).toBe('Texte « 312 »');
    expect(nomElement({ tag: 'a', text: 'Exporter' }, t)).toBe('Lien « Exporter »');
    expect(clip('Un libellé beaucoup trop long pour la pastille')).toBe('Un libellé beaucoup tro…');
    expect(clip('Un libellé beaucoup trop long pour la pastille').length).toBe(24);
  });
  it('garde le type seul sans texte, et pour un conteneur', () => {
    expect(nomElement({ tag: 'img' }, t)).toBe('Image');
    expect(nomElement({ tag: 'main', text: 'Tout le contenu de la page' }, t)).toBe('Zone principale');
    expect(nomElement({ tag: 'body' }, t)).toBe('Page');
  });
});

describe('r109 B1 : fil d’éléments', () => {
  it('garde Page, la zone, le parent et l’élément (planche)', () => {
    const nodes = [{ tag: 'body' }, { tag: 'main' }, { tag: 'div' }, { tag: 'b', text: '312' }];
    expect(crumbLevels(nodes)).toEqual([0, 1, 2, 3]);
  });
  it('saute les blocs sans texte et garde 4 niveaux au plus', () => {
    const nodes = [
      { tag: 'body' },
      { tag: 'div' },
      { tag: 'div' },
      { tag: 'nav' },
      { tag: 'ul' },
      { tag: 'li', text: 'Rapports' },
      { tag: 'div' },
      { tag: 'a', text: 'Exporter' },
    ];
    expect(crumbLevels(nodes)).toEqual([0, 5, 6, 7]);
  });
});

describe('r109 B1 : élément connu par son sélecteur', () => {
  it('lit la balise du dernier maillon', () => {
    expect(tagOfSelector('main > div.kpi > a.export:nth-of-type(2)')).toBe('a');
    expect(tagOfSelector('#total')).toBe('div');
  });
  it('nomme un élément disparu avec son texte d’avant', () => {
    expect(enPhrase(nomDepuisSelecteur('main a.export-disparu', 'Exporter', t))).toBe('lien « Exporter »');
  });
});
