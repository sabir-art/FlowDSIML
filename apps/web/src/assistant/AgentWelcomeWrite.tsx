/**
 * AGENT-01 §5 « Écran d'accueil du panneau » (A3d, 15/12) : sous l'orbe et avant le premier message, l'agent reprend à
 * l'identique le bloc de l'ancien assistant : rédaction assistée du texte de la bulle (AiWrite, recette INSPECTOR v1.1
 * du 01/12) et « Corriger toutes les bulles » (AiSpellAll). Même balisage, même place, mêmes textes.
 */
import { useState } from 'react';
import type { AiStatus } from '../lib/ai';
import type { DemoEditor } from '../pages/editor/useDemoEditor';
import { asSettings, type StepRow } from '../pages/editor/types';
import { AiWrite } from './AiWrite';
import { AiSpellAll } from './AiSpellAll';
import { useAiQuotaGate } from './AiQuotaDialog';

export function AgentWelcomeWrite({
  editor,
  ws,
  stepIndex,
  status,
  slot,
}: {
  editor: DemoEditor;
  ws: string;
  stepIndex: number;
  status: AiStatus | null;
  /** Bouton « Assistance IA » dans le champ du composeur, à gauche (recette de conformité du 12/12). */
  slot: HTMLSpanElement | null;
}) {
  const quotaGate = useAiQuotaGate(status);
  const [spellAll, setSpellAll] = useState(false);
  const lang = asSettings(editor.demo!.settings).locale ?? 'fr';
  const curStep = editor.steps[stepIndex];
  const bubbleHs = curStep
    ? editor.hotspots.filter((h) => h.step_id === curStep.id).sort((a, b) => a.position - b.position)[0]
    : undefined;
  if (!bubbleHs || !curStep) return quotaGate.dialog;
  return (
    <>
      {quotaGate.dialog}
      <div className="ai-as-write">
        <AiWrite
          slot={slot}
          ws={ws}
          lang={lang}
          fieldKey={`hs:${bubbleHs.id}:body`}
          text={bubbleHs.body}
          title={bubbleHs.title || curStep.title || ''}
          onApply={(next, _before, undo) =>
            editor.batch(() => {
              editor.updateHotspot(bubbleHs.id, { body: next });
              editor.updateStep(curStep.id, {
                options: {
                  ...(curStep.options as Record<string, unknown>),
                  aiText: undo ? undefined : true,
                } as unknown as StepRow['options'],
              });
            })
          }
          onAll={() => !quotaGate.gate('write') && setSpellAll(true)}
        />
        {spellAll && (
          <AiSpellAll
            editor={editor}
            ws={ws}
            lang={lang}
            onClose={() => setSpellAll(false)}
            onQuota={(r) => quotaGate.show('write', r)}
          />
        )}
      </div>
    </>
  );
}
