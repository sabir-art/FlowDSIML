import { describe, expect, it } from 'vitest';
import {
  CONNECT_TTL,
  checkConnect,
  checkProbe,
  connectUrl,
  isConnect,
  isFresh,
  newNonce,
} from './appConnect';

const APP = 'https://app.exemple.example';
const nonce = 'a'.repeat(32);
// Valeur fictive, composée ici pour ne pas ressembler à une clé
const code = 'code-fictif-'.padEnd(36, 'a');
const pending = { nonce, at: 1_000_000 };
const msg = { type: 'fd:connect', v: 1, nonce, code };
const probe = { type: 'fd:connect-check', v: 1, nonce };
const now = pending.at + 60_000;

describe('demande de connexion', () => {
  it('nonce de 128 bits, différent à chaque tirage', () => {
    const a = newNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newNonce()).not.toBe(a);
  });
  it('adresse de la page de l’app : le nonce et l’identifiant de l’extension, aucun jeton', () => {
    expect(connectUrl(`${APP}/`, nonce, 'abcdefghijklmnop')).toBe(
      `${APP}/#/extension/connexion?n=${nonce}&ext=abcdefghijklmnop`,
    );
  });
  it('isConnect reconnaît les deux messages du parcours, rien d’autre', () => {
    expect(isConnect(msg)).toBe(true);
    expect(isConnect(probe)).toBe(true);
    expect(isConnect({ type: 'fd:sandbox-attach' })).toBe(false);
    expect(isConnect(null)).toBe(false);
  });
  it('isFresh : 5 minutes, bornes comprises, jamais une date du futur', () => {
    expect(isFresh(pending, pending.at + CONNECT_TTL)).toBe(true);
    expect(isFresh(pending, pending.at + CONNECT_TTL + 1)).toBe(false);
    expect(isFresh(pending, pending.at - 1)).toBe(false);
    expect(isFresh(undefined, now)).toBe(false);
  });
});

describe('checkConnect : chaque refus', () => {
  it('message valide : accepté', () => {
    expect(checkConnect(msg, APP, APP, pending, now)).toEqual({ ok: true, code });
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
      { type: 'fd:connect', v: 1, nonce, code: 1 },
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
  });
  it('mauvais nonce', () => {
    for (const n of ['b'.repeat(32), 'a'.repeat(31)])
      expect(checkConnect({ ...msg, nonce: n }, APP, APP, pending, now)).toEqual({
        ok: false,
        error: 'nonce',
      });
  });
  it('code mal formé (adresse, espace, trop court)', () => {
    for (const bad of ['https://x.example/?t=1', 'abc def ghi jkl mno pqr', 'court'])
      expect(checkConnect({ ...msg, code: bad }, APP, APP, pending, now)).toEqual({
        ok: false,
        error: 'code',
      });
  });
});

describe('checkProbe : contrôle sans effet', () => {
  it('demande valable : oui ; mêmes refus que la connexion', () => {
    expect(checkProbe(probe, APP, APP, pending, now)).toEqual({ ok: true });
    expect(checkProbe(probe, 'https://ailleurs.example', APP, pending, now)).toEqual({
      ok: false,
      error: 'origin',
    });
    expect(checkProbe({ ...probe, code }, APP, APP, pending, now)).toEqual({ ok: false, error: 'schema' });
    expect(checkProbe(probe, APP, APP, undefined, now)).toEqual({ ok: false, error: 'no-request' });
    expect(checkProbe(probe, APP, APP, pending, pending.at + CONNECT_TTL + 1)).toEqual({
      ok: false,
      error: 'expired',
    });
    expect(checkProbe({ ...probe, nonce: 'b'.repeat(32) }, APP, APP, pending, now)).toEqual({
      ok: false,
      error: 'nonce',
    });
  });
});
