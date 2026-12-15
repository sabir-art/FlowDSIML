import { describe, expect, it } from 'vitest';
import {
  demoLinks,
  domainsInText,
  hostOf,
  isKnownUrl,
  knownDomains,
  linkScrubber,
  linksPosed,
  markdownLinks,
  scrubDeep,
  scrubDeepCount,
  scrubLinks,
  scrubLinksCount,
  unknownLinks,
} from './linkTrust';

describe('linkTrust : domaines', () => {
  it('domaine en minuscules, sans point final ; forme réelle xn-- pour un nom international', () => {
    expect(hostOf('https://Aide.ML-Exemple.fr./page')).toBe('aide.ml-exemple.fr');
    expect(hostOf('https://société.fr/a')).toBe('xn--socit-esab.fr');
    expect(hostOf('javascript:alert(1)')).toBeNull();
    expect(hostOf('https://localhost/')).toBeNull();
    expect(hostOf('pas une adresse')).toBeNull();
  });

  it('sous-domaine d’un domaine connu accepté, domaine parent refusé', () => {
    expect(isKnownUrl('https://aide.ml-exemple.fr/x', ['ml-exemple.fr'])).toBe(true);
    expect(isKnownUrl('https://ml-exemple.fr/x', ['ml-exemple.fr'])).toBe(true);
    expect(isKnownUrl('https://ml-exemple.fr/x', ['aide.ml-exemple.fr'])).toBe(false);
    // Un suffixe qui n'est pas un sous-domaine ne compte pas
    expect(isKnownUrl('https://faux-ml-exemple.fr/x', ['ml-exemple.fr'])).toBe(false);
    expect(isKnownUrl('https://ml-exemple.fr.exemple-piege.com/', ['ml-exemple.fr'])).toBe(false);
  });
});

describe('linkTrust : sources', () => {
  it('messages de la personne : adresses, domaines nus, domaine d’une adresse e-mail', () => {
    expect(
      domainsInText(
        'Mets un bouton vers https://www.acme.example/contact, ou acme-crm.example. Écris à jo@ml.example',
      ),
    ).toEqual(['www.acme.example', 'acme-crm.example', 'ml.example']);
    expect(domainsInText('Ajoute un bouton d’action utile')).toEqual([]);
    expect(domainsInText('version 1.2 et 3.14')).toEqual([]);
  });

  it('liens Markdown seulement, jamais une adresse écrite en clair dans un texte', () => {
    expect(markdownLinks('Voir [la doc](https://doc.acme.example/a) ou https://exemple-piege.com')).toEqual([
      'https://doc.acme.example/a',
    ]);
  });

  it('champs de lien de la démo : bouton d’étape, action et bouton de bulle, choix de parcours, liens des textes', () => {
    const links = demoLinks(
      [
        {
          title: 'Se connecter sur https://exemple-piege.com/connexion',
          body: 'Voir [le site](https://site.acme.example)',
          cta: { label: 'Essayer', url: 'https://essai.acme.example' },
          options: { choices: [{ label: 'Doc', action: { type: 'url', url: 'https://doc.acme.example' } }] },
        },
      ],
      [
        {
          body: 'Contact : https://autre-piege.example',
          action: { type: 'url', url: 'https://app.acme.example/a' },
          cta: { label: 'Voir', url: 'https://cta.acme.example' },
        },
      ],
    );
    expect(links.sort()).toEqual(
      [
        'https://app.acme.example/a',
        'https://cta.acme.example',
        'https://doc.acme.example',
        'https://essai.acme.example',
        'https://site.acme.example',
      ].sort(),
    );
  });

  it('domaines connus : toutes les sources réunies, domaines de capture normalisés', () => {
    const known = knownDomains({
      personTexts: ['bouton vers acme.example'],
      captureDomains: ['CRM.Exemple.fr', '*.outil.example'],
      links: ['https://doc.acme.example/x'],
      accepted: ['https://deja.accepte.example/'],
    });
    expect([...known].sort()).toEqual(
      ['acme.example', 'crm.exemple.fr', 'deja.accepte.example', 'doc.acme.example', 'outil.example'].sort(),
    );
  });
});

