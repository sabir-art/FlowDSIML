/**
 * Spec extension-lot15 P8 : libellé d'un lien externe. Quand le lien a un texte visible, le `title` de son icône
 * (ex. `<svg><title>GitHub</title></svg>`) ne s'y ajoute pas : « GitHub », pas « GitHub GitHub ». La capture lit le
 * texte de tout le lien, icône comprise ; les captures déjà faites gardent ce double. À l'affichage, un libellé fait
 * du même texte répété est ramené à une fois ; le reste est gardé tel quel (espaces réduits).
 * Limite connue : un libellé réellement doublé (« Bora Bora ») est aussi ramené à une fois.
 */
export function linkLabel(raw: string | undefined | null): string {
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const words = s.split(' ');
  // Plus petite répétition qui recompose tout le libellé (« A B A B » → « A B »)
  for (let n = 1; n <= words.length / 2; n++) {
    if (words.length % n) continue;
    const unit = words.slice(0, n).join(' ');
    if (Array.from({ length: words.length / n }, () => unit).join(' ') === s) return unit;
  }
  // Texte collé sans espace (« GitHubGitHub ») : moitié égale à l'autre
  const half = s.length / 2;
  if (Number.isInteger(half) && s.slice(0, half) === s.slice(half)) return s.slice(0, half);
  return s;
}
