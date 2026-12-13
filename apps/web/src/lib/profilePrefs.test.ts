import { describe, expect, it } from 'vitest';
import { prefsJson, readPrefs } from './profilePrefs';

describe('AGENT-01 §6.4 : préférences du profil', () => {
  it('lit la largeur et le choix « Modèle et effort »', () => {
    expect(
      readPrefs({ assistantWidth: 480, assistantChoice: { model: 'claude-opus-5-5', effort: 'deep' } }),
    ).toEqual({ assistantWidth: 480, assistantChoice: { model: 'claude-opus-5-5', effort: 'deep' } });
    expect(readPrefs({ assistantChoice: { model: 'auto', effort: 'fast' } })).toEqual({
      assistantChoice: { model: 'auto', effort: 'fast' },
    });
  });
  it('ignore ce qui est hors bornes ou d’un autre type', () => {
    expect(readPrefs({ assistantWidth: 600 })).toEqual({});
    expect(readPrefs({ assistantWidth: 300 })).toEqual({});
    expect(readPrefs({ assistantWidth: 400.5 })).toEqual({});
    expect(readPrefs({ assistantChoice: { model: 'auto', effort: 'max' } })).toEqual({});
    expect(readPrefs({ assistantChoice: { model: '<b>', effort: 'fast' } })).toEqual({});
    expect(readPrefs(null)).toEqual({});
    expect(readPrefs([])).toEqual({});
    expect(readPrefs('x')).toEqual({});
  });
  it('EXT-CARD-01 §5 : date de fermeture de la carte, ISO seulement, gardée à l’écriture', () => {
    const at = '2026-12-13T00:05:00.000Z';
    expect(readPrefs({ extensionCardDismissedAt: at })).toEqual({ extensionCardDismissedAt: at });
    expect(readPrefs({ extensionCardDismissedAt: 'hier' })).toEqual({});
    expect(readPrefs({ extensionCardDismissedAt: true })).toEqual({});
    expect(prefsJson({ assistantWidth: 400, extensionCardDismissedAt: at })).toEqual({
      assistantWidth: 400,
      extensionCardDismissedAt: at,
    });
  });
});
