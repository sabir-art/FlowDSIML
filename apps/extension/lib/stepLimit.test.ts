import { describe, expect, it, vi } from 'vitest';

// Les textes et le calcul seuls : aucun accès à la base ici
vi.mock('./supabase', () => ({ supabase: {} }));
import { limitLeft, limitReached, limitText, stepsOver } from './stepLimit';

describe('limite d’étapes par démo (D4)', () => {
  it('étapes à retirer : rien sans limite connue, le dépassement sinon', () => {
    expect(stepsOver(null, 0, 500)).toBe(0);
    expect(stepsOver(40, 0, 40)).toBe(0);
    expect(stepsOver(40, 0, 52)).toBe(12);
    // Ajout à une démo : ses étapes comptent
    expect(stepsOver(40, 38, 5)).toBe(3);
  });
  it('bandeau avant l’envoi : la limite, le compte, combien retirer', () => {
    expect(limitText(40, 0, 52)).toBe(
      'Votre offre permet 40 étapes par démo, cette capture en a 52. Retirez 12 étapes, puis envoyez. Rien n’est perdu\u00a0: la capture reste dans ce navigateur.',
    );
    expect(limitText(40, 0, 41)).toContain('Retirez 1 étape, puis envoyez.');
    expect(limitText(40, 38, 5)).toContain('avec cette capture, la démo en aurait 43. Retirez 3 étapes');
  });
  it('compteur : accord au singulier', () => {
    expect(limitLeft(3)).toBe('Encore 3 étapes à retirer');
    expect(limitLeft(1)).toBe('Encore 1 étape à retirer');
  });
  it('refus en cours d’envoi : ce qui est dans la démo, ce qui reste', () => {
    expect(limitReached(40, 52)).toBe(
      'Limite d’étapes par démo atteinte\u00a0: 40 étapes sur 52 sont dans la démo. Les 12 autres restent dans ce navigateur.',
    );
    expect(limitReached(1, 3)).toBe(
      'Limite d’étapes par démo atteinte\u00a0: 1 étape sur 3 est dans la démo. Les 2 autres restent dans ce navigateur.',
    );
    expect(limitReached(1, 2)).toBe(
      'Limite d’étapes par démo atteinte\u00a0: 1 étape sur 2 est dans la démo. L’autre reste dans ce navigateur.',
    );
  });
});
