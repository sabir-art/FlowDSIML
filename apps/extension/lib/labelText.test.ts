// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { altText, clickKind, labelText, linkLabel, shownText } from './labelText';

const el = (html: string) => {
  document.body.innerHTML = html;
  return document.body.firstElementChild!;
};

describe('labelText : nom de l’élément cliqué', () => {
  it('bouton écrit en <input> : son libellé (lot 14, bouton « Login » d’un vrai site)', () => {
    expect(labelText(el('<input type="submit" value="Login">'))).toBe('Login');
    expect(labelText(el('<input type="button" value="Ajouter au panier">'))).toBe('Ajouter au panier');
    expect(labelText(el('<input type="reset" value="Effacer">'))).toBe('Effacer');
  });
  it('champ de saisie : jamais ce qu’on y a tapé', () => {
    for (const type of ['text', 'password', 'email', 'search', 'tel']) {
      const input = el(`<input type="${type}">`) as HTMLInputElement;
      input.value = 'camille@exemple.example';
      expect(labelText(input)).toBe('');
    }
  });
});

describe('clickKind : genre de l’élément cliqué (lot 15, P4)', () => {
  it('bouton, lien, champ, icône seule, autre', () => {
    expect(clickKind(el('<button><svg></svg></button>'))).toBe('button');
    expect(clickKind(el('<button><svg id="i"></svg></button>').firstElementChild!)).toBe('button');
    expect(clickKind(el('<a href="/x"><img src="a.png"></a>'))).toBe('link');
    expect(clickKind(el('<input type="text">'))).toBe('field');
    expect(clickKind(el('<input type="submit" value="">'))).toBe('button');
    expect(clickKind(el('<textarea></textarea>'))).toBe('field');
    expect(clickKind(el('<svg><path></path></svg>').firstElementChild!)).toBe('icon');
    expect(clickKind(el('<img src="a.png">'))).toBe('icon');
    expect(clickKind(el('<div>Texte</div>'))).toBeUndefined();
  });
  it('altText : celui de l’image contenue quand l’élément n’en a pas', () => {
    expect(altText(el('<button><img src="a.png" alt="Imprimer"></button>'))).toBe('Imprimer');
    expect(altText(el('<button>Texte</button>'))).toBeNull();
  });
});

describe('linkLabel : libellé d’un lien relevé dans la copie (constat P8 du lot 15)', () => {
  it('icône svg titrée + texte : le texte seul, pas « GitHub GitHub »', () => {
    const a = el('<a href="https://github.com"><svg><title>GitHub</title><path></path></svg> GitHub</a>');
    expect(a.textContent!.replace(/\s+/g, ' ').trim()).toBe('GitHub GitHub');
    expect(shownText(a)).toBe('GitHub');
    expect(linkLabel(a)).toBe('GitHub');
  });
  it('icône seule : nom accessible, title, titre du svg, puis texte alternatif de l’image', () => {
    expect(linkLabel(el('<a href="/x" aria-label="Compte X"><svg><title>X</title></svg></a>'))).toBe(
      'Compte X',
    );
    expect(linkLabel(el('<a href="/x" title="Voir sur X"><svg><title>X</title></svg></a>'))).toBe(
      'Voir sur X',
    );
    expect(linkLabel(el('<a href="/x"><svg><title>X</title><desc>Logo</desc></svg></a>'))).toBe('X');
    expect(linkLabel(el('<a href="/x"><img src="a.png" alt="Accueil"></a>'))).toBe('Accueil');
    expect(linkLabel(el('<a href="/x"><svg></svg></a>'))).toBe('');
  });
  it('texte ordinaire : inchangé, sur une ligne', () => {
    expect(linkLabel(el('<a href="/x">Conditions\n  générales</a>'))).toBe('Conditions générales');
  });
});
