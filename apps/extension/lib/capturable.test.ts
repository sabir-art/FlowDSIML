import { describe, expect, it } from 'vitest';
import { canCapture } from './capturable';

describe('canCapture : adresses connues d’avance comme impossibles à capturer', () => {
  it('accepte une page web ordinaire', () => {
    expect(canCapture('https://crm.acme.example/clients?id=3')).toBe(true);
    expect(canCapture('http://localhost:54400/page')).toBe(true);
    // « pdf » ailleurs que dans l'extension du chemin : page ordinaire
    expect(canCapture('https://acme.example/pdf/liste')).toBe(true);
    expect(canCapture('https://acme.example/rapport?format=.pdf')).toBe(true);
  });

  it('refuse les pages internes du navigateur', () => {
    for (const u of [
      'chrome://version/',
      'chrome://extensions',
      'edge://settings',
      'about:blank',
      'view-source:https://acme.example/',
      'chrome-extension://abcdefghijklmnop/popup.html',
      'file:///home/camille/notes.html',
      'devtools://devtools/bundled/inspector.html',
    ])
      expect(canCapture(u), u).toBe(false);
  });

  it('refuse la boutique d’extensions de Chrome', () => {
    expect(canCapture('https://chromewebstore.google.com/detail/abc')).toBe(false);
    expect(canCapture('https://chrome.google.com/webstore/category/extensions')).toBe(false);
    // Le reste de chrome.google.com n'est pas la boutique
    expect(canCapture('https://chrome.google.com/intl/fr/chrome/')).toBe(true);
  });

  it('refuse un document PDF (lecteur de Chrome)', () => {
    expect(canCapture('https://acme.example/docs/guide.pdf')).toBe(false);
    expect(canCapture('https://acme.example/docs/GUIDE.PDF?page=2#p2')).toBe(false);
  });

  it('refuse une adresse vide ou illisible', () => {
    expect(canCapture('')).toBe(false);
    expect(canCapture(null)).toBe(false);
    expect(canCapture(undefined)).toBe(false);
    expect(canCapture('pas une adresse')).toBe(false);
  });
});
