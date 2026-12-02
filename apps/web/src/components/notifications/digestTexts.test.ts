import { describe, expect, it } from 'vitest';
import fr from '../../locales/fr.json';
import { FR } from '../../../../../supabase/functions/notify-email/texts';

/**
 * E-mails P2 : la fonction notify-email garde une copie des textes ; elle doit rester celle de l'app, avec
 * U+00A0 à la place de U+202F (règle des espaces du 02/12 : un e-mail n'a que des espaces insécables U+00A0).
 */
describe('textes du résumé par e-mail', () => {
  it('identiques à fr.json, espaces fines remplacées par U+00A0', () => {
    for (const [path, text] of Object.entries(FR)) {
      const value = path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], fr);
      expect(typeof value, path).toBe('string');
      expect(String(value).replace(/\u202f/g, '\u00a0'), path).toBe(text);
    }
  });
  it('aucune espace fine U+202F dans un e-mail', () => {
    expect(
      Object.entries(FR)
        .filter(([, v]) => v.includes('\u202f'))
        .map(([k]) => k),
    ).toEqual([]);
  });
});
