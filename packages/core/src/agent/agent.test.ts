import { describe, expect, it } from 'vitest';
import {
  AGENT_TOOLS,
  BULK_LIMIT,
  classOf,
  declaredNames,
  effectiveLevels,
  effectiveMode,
  isAgentLevel,
  levelAllowed,
  levelCap,
  LEVELS,
  toolByName,
  ZONES,
} from './index';

const t = (n: string) => toolByName(n)!;
const many = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

describe('classes réelles (seuil des 25, cumulé sur la demande)', () => {
  it('une M sur 25 éléments reste M, sur 26 devient C', () => {
    expect(classOf(t('move_steps'), { steps: many(BULK_LIMIT), after: 'x' })).toBe('M');
    expect(classOf(t('move_steps'), { steps: many(BULK_LIMIT + 1), after: 'x' })).toBe('C');
  });
  it('3 tours de 10 textes : la 3e série devient C', () => {
    const items = many(10).map((id) => ({ id, text: 'x' }));
    expect(classOf(t('set_texts'), { items }, 0)).toBe('M');
    expect(classOf(t('set_texts'), { items }, 10)).toBe('M');
    expect(classOf(t('set_texts'), { items }, 20)).toBe('C');
  });
  it('une M d’un seul élément devient C au-delà de 25 éléments touchés', () => {
    expect(classOf(t('set_step'), { step: 's' }, 24)).toBe('M');
    expect(classOf(t('set_step'), { step: 's' }, 25)).toBe('C');
  });
  it('une C reste C, une L reste L', () => {
    expect(classOf(t('delete_steps'), { steps: ['a'] })).toBe('C');
    expect(classOf(t('get_step'), { step: 'a' }, 99)).toBe('L');
  });
});

describe('outils déclarés = registre ∩ matrice ∩ rôle ∩ mode ∩ plan', () => {
  const base = { role: 'editor' as const, mode: 'ask' as const };
  it('mode ask, éditeur : L, M et C de la matrice, aucun « plus tard »', () => {
    const n = declaredNames(base);
    expect(n).toContain('set_texts');
    expect(n).toContain('publish_demo');
    expect(n).toContain('delete_steps');
    // delete_cta, livré le 17/12 (fenêtre C §1 quinquies), est déclaré
    expect(n).toContain('delete_cta');
    // Outil encore « plus tard » : jamais déclaré ; add_blur_zones (17/12) et les images (18/12), livrés, le sont
    expect(n).not.toContain('translate_demo');
    for (const x of ['set_next_rules', 'add_form_field', 'set_form_field']) expect(n).toContain(x);
    expect(n).toContain('add_image_layer');
    expect(n).toContain('set_image_layer');
    expect(n).toContain('add_blur_zones');
  });
  it('Lecture seule, Lecteur ou démo verrouillée : seulement des L', () => {
    for (const input of [
      { ...base, mode: 'read' as const },
      { ...base, role: 'viewer' as const, mode: 'apply' as const },
      { ...base, locked: true },
    ])
      for (const name of declaredNames(input)) expect(toolByName(name)!.base).toBe('L');
  });
  it('le rôle et le mode ne font que restreindre', () => {
    const ask = new Set(declaredNames(base));
    const apply = declaredNames({ ...base, mode: 'apply' });
    for (const n of apply) expect(ask.has(n)).toBe(true);
    expect(effectiveMode('viewer', 'apply')).toBe('read');
  });
  it('zone abaissée par la Console : ses M et C disparaissent', () => {
    const n = declaredNames({ ...base, policy: { share: 'L', 'editor.content': 'L' } });
    expect(n).not.toContain('set_password');
    expect(n).not.toContain('set_texts');
    expect(n).toContain('get_step');
  });
  it('zone en M : seules les C nommées pour la zone restent', () => {
    const n = declaredNames({ ...base, policy: { 'editor.voice': 'M' } });
    expect(n).toContain('set_voice_script');
    expect(n).not.toContain('generate_voice');
  });
  it('la Console ne peut pas dépasser le plafond du code', () => {
    const lv = effectiveLevels({ outside: 'C', analytics: 'M', comments: 'C' });
    expect(lv.outside).toBe('none');
    expect(lv.analytics).toBe('L');
    expect(lv.comments).toBe('L');
  });
  it('plan : un outil refusé par le plan n’est pas déclaré', () => {
    expect(declaredNames({ ...base, deniedByPlan: ['generate_voice'] })).not.toContain('generate_voice');
  });
  it('liste triée et stable (cache du préfixe)', () => {
    const n = declaredNames(base);
    expect(n).toEqual([...n].sort((a, b) => a.localeCompare(b)));
    expect(declaredNames(base)).toEqual(n);
  });
});

describe('effort', () => {
  it('correspondance fermée : low, medium, high ; tours 8/16/24 ; poids 1/2/4', () => {
    expect(Object.values(LEVELS).map((l) => [l.effort, l.turns, l.weight])).toEqual([
      ['low', 8, 1],
      ['medium', 16, 2],
      ['high', 24, 4],
    ]);
  });
  it('l’espace ne peut que baisser le plafond de son plan', () => {
    expect(levelCap('balanced', 'deep')).toBe('balanced');
    expect(levelCap('deep', 'fast')).toBe('fast');
    expect(levelCap('deep', null)).toBe('deep');
    expect(levelAllowed('deep', 'balanced')).toBe(false);
  });
  it('isAgentLevel : seuls les trois niveaux', () => {
    for (const l of ['fast', 'balanced', 'deep']) expect(isAgentLevel(l)).toBe(true);
    for (const v of ['high', '', 'Fast', null, undefined, 2, {}]) expect(isAgentLevel(v)).toBe(false);
  });
});

describe('matrice', () => {
  it('16 zones, dont « outside » à none', () => {
    expect(ZONES).toHaveLength(16);
    expect(ZONES.find((z) => z.id === 'outside')!.level).toBe('none');
  });
  it('registre non vide', () => expect(AGENT_TOOLS.length).toBeGreaterThan(40));
});
