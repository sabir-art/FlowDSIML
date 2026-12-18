import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, undoPatches, type EditSnapshot } from './agentEdits';

const choice = { label: 'Oui', action: { type: 'next' } };
const snap = (s1Options: Record<string, unknown> = {}) =>
  ({
    steps: [
      { id: 's1', title: 'Accueil', chapter_id: null, options: s1Options },
      {
        id: 's2',
        title: 'Menu',
        chapter_id: null,
        options: { choices: [choice, { ...choice, label: 'Non' }] },
      },
      { id: 's3', title: 'Détails', chapter_id: null, options: {} },
      { id: 's4', title: 'Tarifs', chapter_id: null, options: {} },
      { id: 's5', title: 'Fin', chapter_id: null, options: {} },
    ],
    hotspots: [],
    variables: [{ id: 'v1', key: 'company', label: 'Entreprise', default_value: '' }],
  }) as unknown as EditSnapshot;
const rule = (o: Record<string, unknown> = {}) => ({
  source: 'var',
  key: 'company',
  op: 'is',
  value: 'Acme',
  goto: '4',
  ...o,
});

describe('set_next_rules (M, agent-01-outils-plus-tard.md §3)', () => {
  it('règles conditionnelles remplacées, menus de choix gardés ; une ligne par règle puis « Sinon »', () => {
    const keep = { when: { choice: { stepId: 's1', index: 0 } }, goto: { type: 'next' } };
    const old = {
      when: { cond: { source: 'score', op: 'lt', value: '50' } },
      goto: { type: 'goto', stepId: 's5' },
    };
    const r = planEdit('set_next_rules', { step: '1', rules: [rule()] }, snap({ rules: [keep, old] }));
    if (!r.ok) throw new Error(r.code);
    const after = r.edit.changes[0]!.after.options as { rules: unknown[] };
    expect(after.rules).toEqual([
      keep,
      {
        when: { cond: { source: 'var', key: 'company', op: 'is', value: 'Acme' } },
        goto: { type: 'goto', stepId: 's4' },
      },
    ]);
    expect(r.edit.preview.map((l) => l.field)).toEqual(['ruleLine', 'ruleElse']);
    expect(JSON.parse(r.edit.preview[0]!.after)).toMatchObject({
      source: 'var',
      key: 'company',
      to: 4,
      title: 'Tarifs',
    });
    expect(JSON.parse(r.edit.preview[1]!.after)).toEqual({ type: 'next', to: 0 });
    expect(r.edit.labelKey).toBeUndefined();
    const u = undoPatches(r.edit.changes, () => r.edit.changes[0]!.after);
    expect(u.patches[0]?.after).toEqual({ options: { rules: [keep, old] } });
  });

  it('réponse à un menu de choix, score du quiz, version A/B', () => {
    const r = planEdit(
      'set_next_rules',
      {
        step: '1',
        rules: [
          { source: 'answer', question: '2', op: 'is', value: 'Oui', goto: '3' },
          { source: 'score', op: 'gt', value: '80', goto: '5' },
          { source: 'ab', op: 'is', value: 'B', goto: '4' },
        ],
      },
      snap(),
    );
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.preview.slice(0, 3).map((l) => JSON.parse(l.after).source)).toEqual([
      'answer',
      'score',
      'ab',
    ]);
    expect(JSON.parse(r.edit.preview[0]!.after).n).toBe(2);
  });

  it('étapes devenues injoignables : nommées pour l’encart ; liste vide : « Retirer les règles »', () => {
    // « Tarifs » renvoie toujours au menu : l'étape 5, après toutes les autres, n'est plus jamais montrée
    // (« Précédent » compte comme un chemin : seules les étapes après la dernière atteinte deviennent injoignables)
    const r = planEdit('set_next_rules', { step: '4', rules: [rule({ goto: '2' })] }, {
      ...snap(),
      steps: snap().steps.map((x) =>
        x.id === 's4' ? { ...x, options: { rulesElse: { type: 'goto', stepId: 's2' } } } : x,
      ),
    } as EditSnapshot);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.unreachable).toEqual([5]);
    expect(JSON.parse(r.edit.preview.at(-1)!.after)).toEqual({ type: 'goto', to: 2 });
    const old = {
      when: { cond: { source: 'score', op: 'lt', value: '50' } },
      goto: { type: 'goto', stepId: 's5' },
    };
    const clear = planEdit('set_next_rules', { step: '1', rules: [] }, snap({ rules: [old] }));
    if (!clear.ok) throw new Error(clear.code);
    expect(clear.edit.labelKey).toBe('set_next_rules_clear');
    expect((clear.edit.changes[0]!.after.options as { rules: unknown[] }).rules).toEqual([]);
  });

  it('refus en mots : 8 règles au plus, même étape, cible, variable, question, opérateur', () => {
    const p = (rules: unknown[]) => planEdit('set_next_rules', { step: '1', rules }, snap());
    expect(p(Array.from({ length: 9 }, () => rule()))).toEqual({
      ok: false,
      code: 'RULES_MAX',
      params: { max: 8 },
    });
    expect(p([rule({ goto: '1' })])).toEqual({ ok: false, code: 'RULE_SELF' });
    expect(p([rule({ goto: '9' })])).toEqual({ ok: false, code: 'RULE_TARGET', params: { n: '9' } });
    expect(p([rule({ key: 'pays' })])).toEqual({ ok: false, code: 'RULE_VAR', params: { key: 'pays' } });
    expect(p([{ source: 'answer', question: '3', op: 'is', value: 'Oui', goto: '4' }])).toEqual({
      ok: false,
      code: 'RULE_QUESTION',
      params: { n: '3' },
    });
    expect(p([rule({ op: 'lt' })])).toEqual({ ok: false, code: 'RULE_OP' });
    expect(planEdit('set_next_rules', { step: '1', rules: [] }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
  });

  it('registre : M, livré', () => {
    expect(core.toolByName('set_next_rules')?.base).toBe('M');
    expect(core.SHIPPED_M.has('set_next_rules')).toBe(true);
  });
});
