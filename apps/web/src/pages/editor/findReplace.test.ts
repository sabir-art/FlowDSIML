import { describe, expect, it } from 'vitest';
import { findAll, findIn, replaceIn, snippet, varKeysFor, type TextField } from './findReplace';

const o = { caseSensitive: false, wholeWord: false, scope: 'all' as const };

describe('rechercher et remplacer (L12-04)', () => {
  it('trouve sans tenir compte de la casse, ou en la respectant', () => {
    expect(findIn('Rapport et rapport', 'rapport', o)).toHaveLength(2);
    expect(findIn('Rapport et rapport', 'rapport', { ...o, caseSensitive: true })).toEqual([[11, 18]]);
  });
  it('mot entier, accents compris', () => {
    expect(findIn('rapports, rapport, éditer', 'rapport', { ...o, wholeWord: true })).toEqual([[10, 17]]);
    expect(findIn('créer', 'cré', { ...o, wholeWord: true })).toEqual([]);
  });
  it('ne touche jamais aux variables', () => {
    const text = 'Bonjour {{first_name}}, votre first_name';
    expect(findIn(text, 'first_name', o)).toEqual([[30, 40]]);
    expect(replaceIn(text, 'first_name', 'prénom', o)).toBe('Bonjour {{first_name}}, votre prénom');
  });
  it('portée : bulles seulement', () => {
    const fields: TextField[] = [
      { table: 'hotspots', id: 'h', field: 'body', kind: 'bubble', stepIndex: 0, text: 'rapport' },
      { table: 'steps', id: 's', field: 'title', kind: 'title', stepIndex: 0, text: 'rapport' },
    ];
    expect(findAll(fields, 'rapport', { ...o, scope: 'bubbles' })).toHaveLength(1);
    expect(findAll(fields, 'rapport', o)).toHaveLength(2);
  });
  it('L46 : une variable se trouve par son nom ou sa clé, entière, sans être remplacée', () => {
    const cat = [
      { key: 'first_name', label: 'Prénom du visiteur' },
      { key: 'company', label: 'Nom de l’entreprise' },
    ];
    expect(varKeysFor('prénom', cat)).toEqual(['first_name']);
    expect(varKeysFor('{{company}}', cat)).toEqual(['company']);
    expect(varKeysFor('company', cat)).toEqual(['company']);
    expect(varKeysFor('x', cat)).toEqual([]);
    const f: TextField = {
      table: 'steps',
      id: 's',
      field: 'body',
      kind: 'bubble',
      stepIndex: 0,
      text: 'Bonjour {{first_name|vous}}, bienvenue',
    };
    const m = findAll([f], 'prénom', o, varKeysFor('prénom', cat));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ start: 8, end: 27, isVar: true });
    expect(replaceIn(f.text, 'prénom', 'X', o)).toBe(f.text);
  });
  it('L46 : un extrait ne coupe jamais une variable', () => {
    const text = 'Une longue introduction avant {{company}} puis la suite du texte ici';
    const sn = snippet(text, 51, 55, 15);
    expect(sn.before).toContain('{{company}}');
    expect(`${sn.before}${sn.hit}${sn.after}`).not.toMatch(/\{\{[^}]*$|^[^{]*\}\}/);
  });
});
