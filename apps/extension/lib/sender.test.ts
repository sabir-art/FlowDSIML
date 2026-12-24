import { describe, expect, it } from 'vitest';
import { fromExtensionPage } from './sender';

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
