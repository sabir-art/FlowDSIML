// « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md, voie B) : route de la fonction
// extension-connect, sans accès réseau direct (dépendances injectées, testée par route_test.ts).
// La personne connectée à l'app reçoit un code de connexion à usage unique, pour elle seulement : l'app le donne à
// l'extension, qui l'échange contre sa propre session. Aucun e-mail n'est envoyé.
//  * La personne et son adresse viennent du jeton vérifié par Auth, jamais de la requête : le corps doit être vide
//    (ou {}). Un corps qui contient quoi que ce soit, une adresse par exemple, est refusé avant tout le reste.
//  * 5 codes par heure et par personne (extension_connect_reserve).
//  * Rien n'est écrit dans les journaux : ni code, ni jeton, ni adresse, ni message d'erreur d'Auth.

export interface Caller {
  id: string;
  email: string | null;
  /** Compte visiteur (accès à une démo par e-mail) : aucun espace, pas d'extension. */
  visitor: boolean;
}
export interface Deps {
  /** Personne du jeton, vérifiée par Auth ; null si le jeton est refusé. */
  userOf(jwt: string): Promise<Caller | null>;
  /** Prend une place parmi les 5 de l'heure ; null si la base ne répond pas. */
  reserve(userId: string): Promise<boolean | null>;
  /** Code à usage unique pour cette adresse, et le compte qu'il ouvre ; null en cas d'échec. */
  createCode(email: string): Promise<{ code: string; userId: string } | null>;
}
export interface Result {
  status: number;
  body: { code: string } | { error: 'BAD_REQUEST' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'RATE_LIMIT' | 'SERVER' };
}

const refuse = (status: number, error: Extract<Result['body'], { error: unknown }>['error']): Result => ({
  status,
  body: { error },
});

/** Corps vide ou {} seulement. */
export function emptyBody(text: string): boolean {
  if (!text.trim()) return true;
  try {
    const b: unknown = JSON.parse(text);
    return !!b && typeof b === 'object' && !Array.isArray(b) && Object.keys(b).length === 0;
  } catch {
    return false;
  }
}

export async function connectRoute(body: string, authorization: string | null, deps: Deps): Promise<Result> {
  if (!emptyBody(body)) return refuse(400, 'BAD_REQUEST');
  const jwt = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1];
  const user = jwt ? await deps.userOf(jwt) : null;
  if (!user) return refuse(401, 'UNAUTHORIZED');
  if (user.visitor || !user.email) return refuse(403, 'FORBIDDEN');
  const place = await deps.reserve(user.id);
  if (place === null) return refuse(500, 'SERVER');
  if (!place) return refuse(429, 'RATE_LIMIT');
  const made = await deps.createCode(user.email);
  // Le code doit ouvrir le compte appelant, et lui seul (adresse changée entre-temps, par exemple)
  if (!made?.code || made.userId !== user.id) return refuse(500, 'SERVER');
  return { status: 200, body: { code: made.code } };
}
