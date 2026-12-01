import { describe, expect, it } from 'vitest';
import { mentionModelLabel } from './modelMention';

const models = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet' },
  { id: 'claude-opus-5-5', label: 'Claude Opus' },
];

describe('mention du modèle dans une réponse de l’assistant', () => {
  it('Auto : « Auto », jamais le modèle choisi en coulisse', () => {
    expect(mentionModelLabel('auto', models, 'Auto')).toBe('Auto');
  });
  it('modèle choisi : son nom dans la Console, même si le serveur s’est replié sur un autre', () => {
    expect(mentionModelLabel('claude-opus-5-5', models, 'Auto')).toBe('Claude Opus');
  });
  it('modèle inconnu du menu : rien (ni identifiant technique, ni fournisseur)', () => {
    expect(mentionModelLabel('gpt-x', models, 'Auto')).toBe('');
  });
});
