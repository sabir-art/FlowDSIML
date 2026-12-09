import { describe, expect, it } from 'vitest';
import { relinkHotspot, relinkOptions } from './relink';

const ids = new Map([
  ['a', 'A2'],
  ['b', 'B2'],
]);

describe('P1-2 : liens de la suite du parcours des étapes copiées', () => {
  it('lien vers une étape copiée : suit sa copie', () => {
    expect(relinkHotspot({ type: 'goto', stepId: 'b' }, ids)).toEqual([{ type: 'goto', stepId: 'B2' }, 0]);
  });
  it('lien vers une étape non copiée ou un chapitre : « Étape suivante », compté', () => {
    expect(relinkHotspot({ type: 'goto', stepId: 'z' }, ids)).toEqual([{ type: 'next' }, 1]);
    const [o, n] = relinkOptions(
      {
        display: 'popup',
        choices: [
          { label: 'A', action: { type: 'goto', stepId: 'a' } },
          { label: 'B', action: { type: 'chapter', chapterId: 'c1' } },
          { label: 'C', action: { type: 'end' } },
        ],
        rules: [{ when: [0], goto: { type: 'goto', stepId: 'z' } }],
        rulesElse: { type: 'goto', stepId: 'b' },
      },
      ids,
    );
    expect(n).toBe(2);
    expect(o).toEqual({
      display: 'popup',
      choices: [
        { label: 'A', action: { type: 'goto', stepId: 'A2' } },
        { label: 'B', action: { type: 'next' } },
        { label: 'C', action: { type: 'end' } },
      ],
      rules: [{ when: [0], goto: { type: 'next' } }],
      rulesElse: { type: 'goto', stepId: 'B2' },
    });
  });
  it('autres actions (url, fin, aucune) et options sans lien : inchangées', () => {
    expect(relinkHotspot({ type: 'url', url: 'https://acme.example/' }, ids)[1]).toBe(0);
    expect(relinkHotspot(null, ids)).toEqual([null, 0]);
    expect(relinkOptions({ display: 'bubble' }, ids)).toEqual([{ display: 'bubble' }, 0]);
  });
});
