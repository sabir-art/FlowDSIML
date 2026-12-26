/**
 * Joue `job` sur chaque élément, `limit` à la fois au plus. Au premier échec, aucun nouvel élément ne démarre ; ceux
 * déjà partis finissent, puis l'erreur est rendue : rien ne continue en arrière-plan après le retour.
 */
export async function inParallel<T>(
  items: readonly T[],
  limit: number,
  job: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  let failed: { error: unknown } | null = null;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++]!;
      try {
        await job(item);
      } catch (error) {
        failed ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failed) throw (failed as { error: unknown }).error;
}
