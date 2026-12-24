import { describe, expect, it } from 'vitest';
import { clipVarText, parseVarText, serializeVarText, varSource } from './varText';

const roundTrip = (s: string) => serializeVarText(parseVarText(s));

describe('L46 : texte stocké ⇄ éditeur riche', () => {
  it('aller-retour identique sur les textes existants', () => {
    for (const s of [
      '',
      'Bonjour',
      'Bienvenue {{first_name}} !',
      'Bonjour {{ first_name | vous }}, voici **Pipeline**.',
      'Cliquez sur *Enregistrer* puis [l’aide](https://aide.example/x?y=1).',
      'Ligne 1\nLigne 2\n\nLigne 4',
      '**{{company}}** et *{{first_name|vous}}*',
      '5 * 3 = 15 et un astérisque seul *',
      '[Voir **le guide**](https://guide.example)',
      'Accolades {{ invalides }} et {{Majuscule}}',
    ])
      expect(roundTrip(s)).toBe(s);
  });
  it('variable : pastille avec clé et repli', () => {
    const d = parseVarText('Bonjour {{first_name|vous}}');
    expect(d.content[0]!.content![1]).toMatchObject({
      type: 'variable',
      attrs: { key: 'first_name', fallback: 'vous' },
    });
  });
  it('repli modifié : écrit sous la forme {{clé|repli}}', () => {
    expect(varSource({ key: 'first_name', fallback: 'à vous', raw: '{{first_name}}' })).toBe(
      '{{first_name|à vous}}',
    );
    expect(varSource({ key: 'company', fallback: null })).toBe('{{company}}');
  });
  it('texte littéral : seules les variables sont reconnues, l’aller-retour est identique', () => {
    const src = 'a *b* **c** [d](https://exemple.example) {{company}}';
    const d = parseVarText(src, true);
    expect(d.content[0]!.content!.map((n) => n.type)).toEqual(['text', 'variable']);
    expect(serializeVarText(d)).toBe(src);
  });
  it('limite de longueur : une variable n’est jamais coupée en deux', () => {
    expect(clipVarText('abc {{company}}', 200)).toBe('abc {{company}}');
    expect(clipVarText('abc {{company}} suite', 10)).toBe('abc ');
    expect(clipVarText('abc {{company}} suite', 17)).toBe('abc {{company}} s');
    expect(clipVarText('abcdef {{ libre', 10)).toBe('abcdef {{ ');
  });
});
