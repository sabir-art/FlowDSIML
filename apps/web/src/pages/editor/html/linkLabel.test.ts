import { describe, expect, it } from 'vitest';
import { linkLabel } from './linkLabel';

describe('linkLabel (P8 : libellé sans le title de l’icône en double)', () => {
  it('texte visible et title de l’icône identiques : une seule fois', () => {
    expect(linkLabel('GitHub GitHub')).toBe('GitHub');
    expect(linkLabel('  Centre  d’aide Centre d’aide ')).toBe('Centre d’aide');
    expect(linkLabel('GitHubGitHub')).toBe('GitHub');
  });
  it('libellé sans répétition : gardé tel quel', () => {
    expect(linkLabel('GitHub')).toBe('GitHub');
    expect(linkLabel('Voir la documentation')).toBe('Voir la documentation');
    expect(linkLabel('Documentation API')).toBe('Documentation API');
  });
  it('libellé vide : vide (le panneau affiche « Sans titre »)', () => {
    expect(linkLabel('')).toBe('');
    expect(linkLabel(undefined)).toBe('');
    expect(linkLabel('   ')).toBe('');
  });
});