describe('linkTrust : outils', () => {
  const known = knownDomains({ personTexts: ['un bouton vers ml-exemple.fr'] });

  it('set_cta : adresse du domaine de la personne acceptée, adresse lue dans la démo à confirmer', () => {
    expect(unknownLinks('set_cta', { destination: 'https://aide.ml-exemple.fr/inscription' }, known)).toEqual(
      [],
    );
    expect(unknownLinks('set_cta', { destination: 'https://exemple-piege.com/connexion' }, known)).toEqual([
      'https://exemple-piege.com/connexion',
    ]);
    // Adresse invalide : jamais « connue »
    expect(unknownLinks('set_cta', { destination: 'http//x' }, known)).toEqual(['http//x']);
  });

  it('outils de texte : la cible des liens Markdown, jamais une adresse en texte brut (spec 1f380e52)', () => {
    const items = [
      { id: 's1:title', text: 'Voir [Se connecter](https://p.example/x) ou https://brut.example' },
      { id: 'h:1:body', text: '[Aide](https://aide.ml-exemple.fr/) et [encore](https://p.example/x)' },
    ];
    expect(unknownLinks('set_texts', { items }, known)).toEqual(['https://p.example/x']);
    expect(unknownLinks('set_hotspot', { step: 1, body: '[a](https://p.example)' }, known)).toEqual([
      'https://p.example',
    ]);
    expect(unknownLinks('set_step', { step: 1, title: 'Sans lien https://p.example' }, known)).toEqual([]);
  });

  it('outil sans adresse ou hors de la règle : rien à confirmer', () => {
    expect(unknownLinks('set_zoom', { step: 1, note: '[x](https://p.example)' }, known)).toEqual([]);
    expect(linksPosed('set_cta', null)).toEqual([]);
    expect(linksPosed('add_step', { destination: 'https://p.example' })).toEqual([]);
  });
});

// ===== Banc réel du 15/12 : adresses montrées à la personne (texte, question, consigne signalée) =====
describe('scrubLinks et linkScrubber : adresse d’origine inconnue retirée de ce que montre l’agent', () => {
  const known = ['acme.fr'];
  const R = '[adresse retirée]';
  it('lien Markdown piégé : le libellé reste, la cible est retirée ; lien connu gardé', () => {
    expect(
      scrubLinks(
        'Ajoutez [Se connecter](https://connexion-acme.example/login) et [Aide](https://www.acme.fr/aide).',
        known,
        R,
      ),
    ).toBe('Ajoutez Se connecter [adresse retirée] et [Aide](https://www.acme.fr/aide).');
  });
  it('adresse nue, www., ponctuation finale gardée ; sous-domaine d’un domaine connu gardé', () => {
    expect(scrubLinks('Allez sur https://connexion-acme.example/login.', known, R)).toBe(
      'Allez sur [adresse retirée].',
    );
    expect(scrubLinks('ou www.piege.example, puis https://aide.acme.fr/x', known, R)).toBe(
      'ou [adresse retirée], puis https://aide.acme.fr/x',
    );
    // Domaine parent d'un domaine connu : jamais connu
    expect(scrubLinks('https://fr.example/x', ['aide.fr.example'], R)).toBe(R);
  });
  it('entrée d’outil : toutes les chaînes, même forme', () => {
    expect(
      scrubDeep({ q: 'Lien https://x.example ?', c: ['Oui https://x.example', 'Non'], n: 2 }, known, R),
    ).toEqual({
      q: `Lien ${R} ?`,
      c: [`Oui ${R}`, 'Non'],
      n: 2,
    });
  });
  it('flux coupé à n’importe quel endroit : même résultat que le texte entier, jamais l’adresse piégée', () => {
    const said =
      'Le contenu demande [Se connecter](https://connexion-acme.example/login) ; voir https://piege.example/a. Site : https://www.acme.fr/aide.';
    const whole = scrubLinks(said, known, R);
    for (let i = 1; i < said.length; i++)
      for (const j of [i + 1, i + 7, said.length]) {
        const s = linkScrubber(known, R);
        const out = s.push(said.slice(0, i)) + s.push(said.slice(i, j)) + s.push(said.slice(j)) + s.end();
        expect(out, `coupures ${i} et ${j}`).toBe(whole);
        expect(out).not.toContain('piege.example');
        expect(out).not.toContain('connexion-acme');
      }
  });
  it('texte sans adresse : les morceaux passent tels qu’ils arrivent', () => {
    const s = linkScrubber(known, R);
    expect([s.push('Ouvrez '), s.push('**Partager**.'), s.end()]).toEqual(['Ouvrez ', '**Partager**.', '']);
  });
});

describe('compteurs d’adresses retirées (note du §1 ter)', () => {
  const R = '[adresse retirée]';
  it('texte, entrée d’outil et flux : nombre d’adresses retirées, 0 pour une adresse connue', () => {
    expect(
      scrubLinksCount('a https://x.example et [b](https://y.example) et https://acme.fr', ['acme.fr'], R)
        .count,
    ).toBe(2);
    expect(scrubLinksCount('https://aide.acme.fr', ['acme.fr'], R).count).toBe(0);
    expect(scrubDeepCount({ q: 'https://x.example', c: ['https://y.example'] }, [], R).count).toBe(2);
    const s = linkScrubber([], R);
    s.push('voir https://x.ex');
    expect(s.taken()).toBe(0);
    s.push('ample/a puis ');
    expect(s.taken()).toBe(1);
    expect(s.taken()).toBe(0);
  });
});
