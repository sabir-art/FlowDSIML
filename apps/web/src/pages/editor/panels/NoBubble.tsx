import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquarePlus } from 'lucide-react';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { mapPoint, type Layout } from '../format/format';
import { Section } from '../../../components/inspector/Inspector';

/** Clic de la capture (pixels de la fenêtre capturée), dans le cadre actuel ; inconnu : le centre. */
export function bubblePlace(step: Pick<StepRow, 'element_meta' | 'original'>): { x: number; y: number } {
  const m = step.element_meta as {
    click?: { x?: unknown; y?: unknown } | null;
    viewport?: { w?: unknown; h?: unknown } | null;
  } | null;
  const [x, y, w, h] = [m?.click?.x, m?.click?.y, m?.viewport?.w, m?.viewport?.h].map(Number) as [
    number,
    number,
    number,
    number,
  ];
  const at = { x: x / w, y: y / h };
  if (!(at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= 1)) return { x: 0.5, y: 0.5 };
  const layout = (step.original as { layout?: Layout } | null)?.layout;
  return layout ? mapPoint(at, layout) : at;
}

/** Le champ arrive au rendu suivant, parfois plus tard sur une machine chargée : attendu 2 s au plus. */
function focusField(id: string, until = Date.now() + 2000) {
  requestAnimationFrame(() => {
    const el = document.getElementById(id);
    if (el) el.focus();
    else if (Date.now() < until) focusField(id, until);
  });
}

/** ED-03 : étape sans bulle. La section « Bulle » reste en tête du panneau, avec l'action qui en ajoute une. */
export function NoBubble({ editor, step }: { editor: DemoEditor; step: StepRow }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (busy) return;
    setBusy(true);
    const at = bubblePlace(step);
    const made = await editor.addHotspot(step.id, at.x, at.y, '');
    setBusy(false);
    // Le bouton laisse la place au champ de la bulle, qui prend le focus
    if (made) focusField(`bubble-${made.id.slice(0, 8)}-title`);
  };
  return (
    <Section title={t('editor.bubble.title')}>
      <p className="st-nobubble">{t('editor.noBubble.body')}</p>
      <button
        type="button"
        id="st-add-bubble"
        className="fd-btn st-nobubble__add"
        aria-disabled={busy || undefined}
        onClick={() => void add()}
      >
        <MessageSquarePlus aria-hidden="true" />
        {t('editor.noBubble.add')}
      </button>
    </Section>
  );
}
