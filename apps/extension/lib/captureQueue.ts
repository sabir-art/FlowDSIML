// File d'attente : Chrome limite captureVisibleTab à ~2 appels/seconde.
let chain: Promise<unknown> = Promise.resolve();
let lastCapture = 0;

/**
 * Durée au-delà de laquelle une capture est abandonnée. Sur un vrai site, la page peut changer pendant
 * que Chrome prend l'image (clic sur un lien, page longue) : Chrome ne répond alors jamais, et sans cette
 * limite toutes les captures suivantes attendaient derrière elle, barre masquée, sans rien dire (lot 14).
 */
export const CAPTURE_MAX_MS = 8000;

export function enqueue<T>(fn: () => Promise<T>, maxMs = CAPTURE_MAX_MS): Promise<T> {
  const p = chain.then(async () => {
    const wait = 550 - (Date.now() - lastCapture);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCapture = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => {
      timer = setTimeout(() => no(new Error('CAPTURE_TIMEOUT')), maxMs);
    });
    try {
      return await Promise.race([fn(), late]);
    } finally {
      clearTimeout(timer);
    }
  });
  chain = p.catch(() => undefined);
  return p;
}
