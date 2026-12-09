import { describe, expect, it } from 'vitest';
import { publishDiff } from './agentPublishDiff';

const step = (id: string, position: number, title: string, body = '', voice_path: string | null = null) => ({
  id,
  position,
  title,
  body,
  voice_path,
});
const live = {
  number: 3,
  manifest: {
    title: 'Démo CRM',
    steps: [
      {
        id: 'a',
        title: 'Écran 1',
        body: 'Bienvenue',
        hotspots: [{ id: 'h1', title: 'Ici', body: '' }],
        voice: null,
      },
      { id: 'b', title: 'Écran 2', body: '', hotspots: [], voice: { url: 'x' } },
      { id: 'c', title: 'Ancienne étape', body: '', hotspots: [] },
    ],
  },
};

describe('différences avec la version en ligne (get_publish_diff)', () => {
  it('jamais publiée', () => {
    expect(publishDiff(null, { title: 'x', steps: [], hotspots: [] })).toEqual({ published: false });
  });

  it('rien de changé', () => {
    const d = publishDiff(
      { number: 1, manifest: { title: 'T', steps: [{ id: 'a', title: 'A', body: '', hotspots: [] }] } },
      { title: 'T', steps: [step('a', 0, 'A')], hotspots: [] },
    );
    expect(d).toMatchObject({ published: true, version: 1, unchanged: true });
  });

  it('ajout, retrait, titre, texte, bulle, voix, ordre, titre de la démo', () => {
    const d = publishDiff(live, {
      title: 'Démo CRM v2',
      steps: [step('b', 0, 'Écran 2'), step('a', 1, 'Écran 1 bis', 'Bienvenue'), step('n', 2, 'Nouvelle')],
      hotspots: [{ id: 'h1', step_id: 'a', title: 'Là', body: '' }],
    });
    expect(d).toEqual({
      published: true,
      version: 3,
      unchanged: false,
      titleChanged: true,
      added: [3],
      removed: ['Ancienne étape'],
      changed: [
        { step: 1, what: ['voice'] },
        { step: 2, what: ['title', 'bubbles'] },
      ],
      reordered: true,
    });
  });
});
