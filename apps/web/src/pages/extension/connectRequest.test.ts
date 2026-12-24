import { describe, expect, it } from 'vitest';
import { outcomeOf, outcomeOfRefusal, readRequest } from './connectRequest';

const EXT = 'abcdefghijklmnopabcdefghijklmnop';
const N = '0123456789abcdef0123456789abcdef';
const q = (s: string) => new URLSearchParams(s);

describe('demande de connexion de l’extension', () => {
  it('lit la demande quand l’extension est celle de la construction', () => {
    expect(readRequest(q(`n=${N}&ext=${EXT}`), EXT)).toBe(N);
  });
  it('refuse une demande incomplète, mal formée ou d’une autre extension', () => {
    for (const s of [
      '',
      `n=${N}`,
      `ext=${EXT}`,
      `n=${N.toUpperCase()}&ext=${EXT}`,
      `n=${N}0&ext=${EXT}`,
      `n=${N}&ext=ponmlkjihgfedcbaponmlkjihgfedcba`,
    ])
      expect(readRequest(q(s), EXT), s).toBeNull();
  });
  it('refuse tout si la construction ne connaît pas l’extension', () => {
    expect(readRequest(q(`n=${N}&ext=`), '')).toBeNull();
  });
  it('réponse de l’extension', () => {
    expect(outcomeOf(null, 'ask')).toBe('absent');
    expect(outcomeOf({ ok: true }, 'ask')).toBe('ask');
    expect(outcomeOf({ ok: true }, 'done')).toBe('done');
    for (const e of ['expired', 'no-request', 'nonce'])
      expect(outcomeOf({ ok: false, error: e }, 'ask')).toBe('expired');
    for (const e of ['origin', 'schema']) expect(outcomeOf({ ok: false, error: e }, 'ask')).toBe('invalid');
    expect(outcomeOf({ ok: false, error: 'code' }, 'done')).toBe('failed');
    expect(outcomeOf({ ok: false }, 'done')).toBe('failed');
  });
  it('refus du serveur', () => {
    expect(outcomeOfRefusal('LINK_PENDING')).toBe('pending');
    expect(outcomeOfRefusal('RATE_LIMIT')).toBe('limit');
    expect(outcomeOfRefusal('VISITOR')).toBe('visitor');
    expect(outcomeOfRefusal('SERVER')).toBe('failed');
    expect(outcomeOfRefusal(undefined)).toBe('failed');
  });
});
