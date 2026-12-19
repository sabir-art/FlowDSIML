/**
 * Délai dépassé au démarrage (r109, constat 9) : la barre peut être posée dans la page sans jamais répondre
 * (script bloqué, page figée). Le service lui pose la question à intervalles réguliers, pendant un temps borné.
 * Sans réponse, le démarrage est annulé comme pour un refus : jamais de capture « en cours » sans barre.
 */

/** Temps laissé à la barre pour répondre, et intervalle entre deux questions. */
export const BAR_ANSWER_MS = 5000;
export const BAR_ASK_EVERY_MS = 250;

/**
 * Vrai dès que `ask` répond vrai ; faux si rien n'est venu en `ms`. `ask` peut échouer (page pas encore prête) :
 * l'échec compte comme « pas de réponse ». Horloge et attente injectables pour les tests.
 */
export async function waitForAnswer(
  ask: () => Promise<unknown>,
  o: {
    ms?: number;
    every?: number;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<boolean> {
  const ms = o.ms ?? BAR_ANSWER_MS;
  const every = o.every ?? BAR_ASK_EVERY_MS;
  const now = o.now ?? (() => Date.now());
  const sleep = o.sleep ?? ((t: number) => new Promise<void>((r) => setTimeout(r, t)));
  const end = now() + ms;
  for (;;) {
    const answered = await ask().then(
      (r) => r === true,
      () => false,
    );
    if (answered) return true;
    if (now() + every > end) return false;
    await sleep(every);
  }
}
