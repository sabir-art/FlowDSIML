import { useEffect, useMemo, useState, type RefObject } from 'react';
import { EyeClosed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { parseFromFrame, type NameSpot, type ToFrame } from '@flowdsiml/player-core';
import { useToast } from '../../../components/Toast';
import { DetectMark, LABELS_SHOWN, focusNextMark } from '../DetectMark';
import { isIgnored, setIgnored, usePageNames } from '../missedNames';
import type { DemoEditor } from '../useDemoEditor';
import type { StepRow } from '../types';
import { upsertOp } from './htmlModel';

/**
 * ED-07 : noms encore lisibles dans le texte d'une page HTML. Contour et étiquette « Nom · Masquer · Ignorer », comme sur une
 * capture (ED-01) ; les deux s'annulent avec Ctrl Z. La page dit où sont les noms (frameNames.ts), rien n'y est ajouté.
 */
export function HtmlDetections({
  editor,
  step,
  frame,
  scale,
  size,
  readOnly,
  onDone,
}: {
  editor: DemoEditor;
  step: StepRow;
  frame: RefObject<HTMLIFrameElement | null>;
  scale: number;
  /** Fenêtre de la page capturée, en px. */
  size: { w: number; h: number };
  readOnly: boolean;
  /** Dit aux lecteurs d'écran ce qui vient de se passer. */
  onDone: (text: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [spots, setSpots] = useState<NameSpot[]>([]);
  const found = usePageNames(editor, step);
  const names = useMemo(() => found.filter((n) => !isIgnored(step, n)), [found, step]);
  const list = names.join('\n');

  useEffect(() => {
    const ask = () =>
      frame.current?.contentWindow?.postMessage(
        { fd: 1, t: 'names', names: list ? list.split('\n') : [] } satisfies ToFrame,
        '*',
      );
    function onMessage(e: MessageEvent) {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const m = parseFromFrame(e.data);
      if (m?.t === 'ready') ask();
      else if (m?.t === 'names') setSpots(m.items);
    }
    window.addEventListener('message', onMessage);
    ask();
    return () => window.removeEventListener('message', onMessage);
  }, [list, frame]);

  // La réponse de la page peut être plus ancienne que la liste
  const shown = spots.filter(
    (s) =>
      names.includes(s.name) &&
      s.rect.y + s.rect.h > 0 &&
      s.rect.y < size.h &&
      s.rect.x + s.rect.w > 0 &&
      s.rect.x < size.w,
  );
  const type = t('editor.detect.type_name');
  const px = (v: number) => `${v * scale}px`;
  return shown.map((s, i) => (
    <DetectMark
      key={`${s.sel}:${i}`}
      box={{ left: px(s.rect.x), top: px(s.rect.y), width: px(s.rect.w), height: px(s.rect.h) }}
      side={{
        above: s.rect.y + s.rect.h > size.h * 0.88,
        end: s.rect.x + s.rect.w / 2 > size.w * 0.6,
      }}
      quiet={shown.length > LABELS_SHOWN}
      type={type}
      main={{ Icon: EyeClosed, label: t('editor.html.hide') }}
      readOnly={readOnly}
      onMain={() => {
        upsertOp(editor, step, { sel: s.sel, op: 'hide', before: s.name }, 'step');
        onDone(t('editor.detect.hidden', { type }));
        focusNextMark();
      }}
      onIgnore={() => {
        editor.batch(() => editor.updateStep(step.id, { element_meta: setIgnored(step, s.name, true) }));
        toast(t('editor.detect.ignored', { type }));
        focusNextMark();
      }}
    />
  ));
}
