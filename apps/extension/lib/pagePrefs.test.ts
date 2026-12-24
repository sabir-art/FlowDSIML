import { describe, expect, it } from 'vitest';
import { PREF_KEYS, asFrameState, parsePref, prefChanges } from './pagePrefs';

describe('pagePrefs : ce qu’une barre dans une page peut demander au service (S7)', () => {
  it('liste fermée : six préférences, aucune clé de session ni de capture', () => {
    expect(PREF_KEYS.sort()).toEqual(
      [
        'fd.appearance',
        'fd.barMin',
        'fd.frameState',
        'fd.htmlKind',
        'fd.sameScreenTold',
        'fd.webcamLook',
      ].sort(),
    );
  });
  it('refuse toute clé hors liste, en lecture comme en écriture', () => {
    for (const key of [
      'sb-localhost-auth-token',
      'fd.review',
      'fd.sendPlan',
      'fd.captureOwner',
      'fd.attach',
      '__proto__',
      'constructor',
    ]) {
      expect(parsePref({ type: 'fd:pref-get', key })).toBeNull();
      expect(parsePref({ type: 'fd:pref-set', key, value: 'x' })).toBeNull();
    }
    expect(parsePref(null)).toBeNull();
    expect(parsePref({ type: 'fd:pref-get' })).toBeNull();
    expect(parsePref({ type: 'fd:pref-get', key: 42 })).toBeNull();
    expect(parsePref({ type: 'fd:pref-delete', key: 'fd.barMin' })).toBeNull();
  });
  it('fd.htmlKind et fd.appearance : lecture seule', () => {
    expect(parsePref({ type: 'fd:pref-get', key: 'fd.htmlKind' })).toEqual({
      type: 'fd:pref-get',
      key: 'fd.htmlKind',
    });
    expect(parsePref({ type: 'fd:pref-set', key: 'fd.htmlKind', value: 'sandbox' })).toBeNull();
    expect(parsePref({ type: 'fd:pref-set', key: 'fd.appearance', value: 'dark' })).toBeNull();
  });
  it('fd.frameState : mode connu, zone faite de quatre nombres, rien d’autre n’est gardé', () => {
    expect(
      parsePref({
        type: 'fd:pref-set',
        key: 'fd.frameState',
        value: { mode: 'zone', zone: { left: 1, top: 2, width: 30, height: 40, evil: '<script>' }, extra: 1 },
      }),
    ).toEqual({
      type: 'fd:pref-set',
      key: 'fd.frameState',
      value: { mode: 'zone', zone: { left: 1, top: 2, width: 30, height: 40 } },
    });
    expect(asFrameState({ mode: 'n’importe quoi', zone: { left: 'a' } })).toEqual({
      mode: 'page',
      zone: null,
    });
    expect(asFrameState({ mode: 'zone', zone: { left: 0, top: 0, width: 0, height: 10 } }).zone).toBeNull();
    expect(asFrameState('texte')).toEqual({ mode: 'page', zone: null });
  });
  it('drapeaux : vrai ou faux seulement', () => {
    expect(parsePref({ type: 'fd:pref-set', key: 'fd.barMin', value: 'oui' })).toMatchObject({
      value: false,
    });
    expect(parsePref({ type: 'fd:pref-set', key: 'fd.sameScreenTold', value: true })).toMatchObject({
      value: true,
    });
  });
  it('fd.webcamLook : position et taille connues, sinon les valeurs par défaut', () => {
    expect(
      parsePref({ type: 'fd:pref-set', key: 'fd.webcamLook', value: { pos: 'tl', size: 'l', x: 1 } }),
    ).toMatchObject({
      value: { pos: 'tl', size: 'l' },
    });
    expect(
      parsePref({ type: 'fd:pref-set', key: 'fd.webcamLook', value: { pos: 'ailleurs' } }),
    ).toMatchObject({
      value: { pos: 'br', size: 'm' },
    });
  });
  it('annonce aux barres : seulement les clés de la liste, jamais la session', () => {
    expect(
      prefChanges({
        'sb-localhost-auth-token': { newValue: 'secret' },
        'fd.review': { newValue: { title: 'x' } },
        'fd.appearance': { newValue: 'dark' },
        'fd.barMin': {},
      }),
    ).toEqual([
      { key: 'fd.appearance', value: 'dark' },
      { key: 'fd.barMin', value: false },
    ]);
  });
});
