import { describe, expect, it } from 'vitest';
import { autocompleteType, inlineLabelValue, labelType, maskExcerpt, matchText, plausibleValue } from './pii';

/** Données entièrement fictives. */
const types = (t: string, ctx = '') => matchText(t, ctx).map((m) => [m.type, t.slice(m.start, m.end)]);

describe('détection de données personnelles', () => {
  it('motifs : e-mail, téléphone, NIR, IBAN', () => {
    expect(types('Contact : camille.durand@exemple.example')).toEqual([
      ['email', 'camille.durand@exemple.example'],
    ]);
    expect(types('Tél. 06 12 34 56 78')).toEqual([['phone', '06 12 34 56 78']]);
    expect(types('+33 6 12 34 56 78')[0]?.[0]).toBe('phone');
    expect(types('NIR 2 04 07 75 123 456 78')).toEqual([['nir', '2 04 07 75 123 456 78']]);
    expect(types('FR76 3000 6000 0112 3456 7890 189')[0]?.[0]).toBe('iban');
  });
  it('adresse : voie et code postal + ville', () => {
    expect(types('12 rue des Lilas')[0]).toEqual(['address', '12 rue des Lilas']);
    expect(types('75012 Paris')[0]).toEqual(['address', '75012 Paris']);
  });
  it('date : seulement près d’un libellé de naissance', () => {
    expect(types('Rendez-vous le 12/03/2026')).toEqual([]);
    expect(types('Née le 14/02/2007')).toEqual([['birthdate', '14/02/2007']]);
    expect(types('14/02/2007', 'Date de naissance')).toEqual([['birthdate', '14/02/2007']]);
  });
  it('faux noms : mot d’interface ou sigle (« Assistant IA », « Export PDF »)', () => {
    for (const t of ['Assistant IA', 'Assistance IA', 'Export PDF', 'Mode API', 'Format CSV', 'Camille RH'])
      expect(types(`Ouvrir ${t}`)).toEqual([]);
    // Un vrai nom reste repéré, même près d'un sigle, et même court
    expect(types('Assistant IA de Camille DURAND')).toEqual([['name', 'Camille DURAND']]);
    expect(types('Suivi par Minh LE')).toEqual([['name', 'Minh LE']]);
    expect(types('Jean-Marc DUPONT-MOREL')).toEqual([['name', 'Jean-Marc DUPONT-MOREL']]);
  });
  it('lot C r109 : sigles techniques écartés de « Prénom NOM », les vrais noms restent repérés', () => {
    for (const t of [
      'Virtual DOM',
      'Stripe SDK',
      'Node CLI',
      'Requête SQL',
      'Fichier JSON',
      'Appel HTTP',
      'Balises HTML',
      'Feuille CSS',
      'Lien URL',
      'Équipe UX',
      'Thème UI',
      'Export CSV',
      'Fichier PDF',
      'Serveur REST',
      'Jeton JWT',
    ])
      expect(types(`Voir ${t}`)).toEqual([]);
    // Cas du dev extension (L15) : un titre seul, sans libellé de champ
    expect(types('Virtual DOM - Vertical')).toEqual([]);
    expect(types('Virtual DOM - Horizontal')).toEqual([]);
    expect(types('Virtual DOM revu par Camille DURAND')).toEqual([['name', 'Camille DURAND']]);
    expect(types('Contact : Lucie MARTIN')).toEqual([['name', 'Lucie MARTIN']]);
    // Un nom de famille qui ressemble à un sigle connu reste écarté seulement s'il en est un exactement
    expect(types('Paul DOMINGO')).toEqual([['name', 'Paul DOMINGO']]);
  });
  it('faux noms : mot courant ou sigle d’outil de développement (« Any JSX », « Using ESM »)', () => {
    for (const t of [
      ...['Any JSX', 'Using ESM', 'Using TSX', 'Avec MDX', 'Virtual JSX', 'Rendu SSR'],
      ...[
        'All FILES',
        'New RELEASE',
        'The GUIDE',
        'Le GUIDE',
        'La LISTE',
        'Les PAGES',
        'Ces PAGES',
        'Your ACCOUNT',
      ],
    ])
      expect(types(t), t).toEqual([]);
    // Le mot courant n'écarte que lui : le nom qui suit reste repéré
    expect(types('Using ESM, par Camille DURAND')).toEqual([['name', 'Camille DURAND']]);
    expect(types('Any JSX Marie DUPONT')).toEqual([['name', 'Marie DUPONT']]);
    // Libellé explicite : la valeur reste un nom, même si son premier mot est courant
    expect(plausibleValue('name', 'Any Dupont')).toBe(true);
  });
  it('vrais noms (fictifs) : tous repérés, en entier, composés et accents compris', () => {
    for (const n of [
      ...[
        'Marie DUPONT',
        'Jean MARTIN',
        'Paul DOMINGO',
        'Minh LE',
        'My TRAN',
        'An NGUYEN',
        'Will SMITH',
        'Can YILMAZ',
      ],
      ...['Jean-Pierre LE GOFF', 'Anne-Laure DE LA TOUR', 'Lucie MARTIN-PETIT', 'Marie-Anne-Lise ROY'],
      ...[
        'Élodie LEFÈVRE',
        'Marie ANDRÉ',
        'Noël GARÇON',
        'Éric ÇELIK',
        'François MÜLLER',
        'Hélène BENOÎT-ROY',
      ],
      ...['Zoé D’ALMEIDA', "Paul O'BRIEN", 'Aïcha BEN-SAÏD', 'Ömer ŞAHIN'],
    ])
      for (const [avant, apres] of [
        ['', ''],
        ['Suivi par ', ', le lundi'],
        ['(', ')'],
      ])
        expect(types(`${avant}${n}${apres}`), n).toEqual([['name', n]]);
  });
  it('nom : Prénom + NOM', () => {
    expect(types('Suivi par Camille DURAND')).toEqual([['name', 'Camille DURAND']]);
    expect(types('Tableau de bord')).toEqual([]);
  });
  it('libellés et autocomplete', () => {
    expect(labelType('Prénom')).toBe('name');
    expect(labelType('N° de sécurité sociale')).toBe('nir');
    expect(labelType('Date de naissance')).toBe('birthdate');
    expect(labelType('Identifiant')).toBe('identifier');
    expect(labelType('IBAN')).toBe('iban');
    expect(labelType('Statut')).toBe(null);
    expect(autocompleteType('family-name')).toBe('name');
    expect(autocompleteType('cc-number')).toBe('zone');
    expect(autocompleteType('off')).toBe(null);
    expect(inlineLabelValue('Nom : DURAND')).toEqual({ type: 'name', start: 6, end: 12 });
    expect(inlineLabelValue('Statut : actif')).toBe(null);
  });
  it('extrait masqué : jamais la valeur en clair', () => {
    expect(maskExcerpt('phone', '06 12 34 56 78')).toBe('06 •• •• •• ••');
    expect(maskExcerpt('email', 'camille@exemple.example')).toBe('c••••@••••.example');
    expect(maskExcerpt('name', 'Camille DURAND')).not.toContain('amille');
  });
});
