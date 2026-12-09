import { describe, expect, it } from 'vitest';
import { flagNote, noteOf } from './agentNotes';

describe('notes d’erreur de l’assistant (refus et erreurs §4, §5)', () => {
  it('modèle indisponible : deux boutons si un modèle est choisi, la note générique avec Auto', () => {
    expect(noteOf('UNAVAILABLE', { auto: false })).toEqual({
      icon: 'circle-alert',
      tone: 'danger',
      key: 'UNAVAILABLE',
      actions: ['retry', 'model'],
    });
    expect(noteOf('PROVIDER', { auto: true })).toMatchObject({ key: 'autoFailed', actions: ['retry'] });
  });

  it('réseau, demande expirée, limites : icône, ton et boutons de la spec', () => {
    expect(noteOf('NETWORK', { auto: true })).toMatchObject({
      icon: 'wifi-off',
      tone: 'danger',
      actions: ['retry'],
    });
    expect(noteOf('RUN_TOKEN', { auto: true })).toMatchObject({
      key: 'RUN_EXPIRED',
      icon: 'clock',
      actions: [],
    });
    expect(noteOf('AI_QUOTA_USER', { auto: true })).toMatchObject({ icon: 'gauge', tone: 'attention' });
    expect(noteOf('RUN_ACTIVE', { auto: true })).toMatchObject({ icon: 'clock', tone: 'neutral' });
  });

  it('quota de l’espace : le mois du retour, dans la langue de la personne', () => {
    const now = new Date(2026, 11, 9);
    expect(noteOf('AI_QUOTA_WORKSPACE', { auto: true, now, lang: 'fr' }).params).toEqual({
      month: 'janvier',
    });
    expect(noteOf('AI_QUOTA_WORKSPACE', { auto: true, now, lang: 'en' }).params).toEqual({
      month: 'January',
    });
  });

  it('code inconnu : jamais affiché, note générique', () => {
    expect(noteOf('X_NOUVEAU', { auto: false })).toMatchObject({ key: 'autoFailed', actions: ['retry'] });
  });

  it('consigne ignorée : ton attention, numéro d’étape et citation ; sans étape, la phrase générale', () => {
    expect(flagNote(4, 'publier la démo')).toEqual({
      icon: 'shield-alert',
      tone: 'attention',
      key: 'flagged',
      params: { n: '4', quote: 'publier la démo' },
      actions: [],
    });
    expect(flagNote(null, 'x').key).toBe('flaggedNoStep');
  });
});
