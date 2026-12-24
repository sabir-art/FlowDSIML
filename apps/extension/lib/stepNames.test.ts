import { describe, expect, it } from 'vitest';
import { cleanTitles, distinctNames, sentenceCase } from './stepNames';

describe('noms des étapes HTML (spec UX lot 15, P3)', () => {
  it('garde les noms déjà distincts', () => {
    expect(distinctNames([{ name: 'Accueil' }, { name: 'Clients' }])).toEqual(['Accueil', 'Clients']);
  });
  it('règle 1 : retire le nom du site commun à toutes les pages, coupe à 40 caractères', () => {
    expect(cleanTitles(['Clients - Mon CRM', 'Ventes - Mon CRM'])).toEqual(['Clients', 'Ventes']);
    expect(cleanTitles(['Clients | Mon CRM', 'Ventes | Mon CRM'])).toEqual(['Clients', 'Ventes']);
    expect(cleanTitles(['Navs · Bootstrap', 'Modal · Bootstrap'])).toEqual(['Navs', 'Modal']);
    // Pas le même partout, ou une seule page : on ne sait pas ce qui est le nom du site
    expect(cleanTitles(['Clients - Mon CRM', 'Aide'])).toEqual(['Clients - Mon CRM', 'Aide']);
    expect(cleanTitles(['Clients - Mon CRM'])).toEqual(['Clients - Mon CRM']);
    // Un trait d'union dans un mot n'est pas un séparateur
    expect(cleanTitles(['Porte-clés', 'Porte-clés'])).toEqual(['Porte-clés', 'Porte-clés']);
    const long = cleanTitles(['Un titre de page vraiment beaucoup trop long pour le rail'])[0]!;
    expect(long).toBe('Un titre de page vraiment beaucoup trop…');
    expect(long.length).toBeLessThanOrEqual(40);
  });
  it('règle 2 : titre en double, le libellé du clic qui a mené à la page (vrai site d’administration)', () => {
    expect(
      distinctNames([
        { name: 'Posters Galore Administration', clickLabel: 'SIGN IN' },
        { name: 'Posters Galore Administration', clickLabel: 'Posters' },
      ]),
    ).toEqual(['Posters Galore Administration', 'Sign in']);
    expect(sentenceCase('SIGN IN')).toBe('Sign in');
    expect(sentenceCase('Ajouter une vente')).toBe('Ajouter une vente');
    expect(sentenceCase('OK')).toBe('OK');
    expect(sentenceCase('ÉTAPE SUIVANTE')).toBe('Étape suivante');
  });
  it('règle 2 : un libellé de plus de 30 caractères n’est pas un nom', () => {
    expect(
      distinctNames([
        { name: 'Catalogue', clickLabel: 'Un libellé de bouton bien trop long pour un nom' },
        { name: 'Catalogue' },
      ]),
    ).toEqual(['Catalogue', 'Catalogue (2)']);
  });
  it('règle 3 : sinon un numéro ; jamais « · après », jamais deux fois le même nom', () => {
    expect(distinctNames([{ name: 'Catalogue' }, { name: 'Catalogue' }, { name: 'Catalogue' }])).toEqual([
      'Catalogue',
      'Catalogue (2)',
      'Catalogue (3)',
    ]);
    const names = distinctNames([
      { name: 'A', clickLabel: 'x' },
      { name: 'A', clickLabel: 'x' },
      { name: 'A', clickLabel: 'A' },
      { name: 'A' },
    ]);
    expect(names).toEqual(['A', 'x', 'A (2)', 'A (3)']);
    expect(names.join(' ')).not.toContain('après');
  });
});
