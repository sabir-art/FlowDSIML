import { asCrop } from '@flowdsiml/player-core';
import { checkAddHotspot, whereOf, type Rect } from './agentHotspotTarget';
import type { EditResult, EditSnapshot, PreviewLine } from './agentEdits';

/**
 * AGENT-01 · `add_hotspot` (spec agent-01-outils-reportes.md §1) : une bulle posée sur un élément désigné, jamais à
 * une position devinée. La carte dit « Sur : … », le texte de la bulle, et montre une vignette de l'étape avec la bulle
 * et l'élément entouré ; l'éditeur crée la bulle après « Appliquer ». Testé par agentAddHotspot.test.ts.
 */
export const ADD_HOTSPOT_TOOLS: ReadonlySet<string> = new Set(['add_hotspot']);

/** Page HTML : la bulle suit l'élément par son sélecteur ; la boîte vide n'est qu'un secours, jamais une position. */
const NO_RECT: Rect = { x: 0, y: 0, w: 0, h: 0 };

export function planAddHotspot(input: Record<string, unknown>, snap: EditSnapshot): EditResult {
  const r = checkAddHotspot(input, snap.steps);
  if (!r.ok) return { ok: false, code: r.code };
  const step = snap.steps[r.n - 1]!;
  const rect = r.target.kind === 'rect' ? r.target.rect : NO_RECT;
  const n = snap.hotspots.filter((h) => h.step_id === step.id).length + 1;
  // « Sur : « Exporter » » (page HTML) ; capture image (spec agent-01-elements §1) : l'élément cliqué a son libellé
  // propre, un élément relevé est dit avec son rôle (« |el|button|Exporter »), puis sa position en mots
  const on =
    r.target.kind === 'rect'
      ? r.target.id === 'clicked'
        ? '|clicked'
        : `|el|${r.target.role ?? 'other'}|${r.target.label}`
      : r.target.label || r.target.sel;
  const preview: PreviewLine[] = [
    { field: 'spotOn', kind: 'setting', before: '', after: on, step: r.n, bubble: n },
  ];
  if (r.target.kind === 'rect') {
    const w = whereOf(rect);
    preview.push({
      field: 'spotWhere',
      kind: 'setting',
      before: '',
      after: `${w.v}|${w.h}`,
      step: r.n,
      bubble: n,
    });
  }
  const text = r.body || r.title;
  if (text) preview.push({ field: 'spotText', kind: 'text', before: '', after: text, step: r.n, bubble: n });
  return {
    ok: true,
    edit: {
      tool: 'add_hotspot',
      step: r.n,
      part: 'bubble',
      bubble: n,
      count: 1,
      changes: [],
      preview,
      struct: {
        op: 'add_hotspot',
        stepId: step.id,
        rect,
        sel: r.target.kind === 'sel' ? r.target.sel : null,
        title: r.title,
        body: r.body,
      },
      // Vignette de la carte : la capture de l'étape, la bulle à sa place et l'élément entouré (si sa boîte est connue)
      spot: {
        image: step.image_path ?? null,
        rect: r.target.kind === 'rect' ? rect : null,
        crop: asCrop((step.options as { crop?: unknown } | null)?.crop),
        size:
          step.image_width && step.image_height
            ? { width: step.image_width, height: step.image_height }
            : null,
      },
    },
  };
}
