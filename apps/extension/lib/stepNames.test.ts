import { describe, expect, it } from 'vitest';
import { addressName, cleanTitles, distinctNames, sentenceCase } from './stepNames';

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

  it('règle 3 (0.4.31) : même titre sur toutes les routes, la fin de l’adresse distingue la page', () => {
    expect(
      distinctNames([
        { name: 'Explorer', url: 'https://social.exemple.test/explore' },
        { name: 'Explorer', url: 'https://social.exemple.test/explore/tags' },
        { name: 'Explorer', url: 'https://social.exemple.test/docs/getting-started.html?x=1#haut' },
        // Identifiant, adresse sans chemin, segment déjà pris : le numéro reste le dernier recours
        { name: 'Explorer', url: 'https://social.exemple.test/messages/117857453819514065' },
        { name: 'Explorer', url: 'https://social.exemple.test/' },
        { name: 'Explorer', url: 'https://social.exemple.test/autre/tags' },
      ]),
    ).toEqual(['Explorer', 'Tags', 'Getting started', 'Explorer (2)', 'Explorer (3)', 'Explorer (4)']);
  });

  it('règle 2 avant la règle 3 : le libellé du clic l’emporte sur la fin de l’adresse', () => {
    expect(
      distinctNames([
        { name: 'Explorer', clickLabel: 'Hashtags', url: 'https://social.exemple.test/explore' },
        { name: 'Explorer', url: 'https://social.exemple.test/explore/tags' },
      ]),
    ).toEqual(['Explorer', 'Hashtags']);
  });

  it('fin de l’adresse : lisible, jamais un identifiant', () => {
    expect(addressName('https://x.test/docs/examples')).toBe('Examples');
    expect(addressName('https://x.test/guide/mise_en-route/')).toBe('Mise en route');
    expect(addressName('https://x.test/p/%C3%A9quipe')).toBe('Équipe');
    expect(addressName('https://x.test/item/a81f3c9d')).toBe('');
    expect(addressName('https://x.test/')).toBe('');
    expect(addressName(undefined)).toBe('');
  });
});
