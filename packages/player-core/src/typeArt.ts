/**
 * r108 §1 et r125 : illustration par défaut d'une démo sans vignette ni capture, une par type de contenu. Une seule
 * source pour l'app (Mes démos) et le public (Catalogue de démos), d'après la planche UX propositions/mes-demos-1912.
 *
 * Le dessin (grille 16:10, 160 × 100) n'a aucune couleur en dur : il lit des variables CSS que chaque surface relie à
 * ses jetons, en clair et en sombre (jamais de filtre CSS) :
 * - `--art-bg` : fond de la vignette ; `--art-page` : page ou fenêtre ;
 * - `--art-a` : aplats clairs ; `--art-b` : traits et aplats plus marqués ;
 * - `--art-dark` : cadre de la vidéo ; `--art-line` : flèches du Sandbox ;
 * - `--art-accent` et `--art-on-accent` : le seul accent (primary) et le texte posé dessus.
 * Le SVG est décoratif (aria-hidden) : le type est dit par le badge de la carte.
 */

/** Types de contenu (mêmes valeurs que ContentType de packages/core). */
export type ArtType = 'captures' | 'html' | 'video' | 'sandbox';

const BG = '<rect width="160" height="100" fill="var(--art-bg)"/>';
/** Fenêtre de navigateur commune aux captures et au HTML. */
const WINDOW =
  '<rect x="18" y="14" width="124" height="74" rx="6" fill="var(--art-page)" stroke="var(--art-b)"/>' +
  '<rect x="18" y="14" width="124" height="10" rx="6" fill="var(--art-a)"/>';

const BODIES: Record<ArtType, string> = {
  // Cadre de navigateur, trois blocs de page, anneau de clic et petite bulle d'explication
  captures:
    WINDOW +
    '<circle cx="25" cy="19" r="1.6" fill="var(--art-b)"/><circle cx="30" cy="19" r="1.6" fill="var(--art-b)"/>' +
    '<rect x="26" y="32" width="26" height="48" rx="3" fill="var(--art-a)"/>' +
    '<rect x="58" y="32" width="76" height="12" rx="3" fill="var(--art-a)"/>' +
    '<rect x="58" y="50" width="36" height="10" rx="3" fill="var(--art-b)"/>' +
    '<circle cx="76" cy="55" r="7" fill="none" stroke="var(--art-accent)" stroke-width="2.5"/>' +
    '<rect x="88" y="62" width="48" height="18" rx="4" fill="var(--art-page)" stroke="var(--art-b)"/>' +
    '<rect x="93" y="67" width="30" height="3" rx="1.5" fill="var(--art-b)"/>' +
    '<rect x="93" y="73" width="20" height="3" rx="1.5" fill="var(--art-a)"/>',
  // Même cadre, lignes de texte, bloc sélectionné en pointillés et pastille </>
  html:
    WINDOW +
    '<rect x="28" y="32" width="60" height="5" rx="2.5" fill="var(--art-b)"/>' +
    '<rect x="28" y="42" width="90" height="4" rx="2" fill="var(--art-a)"/>' +
    '<rect x="28" y="50" width="80" height="4" rx="2" fill="var(--art-a)"/>' +
    '<rect x="24" y="60" width="62" height="18" rx="3" fill="none" stroke="var(--art-accent)" stroke-width="1.6" stroke-dasharray="3 2.5"/>' +
    '<rect x="28" y="65" width="40" height="4" rx="2" fill="var(--art-b)"/>' +
    '<rect x="112" y="68" width="24" height="16" rx="8" fill="var(--art-accent)"/>' +
    '<path d="M121 72.5 L117.5 76 L121 79.5 M127 72.5 L130.5 76 L127 79.5 M125.5 71.5 L122.5 80.5" fill="none" stroke="var(--art-on-accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  // Cadre 16:9 foncé, bouton lecture rond, barre de progression
  video:
    '<rect x="22" y="16" width="116" height="66" rx="6" fill="var(--art-dark)"/>' +
    '<circle cx="80" cy="47" r="13" fill="var(--art-accent)"/>' +
    '<path d="M76 40 L87 47 L76 54 Z" fill="var(--art-on-accent)"/>' +
    '<rect x="30" y="74" width="100" height="3" rx="1.5" fill="var(--art-b)"/>' +
    '<rect x="30" y="74" width="38" height="3" rx="1.5" fill="var(--art-accent)"/>',
  // Trois petites pages reliées par des flèches, celle du milieu encadrée
  sandbox:
    '<rect x="14" y="30" width="38" height="40" rx="4" fill="var(--art-page)" stroke="var(--art-b)"/>' +
    '<rect x="61" y="22" width="38" height="40" rx="4" fill="var(--art-page)" stroke="var(--art-accent)" stroke-width="2"/>' +
    '<rect x="108" y="38" width="38" height="40" rx="4" fill="var(--art-page)" stroke="var(--art-b)"/>' +
    '<rect x="19" y="36" width="20" height="4" rx="2" fill="var(--art-b)"/>' +
    '<rect x="66" y="28" width="22" height="4" rx="2" fill="var(--art-b)"/>' +
    '<rect x="113" y="44" width="18" height="4" rx="2" fill="var(--art-b)"/>' +
    '<path d="M52 50 L60 44" stroke="var(--art-line)" stroke-width="1.5"/>' +
    '<path d="M99 44 L107 52" stroke="var(--art-line)" stroke-width="1.5"/>',
};

/** Type inconnu (donnée ancienne) : l'illustration des captures, le type par défaut. */
export function artType(t: string | null | undefined): ArtType {
  return t === 'html' || t === 'video' || t === 'sandbox' ? t : 'captures';
}

/**
 * Balisage SVG complet de l'illustration (texte statique, aucune donnée de l'utilisateur), qui remplit son
 * conteneur en gardant la grille 16:10. `className` : classe de la surface qui relie les variables `--art-*`.
 * `fit` : « slice » recadre pour remplir une vignette proche du 16:10 (Mes démos) ; « meet » montre tout le
 * dessin, centré, dans un bandeau bien plus large (catalogue public) dont le fond prend `--art-bg`.
 */
export function typeArtSvg(type: ArtType, className: string, fit: 'slice' | 'meet' = 'slice'): string {
  return (
    `<svg class="${className}" data-art="${type}" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid ${fit}"` +
    ` aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${BG}${BODIES[type]}</svg>`
  );
}
