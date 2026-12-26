/**
 * Repère d'envoi d'une vidéo, rangé dans `element_meta.capture` de l'étape (contrat avec l'app) : la version de
 * l'extension et le nombre de masques incrustés dans le fichier. Deux nombres seulement : aucune position,
 * aucune valeur, aucun extrait. Fonction pure, testée.
 */
export interface CaptureMark {
  /** Version du manifeste de l'extension (« 0.4.15 »). */
  ext: string;
  /** Nombre de masques incrustés à l'envoi (0 : aucun). */
  masks: number;
}

const VERSION = /^\d{1,3}(\.\d{1,3}){1,2}$/;

/** Le repère, ou `null` si la version n'a pas la forme attendue (l'étape part alors sans repère). */
export function captureMark(version: string, masks: number): CaptureMark | null {
  if (!VERSION.test(version)) return null;
  return { ext: version, masks: Number.isFinite(masks) ? Math.max(0, Math.floor(masks)) : 0 };
}
