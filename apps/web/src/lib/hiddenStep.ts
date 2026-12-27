/** P2-3 : étape masquée (`steps.options.hidden`), gardée dans l'éditeur et jamais publiée. */
export const hiddenStep = (options: unknown): boolean =>
  (options as { hidden?: unknown } | null | undefined)?.hidden === true;
