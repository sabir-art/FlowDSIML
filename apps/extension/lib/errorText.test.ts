import { describe, expect, it, vi } from 'vitest';
import { demoGone, errorText, sendFailure, sendRefusal, tooBigStep } from './errorText';
import { strings } from './i18n';

/** Un texte affiché ne garde aucun mot technique anglais. */
const french = (t: string) => !/\b(the|not|cannot|failed|error|invalid|extension has|permission)\b/i.test(t);

describe('errorText (D5 : jamais un message technique tel quel)', () => {
  it('reconnaît les erreurs de connexion du serveur', () => {
    expect(errorText('Invalid login credentials', 'login').text).toBe(strings.badCredentials);
    expect(errorText('Email not confirmed', 'login').text).toBe(strings.errEmailUnconfirmed);
    expect(errorText('Request rate limit reached', 'login').text).toBe(strings.errTooMany);
  });

  it('réseau coupé : titre et phrase', () => {
    const e = errorText('TypeError: Failed to fetch', 'load');
    expect(e).toEqual({ title: strings.errNetworkTitle, text: strings.errNetworkText });
  });

  it('session expirée, y compris le message du service', () => {
    expect(errorText('Non connecté', 'start').text).toBe(strings.errSession);
    expect(errorText('JWT expired', 'capture').text).toBe(strings.errSession);
    expect(errorText('Invalid Refresh Token: Refresh Token Not Found', 'load').text).toBe(strings.errSession);
  });

  it('page que Chrome refuse : même bandeau que « page impossible à capturer »', () => {
    const e = errorText(
      'Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.',
      'start',
    );
    expect(e).toEqual({ title: strings.errPageTitle, text: strings.errPageText, retry: true });
    expect(errorText('Cannot access a chrome:// URL', 'start').title).toBe(strings.errPageTitle);
    expect(errorText('No tab with id: 12.', 'capture').title).toBe(strings.errPageTitle);
  });

  it('garde les messages de l’extension, déjà en français', () => {
    expect(errorText(strings.micBlocked, 'start').text).toBe(strings.micBlocked);
    expect(errorText('Format mobile : pas encore disponible dans cette version.', 'start').text).toBe(
      'Format mobile : pas encore disponible dans cette version.',
    );
  });

  it('message inconnu : une phrase française selon le moment, jamais le texte brut', () => {
    const raw = 'Unexpected token < in JSON at position 0';
    expect(errorText(raw, 'login').text).toBe(strings.errLogin);
    expect(errorText(raw, 'load').text).toBe(strings.errLoad);
    expect(errorText(raw, 'start').text).toBe(strings.errStart);
    expect(errorText(raw, 'capture').text).toBe(strings.errCapture);
    expect(errorText('new row violates row-level security policy', 'send').text).toBe(strings.sendServer);
    for (const m of ['login', 'load', 'start', 'capture', 'send'] as const) {
      const e = errorText(raw, m);
      expect(french(`${e.title ?? ''} ${e.text}`)).toBe(true);
    }
  });
});

describe('recette UX 0.4.3', () => {
  it('adresse non confirmée : le bandeau propose de renvoyer l’e-mail (EXT-043-02)', () => {
    expect(errorText('Email not confirmed', 'login')).toEqual({
      text: strings.errEmailUnconfirmed,
      resend: true,
    });
  });
  it('envoi échoué faute de réseau : les captures sont gardées, on le dit (EXT-043-05)', () => {
    expect(errorText('Failed to fetch', 'send')).toEqual({ text: strings.sendOffline });
    expect(errorText('Failed to fetch', 'login').title).toBe(strings.errNetworkTitle);
    expect(errorText('500 internal', 'send').text).toBe(strings.sendServer);
  });
  it('sendFailure : réseau ou serveur, pour les écrans à une phrase', () => {
    expect(sendFailure(new TypeError('Failed to fetch'), 'serveur')).toBe(strings.sendOffline);
    expect(sendFailure(new Error('boom'), 'serveur')).toBe('serveur');
    // Erreur rendue par un appel à la base : un objet simple, pas une Error
    expect(sendFailure({ message: 'TypeError: Failed to fetch', code: '' }, 'serveur')).toBe(
      strings.sendOffline,
    );
  });
});

