/**
 * Étape choisie par l'auteur pendant qu'une annulation attend le serveur : elle le reste, à son rang du moment. Sans cela,
 * l'étape rétablie prenait sa place une fois la réponse arrivée.
 */
let seq = 0;
let chosen: string | null = null;

export function noteStepChoice(id: string | undefined) {
  seq++;
  chosen = id ?? null;
}

/** À appeler avant l'annulation ; la fonction rendue donne, après, le rang de l'étape choisie entre-temps, ou null. */
export function watchStepChoice(): (steps: ReadonlyArray<{ id: string }>) => number | null {
  const from = seq;
  return (steps) => {
    const i = seq === from ? -1 : steps.findIndex((s) => s.id === chosen);
    return i < 0 ? null : i;
  };
}
