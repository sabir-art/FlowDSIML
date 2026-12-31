/**
 * Refus d'envoi joués par le serveur (passage « tout va mal », docs/ux/specs/extension-echecs.md) : ce que le
 * serveur répond, et ce que l'écran de vérification doit dire. Les réponses sont posées par le test sur les
 * requêtes du navigateur (aucune donnée réelle). Commun à e2e/envoi-refus.e2e.cjs et au banc d'images
 * e2e/banc/echecs-captures.cjs.
 */
const json = (route, status, body) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  });
const ecrit = (route) => ['POST', 'PUT', 'PATCH'].includes(route.request().method());

/** Les refus : ce que répond le serveur, et ce que l'écran doit dire. */
const REFUS = [
  {
    nom: 'session expirée',
    pose: async (ctx) => {
      await ctx.route('**/rest/v1/**', (r) => json(r, 401, { code: 'PGRST301', message: 'JWT expired' }));
      await ctx.route('**/storage/v1/**', (r) =>
        json(r, 400, { statusCode: '403', error: 'Unauthorized', message: 'jwt expired' }),
      );
      await ctx.route('**/functions/v1/**', (r) => json(r, 401, { code: 401, message: 'Invalid JWT' }));
      await ctx.route('**/auth/v1/user**', (r) => json(r, 401, { code: 401, msg: 'invalid JWT' }));
    },
    dit: /Votre session a expiré\. Vos captures restent dans ce navigateur\s: reconnectez-vous, puis reprenez l’envoi\./,
    session: true,
  },
  {
    nom: 'droits retirés ou espace supprimé',
    pose: async (ctx) => {
      await ctx.route('**/rest/v1/demos**', (r) =>
        ecrit(r)
          ? json(r, 403, {
              code: '42501',
              message: 'new row violates row-level security policy for table "demos"',
            })
          : r.continue(),
      );
    },
    dit: /Vous ne pouvez plus créer de démo dans l’espace «\sAcme\s»\. Rien n’a été envoyé.*Demandez l’accès à un administrateur de l’espace, puis renvoyez\./,
  },
  {
    nom: 'limite d’étapes de l’offre',
    pose: async (ctx) => {
      const refus = { code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' };
      await ctx.route('**/rest/v1/steps**', (r) => (ecrit(r) ? json(r, 400, refus) : r.continue()));
    },
    dit: /Limite d’étapes par démo atteinte\. Retirez des étapes, puis renvoyez\s:/,
    // Revue du 31/12 (X3-01) : en captures d'écran, l'envoi attend qu'une étape soit retirée
    retirer: true,
  },
  {
    nom: 'envoi trop lourd',
    pose: async (ctx) => {
      await ctx.route('**/storage/v1/object/**', (r) =>
        ecrit(r)
          ? json(r, 413, {
              statusCode: '413',
              error: 'Payload too large',
              message: 'The object exceeded the maximum allowed size',
            })
          : r.continue(),
      );
      await ctx.route('**/functions/v1/html-ingest**', (r) => json(r, 413, { error: 'TOO_BIG' }));
    },
    dit: /trop lourde pour être envoyée/,
    // Captures d'écran : l'étape est nommée (D5), un bouton y mène, et la retirer lève le refus
    etape:
      /^L’étape 1 est trop lourde pour être envoyée( \([\d,]+\sMo\))?\. Retirez-la, puis renvoyez\s: les autres étapes restent dans ce navigateur\./,
  },
  {
    nom: 'panne du serveur',
    pose: async (ctx) => {
      await ctx.route('**/rest/v1/**', (r) =>
        ecrit(r) ? json(r, 500, { message: 'Internal Server Error' }) : r.continue(),
      );
      await ctx.route('**/functions/v1/**', (r) => r.fulfill({ status: 500, body: 'Internal Server Error' }));
    },
    dit: /L’envoi a échoué\. Vos captures restent dans ce navigateur\s: réessayez dans un instant\./,
    reessayer: true,
  },
];

module.exports = { REFUS };
