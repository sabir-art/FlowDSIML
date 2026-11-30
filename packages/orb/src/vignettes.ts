import medallion from './vignettes/orbe-b.png';
import aura from './vignettes/orbe-c.png';
import pearl from './vignettes/orbe-d.png';
import type { OrbLookName } from './states';

/**
 * Vignettes fixes de 18 px (PNG en @2x, sans canvas) pour les listes et le Profil : un rendu du moteur
 * intégré par affichage, état Arrêt, sur fond transparent.
 */
export const ORB_VIGNETTES: Record<OrbLookName, string> = { medallion, aura, pearl };
