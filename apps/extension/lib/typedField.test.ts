// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { clickedLabel, fieldName, textField, typedInfo, typedValue } from './typedField';

const field = (html: string) => {
  document.body.innerHTML = html;
  return document.body.querySelector('[data-t]')!;
};

describe('r080 : saisie dans un champ', () => {
  it('reconnaît les champs de texte, pas les cases ni les boutons', () => {
    expect(textField(field('<input data-t type="search">'))).not.toBeNull();
    expect(textField(field('<textarea data-t></textarea>'))).not.toBeNull();
    expect(textField(field('<div contenteditable="true"><p data-t>x</p></div>'))).not.toBeNull();
    expect(textField(field('<input data-t type="checkbox">'))).toBeNull();
    expect(textField(field('<button data-t>Envoyer</button>'))).toBeNull();
  });

  it('nomme le champ par son libellé, jamais par ce qu’on y a tapé', () => {
    const t = field('<textarea data-t aria-label="Rechercher"></textarea>') as HTMLTextAreaElement;
    t.value = 'song';
    expect(fieldName(t)).toBe('Rechercher');
    const u = field('<label for="q">Recherche</label><input data-t id="q">') as HTMLInputElement;
    expect(fieldName(u)).toBe('Recherche');
  });

  it('montre la valeur tapée, sauf mot de passe ou donnée personnelle', () => {
    const s = field('<input data-t type="search" placeholder="Rechercher">') as HTMLInputElement;
    s.value = 'song';
    expect(typedValue(s)).toBe('song');
    const p = field('<input data-t type="password">') as HTMLInputElement;
    p.value = 'secret';
    expect(typedValue(p)).toBe('');
    const m = field('<input data-t type="email" autocomplete="email">') as HTMLInputElement;
    m.value = 'camille.durand@acme.example';
    expect(typedValue(m)).toBe('');
    // Banc « formulaire » : champ dans son libellé « Nom »
    const n = field('<form><label>Nom <input data-t name="nom" id="nom"></label></form>') as HTMLInputElement;
    n.value = 'Camille Durand';
    expect(fieldName(n)).toBe('Nom');
    expect(typedValue(n)).toBe('');
    const q = field('<input data-t type="search">') as HTMLInputElement;
    q.value = 'camille.durand@acme.example';
    expect(typedValue(q)).toBe('');
  });

  it('genre de la saisie cachée, recherche sans nom', () => {
    const p = field('<label>Mot de passe <input data-t type="password"></label>') as HTMLInputElement;
    p.value = 'secret';
    expect(typedInfo(p)).toEqual({ typed: '', kind: 'password' });
    const m = field(
      '<input data-t type="email" autocomplete="email" aria-label="E-mail">',
    ) as HTMLInputElement;
    m.value = 'camille@acme.example';
    expect(typedInfo(m)).toEqual({ typed: '', kind: 'email' });
    const n = field('<label>Nom <input data-t></label>') as HTMLInputElement;
    n.value = 'Camille Durand';
    expect(typedInfo(n)).toEqual({ typed: '', kind: 'name' });
    const s = field('<input data-t type="search">') as HTMLInputElement;
    s.value = 'song';
    expect(typedInfo(s)).toEqual({ typed: 'song', kind: 'search' });
    const r = field('<input data-t type="search" aria-label="Rechercher">') as HTMLInputElement;
    r.value = 'song';
    expect(typedInfo(r)).toEqual({ typed: 'song' });
  });
});

describe('clickedLabel : nom d’un élément cliqué (captures et vidéo)', () => {
  it('champ de texte au libellé séparé : le libellé, jamais la saisie (lot 15, champ Material UI)', () => {
    document.body.innerHTML =
      '<label for="u">Username</label><div><input id="u" type="text" value="demo"></div>';
    expect(clickedLabel(document.getElementById('u')!)).toBe('Username');
  });
  it('lien de menu replié en icônes : le nom porté par son icône (lot 18, vrai CRM)', () => {
    document.body.innerHTML =
      '<a id="m" href="#Account"><span title="Accounts"><span class="icone"></span></span><span style="display:none">Accounts</span></a>';
    expect(clickedLabel(document.getElementById('m')!)).toBe('Accounts');
  });
  it('symbole seul ou identifiant technique : pas un nom, on prend le titre s’il existe (lot 18)', () => {
    document.body.innerHTML =
      '<button id="a">▼</button><button id="b" title="Trier">▼</button><span id="c" tabindex="0">2ea63b97-f355-30e0-b36d-94775f8876e9</span>';
    expect(clickedLabel(document.getElementById('a')!)).toBe('');
    expect(clickedLabel(document.getElementById('b')!)).toBe('Trier');
    expect(clickedLabel(document.getElementById('c')!)).toBe('');
  });
  it('cellule « flèche puis texte » : la ligne qui nomme, pas la flèche (lot 18, vrai tableur)', () => {
    document.body.innerHTML = '<div id="d" tabindex="0">▼\nLaptop stand</div>';
    expect(clickedLabel(document.getElementById('d')!)).toBe('Laptop stand');
  });
  it('bouton : son texte, comme avant', () => {
    document.body.innerHTML = '<button id="b">Sign in</button>';
    expect(clickedLabel(document.getElementById('b')!)).toBe('Sign in');
  });
});
