/**
 * CR-01 : après la pose d'un hotspot à la souris, on écrit la consigne aussitôt. Le focus va au titre de sa bulle dès que le
 * panneau est là. D'ici là (réponse du serveur), les lettres tapées n'ouvrent pas d'outil : elles sont gardées, puis écrites.
 */
const TITLE_ID = 'hs-title';
/** Panneau jamais affiché : on rend le clavier. */
const GIVE_UP_MS = 5000;

const isField = (el: Element | null) =>
  !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable);

/** `placed` : résultat de la pose (faux : refusée, rien ne change). */
export async function writeTitleAfter(placed: Promise<boolean>) {
  let typed = '';
  const keep = (e: KeyboardEvent) => {
    if (isField(document.activeElement) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    typed += e.key;
  };
  addEventListener('keydown', keep, true);
  try {
    if (!(await placed)) return;
    const end = Date.now() + GIVE_UP_MS;
    let title = document.getElementById(TITLE_ID);
    while (!title && Date.now() < end) {
      await new Promise((r) => requestAnimationFrame(r));
      title = document.getElementById(TITLE_ID);
    }
    // Un autre champ choisi entre-temps garde le focus
    if (!title || isField(document.activeElement)) return;
    title.focus();
    if (typed) document.execCommand('insertText', false, typed);
  } finally {
    removeEventListener('keydown', keep, true);
  }
}

/** Échap dans ce titre : retour au hotspot, sur l'écran (le champ riche a déjà arrêté la touche, sans rien en faire). */
export function backToHotspot(e: React.KeyboardEvent, hotspotId: string) {
  if (e.key !== 'Escape' || (e.target as HTMLElement).id !== TITLE_ID) return;
  const spot = document.querySelector<HTMLElement>(`[data-hotspot="${hotspotId}"]`);
  if (!spot) return;
  e.preventDefault();
  e.stopPropagation();
  spot.focus();
}

/**
 * « Ajouter une bulle » (panneau Étape) : le titre de la nouvelle bulle prend le focus à son affichage. C'est le champ qui le prend, et
 * non une attente au-dehors : en développement, React affiche un composant deux fois de suite, et le focus posé entre les deux était
 * perdu.
 */
let added: string | null = null;
const titleOf = (hotspotId: string) => document.getElementById(`bubble-${hotspotId.slice(0, 8)}-title`);

/** Demande faite dès que la bulle est créée ; abandonnée si son champ n'est pas affiché dans les 2 s. */
export function focusAddedBubble(hotspotId: string) {
  added = hotspotId;
  // Champ déjà là : son affichage est passé
  titleOf(hotspotId)?.focus();
  setTimeout(() => added === hotspotId && (added = null), 2000);
}
/** À l'affichage de la section « Bulle ». La demande sert une fois (le second affichage suit dans la même tâche). */
export function takeAddedBubble(hotspotId: string) {
  if (added !== hotspotId) return;
  titleOf(hotspotId)?.focus();
  setTimeout(() => added === hotspotId && (added = null), 0);
}
