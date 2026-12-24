import { describe, expect, it } from 'vitest';
import { externalOrigin, fromExtensionPage } from './sender';

const ID = 'abcdefghijklmnopabcdefghijklmnop';
describe('fromExtensionPage', () => {
  it('popup et écrans de l’extension : oui', () => {
    expect(fromExtensionPage({ id: ID, url: `chrome-extension://${ID}/popup.html` }, ID)).toBe(true);
    expect(fromExtensionPage({ id: ID, url: `chrome-extension://${ID}/review.html?x=1` }, ID)).toBe(true);
  });
  it('script de contenu (adresse d’une page web), autre extension, expéditeur absent : non', () => {
    expect(fromExtensionPage({ id: ID, url: 'https://site.example/page' }, ID)).toBe(false);
    expect(fromExtensionPage({ id: 'x'.repeat(32), url: `chrome-extension://${ID}/popup.html` }, ID)).toBe(
      false,
    );
    expect(fromExtensionPage({ id: ID, url: `chrome-extension://${ID}.evil.example/` }, ID)).toBe(false);
    expect(fromExtensionPage({ id: ID }, ID)).toBe(false);
    expect(fromExtensionPage(undefined, ID)).toBe(false);
  });
});

describe('lot 23 : origine d’un message venu d’une page (canal de l’app)', () => {
  it('seule l’origine donnée par Chrome compte ; l’adresse de l’onglet ne sert jamais de repli', () => {
    expect(
      externalOrigin({ origin: 'https://app.acme.example', url: 'https://app.acme.example/#/demos' }),
    ).toBe('https://app.acme.example');
    expect(externalOrigin({ url: 'https://app.acme.example/#/demos' })).toBeUndefined();
    expect(externalOrigin({ origin: '', url: 'https://app.acme.example/' })).toBeUndefined();
    expect(externalOrigin(undefined)).toBeUndefined();
  });
});
