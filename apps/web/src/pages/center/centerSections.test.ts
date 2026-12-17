import { describe, expect, it } from 'vitest';
import { publishable } from './centerDraft';
import {
  applySections,
  moveSection,
  sectionValid,
  sectionsOf,
  syncPathSections,
  type DraftSection,
} from './centerSections';

const P = (id: string, visible = true): DraftSection => ({ id, type: 'path', pathId: id, visible });
const C = (demoIds: string[], visible = true): DraftSection => ({
  id: 'c',
  type: 'collection',
  title: 'Sélection',
  visible,
  demoIds,
});

describe('sections du centre (lot 2)', () => {
  it('centre d’avant le lot 2 : une section Parcours par formation de `paths`', () => {
    expect(sectionsOf({ paths: [{ id: 'a', visible: false }] })).toEqual([P('a', false)]);
    expect(sectionsOf({})).toEqual([]);
  });

  it('applySections : `paths` suit les Parcours ; `sections` n’est écrite qu’avec une Collection ou une Automatique', () => {
    expect(applySections({ paths: [] }, [P('b'), P('a', false)])).toEqual({
      paths: [
        { id: 'b', visible: true },
        { id: 'a', visible: false },
      ],
    });
    const withCol = applySections({}, [P('a'), C(['d1'])]);
    expect(withCol.sections).toHaveLength(2);
    expect(withCol.paths).toEqual([{ id: 'a', visible: true }]);
    // Une fois `sections` présente, elle reste tenue à jour même si seuls des Parcours restent
    expect(applySections({ sections: [P('a')] }, [P('a', false)]).sections).toEqual([P('a', false)]);
  });

  it('syncPathSections : formation supprimée retirée, nouvelle ajoutée masquée en fin de liste', () => {
    const s = syncPathSections([P('a'), C(['d1']), P('x')], ['a', 'n']);
    expect(s.map((x) => (x.type === 'path' ? `${x.pathId}:${x.visible}` : x.type))).toEqual([
      'a:true',
      'collection',
      'n:false',
    ]);
  });

  it('moveSection : d’un cran, bornes respectées', () => {
    expect(moveSection(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveSection(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveSection(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('sectionValid : mêmes bornes que la base', () => {
    expect(sectionValid({ id: 'c', type: 'collection', title: ' ', visible: true, demoIds: [] })).toBe(false);
    expect(
      sectionValid({ id: 'c', type: 'collection', title: 'A', visible: true, demoIds: ['d', 'd'] }),
    ).toBe(false);
    const auto = (rule: { by: 'tag'; tagIds: string[] } | { by: 'recent'; days: number }, limit?: number) =>
      sectionValid({ id: 'a', type: 'auto', title: 'Nouveautés', visible: true, rule, limit });
    expect(auto({ by: 'recent', days: 30 }, 12)).toBe(true);
    expect(auto({ by: 'recent', days: 0 })).toBe(false);
    expect(auto({ by: 'recent', days: 30 }, 25)).toBe(false);
    expect(auto({ by: 'tag', tagIds: [] })).toBe(false);
    expect(auto({ by: 'tag', tagIds: ['t'] })).toBe(true);
  });

  it('publication : une Collection non vide ou une Automatique visible suffit', () => {
    expect(publishable({ sections: [C(['d1'])] }, [])).toBe(true);
    expect(publishable({ sections: [C([])] }, [])).toBe(false);
    expect(publishable({ sections: [C(['d1'], false)] }, [])).toBe(false);
  });
});
