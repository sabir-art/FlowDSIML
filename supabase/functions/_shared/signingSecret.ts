// Secret de signature des liens d'accès et des clés de comptage du débit (access-email, open-demo, open-center).
// Dette du 10/12 : la clé service_role servait à tout ; une rotation aurait invalidé les liens envoyés.
//  * ACCESS_SIGNING_SECRET absent : on signe et on vérifie avec la clé de service, comme avant (aucun déploiement ne
//    casse l'existant).
//  * ACCESS_SIGNING_SECRET posé : on signe avec lui ; en vérification, la clé de service reste acceptée pendant la
//    transition, jusqu'à ACCESS_SIGNING_LEGACY_UNTIL (date ISO). Sans cette date, elle reste acceptée : le
//    propriétaire la pose à la mise en place (au moins 7 jours, durée de vie d'un lien ; voir deploiement.md).
// Les secrets ne sont jamais journalisés ni renvoyés : seuls des dérivés (SHA-256 puis HMAC) servent.

export interface SigningKeys {
  /** Secret de signature, ou null si aucun n'est disponible (fonction mal configurée). */
  sign: string | null;
  /** Secrets acceptés en vérification, le plus récent d'abord. */
  verify: string[];
}

type Env = (name: string) => string | undefined;
const denoEnv: Env = (name) => Deno.env.get(name);

export function signingKeys(env: Env = denoEnv, now: number = Date.now()): SigningKeys {
  const dedicated = env('ACCESS_SIGNING_SECRET')?.trim() || null;
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY')?.trim() || null;
  if (!dedicated) return { sign: legacy, verify: legacy ? [legacy] : [] };
  const until = Date.parse(env('ACCESS_SIGNING_LEGACY_UNTIL') ?? '');
  const keepLegacy = legacy !== null && legacy !== dedicated && (Number.isNaN(until) || now < until);
  return { sign: dedicated, verify: keepLegacy ? [dedicated, legacy] : [dedicated] };
}
