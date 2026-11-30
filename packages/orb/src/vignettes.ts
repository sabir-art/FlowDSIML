import medallion from './vignettes/orbe-b.png';
import aura from './vignettes/orbe-c.png';
import pearl from './vignettes/orbe-d.png';
import type { OrbLookName } from './states';

/**
 * Vignettes fixes (PNG, sans canvas) pour les listes et le Profil : un rendu du moteur intégré par
 * affichage, état Arrêt, sur fond transparent. Bitmap de 96 px (@3x) affiché à 32 px : globe de 18 px et
 * tout son halo, éteint avant le bord (bordure entièrement transparente). À afficher avec la classe
 * `fd-orb-vignette` (orb.css) : la marge négative garde l'encombrement d'une icône de 18 px.
 */
export const ORB_VIGNETTES: Record<OrbLookName, string> = { medallion, aura, pearl };
