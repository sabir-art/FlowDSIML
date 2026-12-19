import { describe, expect, it } from 'vitest';
import { popupError } from './popupErrors';
import { strings } from './i18n';

/** Un texte affiché ne garde aucun mot technique anglais. */
const french = (t: string) => !/\b(the|not|cannot|failed|error|invalid|extension has|permission)\b/i.test(t);

describe('popupError (D5 : jamais un message technique tel quel)', () => {
  it('reconnaît les erreurs de connexion du serveur', () => {
    expect(popupError('Invalid login credentials', 'login').text).toBe(strings.badCredentials);
    expect(popupError('Email not confirmed', 'login').text).toBe(strings.errEmailUnconfirmed);
    expect(popupError('Request rate limit reached', 'login').text).toBe(strings.errTooMany);
  });

  it('réseau coupé : titre et phrase', () => {
    const e = popupError('TypeError: Failed to fetch', 'load');
    expect(e).toEqual({ title: strings.errNetworkTitle, text: strings.errNetworkText });
  });

  it('session expirée, y compris le message du service', () => {
    expect(popupError('Non connecté', 'start').text).toBe(strings.errSession);
    expect(popupError('JWT expired', 'capture').text).toBe(strings.errSession);
    expect(popupError('Invalid Refresh Token: Refresh Token Not Found', 'load').text).toBe(
      strings.errSession,
    );
  });

  it('page que Chrome refuse : même bandeau que « page impossible à capturer »', () => {
    const e = popupError(
      'Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.',
      'start',
    );
    expect(e).toEqual({ title: strings.errPageTitle, text: strings.errPageText, retry: true });
    expect(popupError('Cannot access a chrome:// URL', 'start').title).toBe(strings.errPageTitle);
    expect(popupError('No tab with id: 12.', 'capture').title).toBe(strings.errPageTitle);
  });

  it('garde les messages de l’extension, déjà en français', () => {
    expect(popupError(strings.micBlocked, 'start').text).toBe(strings.micBlocked);
    expect(popupError('Format mobile : pas encore disponible dans cette version.', 'start').text).toBe(
      'Format mobile : pas encore disponible dans cette version.',
    );
  });

  it('message inconnu : une phrase française selon le moment, jamais le texte brut', () => {
    const raw = 'Unexpected token < in JSON at position 0';
    expect(popupError(raw, 'login').text).toBe(strings.errLogin);
    expect(popupError(raw, 'load').text).toBe(strings.errLoad);
    expect(popupError(raw, 'start').text).toBe(strings.errStart);
    expect(popupError(raw, 'capture').text).toBe(strings.errCapture);
    for (const m of ['login', 'load', 'start', 'capture'] as const) {
      const e = popupError(raw, m);
      expect(french(`${e.title ?? ''} ${e.text}`)).toBe(true);
    }
  });
});
