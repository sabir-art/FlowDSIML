import { describe, expect, it } from 'vitest';
import { publishBlocker } from './publishBlocker';
import type { StepRow } from './types';

const step = (p: Partial<StepRow>) => ({ id: 's', kind: 'image', options: {}, ...p }) as unknown as StepRow;
const ed = (steps: StepRow[], questions: unknown[] = []) =>
  ({ steps, questions, demo: { settings: {} } }) as unknown as Parameters<typeof publishBlocker>[0];

describe('contrôles bloquants de la publication', () => {
  it('rien de bloquant', () => {
    expect(publishBlocker(ed([step({ image_path: 'a.png' })]))).toBeNull();
  });

  it('voix off sans transcription : l’étape à revoir', () => {
    expect(
      publishBlocker(
        ed([
          step({ image_path: 'a.png' }),
          step({ image_path: 'b.png', voice_path: 'v.mp3', voice_transcript: ' ' }),
        ]),
      ),
    ).toEqual({ key: 'editor.voice.publishMissing', params: { n: 2 }, step: 1 });
  });

  it('étape vidéo sans fichier', () => {
    expect(publishBlocker(ed([step({ kind: 'video', video_path: null })]))).toMatchObject({
      key: 'errors.videoMissing',
      step: 0,
    });
  });
});
