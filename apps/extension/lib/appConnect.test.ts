import { describe, expect, it } from 'vitest';
import { CONNECT_TTL, checkConnect, connectUrl, isConnect, newNonce } from './appConnect';

const APP = 'https://app.exemple.example';
const nonce = 'a'.repeat(64);
// Valeur fictive, composée ici pour ne pas ressembler à une clé
const tokenHash = 'code-fictif-'.padEnd(36, 'a');
const pending = { nonce, at: 1_000_000 };
const msg = { type: 'fd:connect', v: 1, nonce, tokenHash };
const now = pending.at + 60_000;

describe('demande de connexion', () => {
  it('nonce de 256 bits, différent à chaque tirage', () => {
    const a = newNonce();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(newNonce()).not.toBe(a);
  });
  it('adresse de la page de l’app : le nonce, aucun jeton', () => {
    expect(connectUrl(`${APP}/`, nonce)).toBe(`${APP}/#/extension/connexion?n=${nonce}`);
  });
  it('isConnect ne reconnaît que le type', () => {
    expect(isConnect(msg)).toBe(true);
    expect(isConnect({ type: 'fd:sandbox-attach' })).toBe(false);
    expect(isConnect(null)).toBe(false);
  });
});

describe('checkConnect : chaque refus', () => {
  it('message valide : accepté', () => {
    expect(checkConnect(msg, APP, APP, pending, now)).toEqual({ ok: true, tokenHash });
  });
  it('mauvaise origine (autre site, sous-domaine, préfixe, absente)', () => {
    for (const from of [
      'https://ailleurs.example',
      `${APP}.evil.example`,
      'https://x.app.exemple.example',
      undefined,
    ])
      expect(checkConnect(msg, from, APP, pending, now)).toEqual({ ok: false, error: 'origin' });
    expect(checkConnect(msg, APP, null, pending, now)).toEqual({ ok: false, error: 'origin' });
  });
  it('forme du message : champ en trop, en moins, mauvais type', () => {
    for (const bad of [
      { ...msg, email: 'a@b.example' },
      { type: 'fd:connect', v: 1, nonce },
      { ...msg, v: 2 },
      { ...msg, nonce: 1 },
      [msg],
      'x',
    ])
      expect(checkConnect(bad, APP, APP, pending, now)).toEqual({ ok: false, error: 'schema' });
  });
  it('aucune demande en attente (connexion non sollicitée, ou nonce déjà utilisé)', () => {
    expect(checkConnect(msg, APP, APP, undefined, now)).toEqual({ ok: false, error: 'no-request' });
  });
  it('demande expirée (plus de 5 minutes) ou datée du futur', () => {
    expect(checkConnect(msg, APP, APP, pending, pending.at + CONNECT_TTL + 1)).toEqual({
      ok: false,
      error: 'expired',
    });
    expect(checkConnect(msg, APP, APP, pending, pending.at - 1)).toEqual({ ok: false, error: 'expired' });
    expect(checkConnect(msg, APP, APP, pending, pending.at + CONNECT_TTL).ok).toBe(true);
  });
  it('mauvais nonce', () => {
    expect(checkConnect({ ...msg, nonce: 'b'.repeat(64) }, APP, APP, pending, now)).toEqual({
      ok: false,
      error: 'nonce',
    });
    expect(checkConnect({ ...msg, nonce: 'a'.repeat(63) }, APP, APP, pending, now)).toEqual({
      ok: false,
      error: 'nonce',
    });
  });
  it('code mal formé (adresse, espace, trop court)', () => {
    for (const bad of ['https://x.example/?t=1', 'abc def ghi jkl mno pqr', 'court'])
      expect(checkConnect({ ...msg, tokenHash: bad }, APP, APP, pending, now)).toEqual({
        ok: false,
        error: 'token',
      });
  });
});
