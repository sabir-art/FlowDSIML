/**
 * AGENT-01 · add_hotspot : vignette de l'étape dans la carte (spec agent-01-outils-reportes.md §1), 240 px de large, avec
 * la bulle à sa place et l'élément entouré d'un trait primaire de 2 px. C'est l'aperçu avant « Appliquer » : rien n'est
 * surligné sur le canevas. Sans capture (page HTML), pas de vignette : « Sur : … » dit l'élément.
 */
import { useTranslation } from 'react-i18next';

export function AgentSpotThumb({
  url,
  rect,
  step,
}: {
  url: string | undefined;
  rect: { x: number; y: number; w: number; h: number } | null;
  step: number;
}) {
  const { t } = useTranslation();
  if (!url) return null;
  const pct = (v: number) => `${v * 100}%`;
  return (
    <figure className="ai-spot">
      <img src={url} alt={t('agent.spot.alt', { n: step })} />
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
