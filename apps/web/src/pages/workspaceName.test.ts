import { describe, expect, it } from 'vitest';
import { spaceNameFrom } from './workspaceName';

describe('N-06 : nom proposé pour l’espace', () => {
  it.each([
    ['camille@acme.example', 'Acme'],
    ['camille@ACME.example', 'Acme'],
    ['camille@acme-formation.example', 'Acme Formation'],
    ['camille@crm.acme.example', 'Acme'],
    ['camille@acme.co.uk', 'Acme'],
    ['camille@mail.acme.asso.fr', 'Acme'],
    ['camille@co.uk', 'Co'],
    ['camille@gmail.com', ''],
    ['camille@laposte.net', ''],
    ['camille@a.example', ''],
    ['camille@42.example', ''],
    ['camille@xn--caf-dma.example', ''],
    ['camille', ''],
    [undefined, ''],
  ])('%s → « %s »', (email, name) => expect(spaceNameFrom(email)).toBe(name));
});