describe('demoGone : la démo visée par un ajout a disparu, ou les droits sont retirés', () => {
  it('refus de la base ou du stockage : oui', () => {
    expect(demoGone({ code: '42501', message: 'new row violates row-level security policy' })).toBe(true);
    expect(demoGone({ code: '23503', message: 'violates foreign key constraint' })).toBe(true);
    expect(demoGone({ statusCode: '403', message: 'new row violates row-level security policy' })).toBe(true);
    expect(demoGone({ code: 'P0001', message: 'demo 5555 introuvable' })).toBe(true);
    expect(demoGone(new Error('DEMO_NOT_FOUND'))).toBe(true);
    expect(demoGone(Object.assign(new Error('DEMO_GONE'), { code: 'DEMO_GONE' }))).toBe(true);
  });
  it('coupure de réseau, limite du plan, erreur passagère : non, « Envoyer » reprendra', () => {
    expect(demoGone({ message: 'TypeError: Failed to fetch' })).toBe(false);
    expect(demoGone(new TypeError('Failed to fetch'))).toBe(false);
    expect(demoGone({ code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' })).toBe(false);
    expect(demoGone({ status: 500, message: 'internal' })).toBe(false);
    expect(demoGone(null)).toBe(false);
  });
});

describe('sendFailure : ajout à une démo qui a disparu', () => {
  it('le dit, au lieu de « Réessayez »', () => {
    const gone = Object.assign(new Error('DEMO_GONE'), { code: 'DEMO_GONE' });
    expect(sendFailure(gone, 'serveur', true)).toBe(strings.destGone);
    expect(sendFailure(gone, 'serveur')).toBe('serveur');
    expect(sendFailure(new TypeError('Failed to fetch'), 'serveur', true)).toBe(strings.sendOffline);
  });
});

describe('lot 23 : rien de technique dans la console d’une construction de la boutique', () => {
  it('le message technique n’est pas écrit dans la console (il ne l’est que dans une construction de test)', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(
      errorText('TypeError: Failed to fetch https://api.acme.example/rest/v1/demos', 'start').text,
    ).toBeTruthy();
    expect(debug).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    debug.mockRestore();
    log.mockRestore();
  });
});

describe('sendRefusal : refus du serveur que réessayer ne règle pas', () => {
  it('session expirée : dit où se reconnecter, à la base, au stockage et à la fonction', () => {
    expect(sendRefusal({ code: 'PGRST301', message: 'JWT expired' })).toBe(strings.sendSession);
    expect(sendRefusal({ statusCode: '403', message: 'jwt expired' })).toBe(strings.sendSession);
    expect(sendRefusal(new Error('Non connecté'))).toBe(strings.sendSession);
    expect(errorText('JWT expired', 'send').text).toBe(strings.sendSession);
  });
  it('droits retirés ou espace supprimé', () => {
    const rls = { code: '42501', message: 'new row violates row-level security policy for table "demos"' };
    expect(sendRefusal(rls, 'Acme')).toBe(
      `${strings.sendForbidden.replace('{space}', 'Acme')} ${strings.sendForbiddenAsk}`,
    );
    // Nom de l'espace inconnu sur ce navigateur : « cet espace »
    expect(sendRefusal(new Error('FORBIDDEN'))).toBe(
      `${strings.sendForbiddenUnnamed} ${strings.sendForbiddenAsk}`,
    );
  });
  it('limite d’étapes de l’offre (P0001, comme une démo introuvable : le message tranche)', () => {
    expect(sendRefusal({ code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' })).toBe(strings.sendPlanSteps);
    // Revue du 31/12 (X3-01) : le refus dit quoi faire
    expect(strings.sendPlanSteps).toMatch(
      /^Limite d’étapes par démo atteinte\. Retirez des étapes, puis renvoyez/,
    );
    expect(strings.sendRemoveSteps).toBe('Retirer des étapes');
  });
  it('envoi trop lourd : stockage (413) ou page refusée par le serveur', () => {
    const big = { statusCode: '413', message: 'The object exceeded the maximum allowed size' };
    expect(sendRefusal(big)).toBe(strings.sendTooBig);
    expect(sendRefusal(new Error('TOO_BIG'))).toBe(strings.sendTooBig);
  });
  it('étape trop lourde nommée par l’envoi : son numéro, et son poids quand il est connu (D5)', () => {
    const big = { statusCode: '413', message: 'The object exceeded the maximum allowed size' };
    expect(tooBigStep({ ...big, step: 3, bytes: 12.4 * 1024 * 1024 })).toEqual({
      step: 3,
      text: 'L’étape 3 est trop lourde pour être envoyée (12\u00a0Mo). Retirez-la, puis renvoyez\u00a0: les autres étapes restent dans ce navigateur.',
    });
    expect(tooBigStep({ ...big, step: 1 })?.text).toContain(
      'L’étape 1 est trop lourde pour être envoyée. Retirez-la',
    );
    expect(tooBigStep({ ...big, step: 2, bytes: 4000 })?.text).toContain(
      'L’étape 2 est trop lourde pour être envoyée. Retirez-la',
    );
    // Capture guidée : l'étape ne se retire pas, on la refait
    expect(tooBigStep({ ...big, step: 3 }, true)?.text).toBe(
      'L’étape 3 est trop lourde pour être envoyée. Refaites sa capture\u00a0: les autres étapes restent dans ce navigateur.',
    );
    expect(tooBigStep(big)).toBeNull();
    expect(tooBigStep({ message: 'Internal Server Error', step: 2 })).toBeNull();
  });
  it('coupure de réseau ou panne du serveur : pas un refus, réessayer a un sens', () => {
    expect(sendRefusal(new TypeError('Failed to fetch'))).toBeNull();
    expect(sendRefusal({ message: 'Internal Server Error' })).toBeNull();
    expect(sendFailure({ message: 'Internal Server Error' }, 'serveur')).toBe('serveur');
  });
  it('sendFailure rend la cause du refus, même pour un ajout quand la session a expiré', () => {
    expect(sendFailure({ code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' }, 'serveur')).toBe(
      strings.sendPlanSteps,
    );
    expect(sendFailure({ statusCode: '403', message: 'jwt expired' }, 'serveur', true)).toBe(
      strings.sendSession,
    );
  });
});
