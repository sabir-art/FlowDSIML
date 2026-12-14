import { describe, expect, it, vi } from 'vitest';
import i18n from '../i18n';

// D5 (12/12) : l'interface n'offre plus l'anglais ; en.json reste (facultatif) et se vérifie ici en le chargeant
async function setLocale(lng: 'fr' | 'en') {
  if (lng === 'en')
    i18n.addResourceBundle('en', 'translation', (await import('../locales/en.json')).default, true, true);
  await i18n.changeLanguage(lng);
}
import { ShownError, errorMessage } from './errors';

describe('errorMessage', () => {
  it('ShownError : le texte déjà traduit est affiché tel quel ; une erreur ordinaire reste masquée (ERR-01 §1.7)', async () => {
    await i18n.changeLanguage('fr');
    expect(errorMessage(i18n.t, new ShownError('Ce fichier ne convient pas comme logo du centre.'))).toBe(
      'Ce fichier ne convient pas comme logo du centre.',
    );
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(errorMessage(i18n.t, new Error('texte brut du serveur'))).toBe(i18n.t('errors.generic'));
    spy.mockRestore();
  });
  it('traduit les codes RPC connus', async () => {
    await i18n.changeLanguage('fr');
    expect(errorMessage(i18n.t, { message: 'PLAN_LIMIT:members' })).toContain('Limite de membres');
    expect(errorMessage(i18n.t, new Error('Invalid login credentials'))).toBe(
      'E-mail ou mot de passe incorrect. Vérifiez vos informations et réessayez.',
    );
  });
  it('erreur inconnue (ERR-01 §1.7) : message de secours sans le texte brut, qui ne va qu’à la console', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = { message: 'internal server error' };
    await i18n.changeLanguage('fr');
    expect(errorMessage(i18n.t, err)).toBe('L’action n’a pas pu aboutir. Réessayez dans un instant.');
    await setLocale('en');
    expect(errorMessage(i18n.t, err)).toBe('The action couldn’t be completed. Try again in a moment.');
    await setLocale('fr');
    expect(log).toHaveBeenCalledWith(err);
    log.mockRestore();
  });
  describe('mot de passe refusé par Supabase Auth', () => {
    const SETS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789';
    const msg = async (err: unknown, password?: string) => {
      await i18n.changeLanguage('fr');
      return errorMessage(i18n.t, err, password === undefined ? undefined : { password });
    };
    it('même mot de passe que l’actuel : ce n’est pas un mot de passe trop faible', async () => {
      // Cas du client (23/11) : 14 caractères valides, mais identiques à l'actuel
      const text = 'Choisissez un mot de passe différent de l’actuel.';
      expect(await msg({ code: 'same_password', message: 'x' })).toBe(text);
      expect(await msg({ message: 'New password should be different from the old password.' })).toBe(text);
    });
    it('trop court : la longueur donnée par le serveur, sinon celle de la politique', async () => {
      expect(await msg({ message: 'Password should be at least 10 characters.' })).toBe(
        'Utilisez au moins 10\u00a0caractères.',
      );
      expect(await msg({ code: 'weak_password', message: 'x', reasons: ['length'] })).toBe(
        'Utilisez au moins 8\u00a0caractères.',
      );
      expect(await msg({ code: 'weak_password', message: 'x', weak_password: { reasons: ['length'] } })).toBe(
        'Utilisez au moins 8\u00a0caractères.',
      );
    });
    it('caractères exigés : les catégories citées par le serveur', async () => {
      expect(await msg({ message: `Password should contain at least one character of each: ${SETS}.` })).toBe(
        'Ajoutez au moins une lettre et un chiffre.',
      );
      expect(
        await msg({
          message:
            'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789, !@#$%^&*()_+-=[]{};\':"|<>?,./`~.',
        }),
      ).toBe(
        'Ajoutez au moins une minuscule, une majuscule, un chiffre et un caractère spécial (par ex. ! ? # @).',
      );
      // Sans détail du serveur : les catégories de la politique de l'app
      expect(await msg({ code: 'weak_password', message: 'x', reasons: ['characters'] })).toBe(
        'Ajoutez au moins une minuscule, une majuscule, un chiffre et un caractère spécial (par ex. ! ? # @).',
      );
      expect(await msg({ code: 'weak_password', message: 'x', reasons: ['characters'] }, 'Acmedemo')).toBe(
        'Ajoutez au moins un chiffre et un caractère spécial (par ex. ! ? # @).',
      );
    });
    it('caractères exigés : seulement ce qui manque au mot de passe saisi', async () => {
      const err = { message: `Password should contain at least one character of each: ${SETS}.` };
      expect(await msg(err, 'motdepassefictif')).toBe('Ajoutez au moins un chiffre.');
      expect(await msg(err, '1234567890')).toBe('Ajoutez au moins une lettre.');
    });
    it('plusieurs règles : une phrase par règle, dans l’ordre', async () => {
      expect(
        await msg(
          {
            code: 'weak_password',
            message: `Password should be at least 8 characters. Password should contain at least one character of each: ${SETS}.`,
            reasons: ['length', 'characters'],
          },
          'abc',
        ),
      ).toBe('Utilisez au moins 8\u00a0caractères. Ajoutez au moins un chiffre.');
    });
    it('mot de passe connu dans des fuites', async () => {
      const text = 'Ce mot de passe est trop courant. Choisissez-en un autre.';
      expect(await msg({ code: 'weak_password', message: 'x', reasons: ['pwned'] })).toBe(text);
      expect(
        await msg({
          message: 'Password is known to be weak and easy to guess, please choose a different one.',
        }),
      ).toBe(text);
    });
    it('refus sans précision : message général, jamais « 8 caractères minimum »', async () => {
      expect(await msg({ code: 'weak_password', message: 'weak' })).toBe(
        'Mot de passe refusé\u00a0: choisissez-en un plus robuste.',
      );
    });
    it('une autre erreur n’est pas prise pour une erreur de mot de passe', async () => {
      expect(await msg(new Error('Invalid login credentials'))).toBe(
        'E-mail ou mot de passe incorrect. Vérifiez vos informations et réessayez.',
      );
    });
  });
  it('a une traduction anglaise', async () => {
    await setLocale('en');
    expect(errorMessage(i18n.t, { message: 'INVITATION_EXPIRED' })).toBe('This invitation has expired.');
  });
  // D5 (12/12) : le français est la référence, l'anglais est facultatif ; aucune clé anglaise sans clé française
  it('aucune clé anglaise orpheline (le français est la référence)', async () => {
    const fr = (await import('../locales/fr.json')).default;
    const en = (await import('../locales/en.json')).default;
    const keys = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    const frKeys = new Set(keys(fr));
    expect(keys(en).filter((k) => !frKeys.has(k))).toEqual([]);
  });
});
