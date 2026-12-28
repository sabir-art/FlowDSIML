import { describe, expect, it } from 'vitest';
import { elides, spaceNameFrom } from './workspaceName';

describe('N-06 : nom proposé pour l’espace', () => {
  it.each([
    ['camille@acme.example', 'Acme'],
    ['camille@ACME.example', 'Acme'],
    ['camille@acme-formation.example', 'Acme Formation'],
    ['camille@crm.acme.example', 'Acme'],
    ['prenom.fictif@acme.co.uk', 'Acme'],
    ['prenom.fictif@mail.acme.asso.fr', 'Acme'],
    ['prenom.fictif@co.uk', 'Co'],
    ['prenom.fictif@gmail.com', ''],
    ['prenom.fictif@laposte.net', ''],
    ['camille@a.example', ''],
    ['camille@42.example', ''],
    ['camille@xn--caf-dma.example', ''],
    ['camille', ''],
    [undefined, ''],
  ])('%s → « %s »', (email, name) => expect(spaceNameFrom(email)).toBe(name));
});

describe('« Espace de … » ou « Espace d’… »', () => {
  it.each(['Alice', 'Élodie', 'émile', ' Inès', 'Œdipe', 'Yves', 'Yvonne'])('%s : élidé', (n) =>
    expect(elides(n)).toBe(true),
  );
  it.each(['Camille', 'Yann', 'Yasmine', 'Hugo', 'Y', ''])('%s : « de »', (n) =>
    expect(elides(n)).toBe(false),
  );
});
