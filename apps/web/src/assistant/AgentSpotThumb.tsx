/**
 * AGENT-01 · add_hotspot : vignette de l'étape dans la carte (spec agent-01-outils-reportes.md §1), 240 px de large, avec
 * la bulle à sa place et l'élément entouré d'un trait primaire de 2 px. C'est l'aperçu avant « Appliquer » : rien n'est
 * surligné sur le canevas. Sans capture (page HTML), pas de vignette : « Sur : … » dit l'élément.
 */
import { useTranslation } from 'react-i18next';
import { cropImageStyle, type CropRect } from '@flowdsiml/player-core';

export function AgentSpotThumb({
  url,
  rect,
  step,
  crop = null,
  size = null,
  alt,
}: {
  url: string | undefined;
  rect: { x: number; y: number; w: number; h: number } | null;
  step: number;
  /** Recadrage de l'étape : la vignette montre le cadre (la boîte de l'élément y est relative), comme le lecteur. */
  crop?: CropRect | null;
  size?: { width: number; height: number } | null;
  /** Alt qui nomme l'étape, l'élément et sa position (spec agent-01-elements §1) ; sinon l'alt générique. */
  alt?: string;
}) {
  const { t } = useTranslation();
  if (!url) return null;
  const pct = (v: number) => `${v * 100}%`;
  // Proportions du cadre recadré (sans la taille de la capture, l'image entière reste affichée)
  const framed = crop && size ? crop : null;
  return (
    <figure
      className="ai-spot"
      style={
        framed && size ? { aspectRatio: `${size.width * framed.w} / ${size.height * framed.h}` } : undefined
      }
    >
      <img
        src={url}
        alt={alt ?? t('agent.spot.alt', { n: step })}
        style={framed ? cropImageStyle(framed) : undefined}
      />
      {rect && (
        <>
          <span
            className="ai-spot__el"
            aria-hidden="true"
            style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
          />
          <span
            className="ai-spot__dot"
            aria-hidden="true"
            style={{ left: pct(rect.x + rect.w / 2), top: pct(rect.y + rect.h / 2) }}
          />
        </>
      )}
    </figure>
  );
}
