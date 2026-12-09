import { describe, expect, it } from 'vitest';
import type { Change, Edit } from './agentEdits';
import { voicesToRemove } from './agentVoiceRun';

const change = (id: string, path: string): Change => ({
  table: 'steps',
  id,
  before: { voice_path: null },
  after: { voice_path: path, voice_duration_ms: 19000 },
});
const edit = (changes: Change[]): Edit =>
  ({
    tool: 'generate_voice',
    step: 1,
    part: 'voiceGen',
    count: 2,
    changes,
    preview: [],
    voice: { steps: [], seconds: 0 },
  }) as Edit;

describe('« Tout annuler » d’une voix générée', () => {
  it('retire les fichiers des étapes rétablies, garde celui d’une étape changée depuis', () => {
    const e = edit([change('a', 'ws/a/agent-1.mp3'), change('b', 'ws/b/agent-2.mp3')]);
    const patches: Change[] = [
      { table: 'steps', id: 'a', before: { voice_path: 'ws/a/agent-1.mp3' }, after: { voice_path: null } },
    ];
    expect(voicesToRemove(e, patches)).toEqual(['ws/a/agent-1.mp3']);
  });

  it('autre modification : rien à retirer', () => {
    const e = { ...edit([change('a', 'x.mp3')]), voice: undefined } as Edit;
    expect(voicesToRemove(e, [])).toEqual([]);
  });
});
