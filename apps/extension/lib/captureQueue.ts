// File d'attente : Chrome refuse plus de 2 appels à captureVisibleTab dans la même seconde.
let chain: Promise<unknown> = Promise.resolve();
/** Heures des deux dernières prises d'image (la plus ancienne d'abord). */
let recent: number[] = [];
/**
 * Fenêtre de la limite, avec une marge : jamais plus de 2 prises d'image en 1,1 s. Deux clics rapprochés sont donc
 * pris tout de suite (un clic suivi d'un clic sur un lien : l'image est faite avant que la page ne change) ; seul
 * le troisième attend.
 */
const WINDOW_MS = 1100;

/**
 * Durée au-delà de laquelle une capture est abandonnée. Sur un vrai site, la page peut changer pendant
 * que Chrome prend l'image (clic sur un lien, page longue) : Chrome ne répond alors jamais, et sans cette
 * limite toutes les captures suivantes attendaient derrière elle, barre masquée, sans rien dire (lot 14).
 */
export const CAPTURE_MAX_MS = 8000;

export function enqueue<T>(fn: () => Promise<T>, maxMs = CAPTURE_MAX_MS): Promise<T> {
  const p = chain.then(async () => {
    const wait = recent.length < 2 ? 0 : WINDOW_MS - (Date.now() - recent[0]!);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    recent = [...recent, Date.now()].slice(-2);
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
