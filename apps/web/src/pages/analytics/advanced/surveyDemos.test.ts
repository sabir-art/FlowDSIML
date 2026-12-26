import { describe, expect, it } from 'vitest';
import { orderDemos, surveyDemo } from './surveyDemos';

const demos = [
  { id: 'crm', title: 'Démo CRM' },
  { id: 'onb', title: 'Onboarding' },
  { id: 'acc', title: 'Accueil des usagers' },
  { id: 'fin', title: 'Facturation' },
];
const overview = [
  { demo_id: 'acc', items: 5, responses: 4 },
  { demo_id: 'onb', items: 3, responses: 74 },
  { demo_id: 'retiree', items: 1, responses: 900 },
];

describe('démos de « Sondages et tests » (SG-01)', () => {
  it('celles qui ont des sondages en tête, le plus de réponses d’abord, puis les autres dans leur ordre', () => {
    expect(orderDemos(demos, overview).map((d) => [d.id, d.items])).toEqual([
      ['onb', 3],
      ['acc', 5],
      ['crm', 0],
      ['fin', 0],
    ]);
  });
  it('sans réponse connue, l’ordre de départ est gardé', () => {
    expect(orderDemos(demos, []).map((d) => d.id)).toEqual(['crm', 'onb', 'acc', 'fin']);
  });
  it('filtre du haut, sinon dernier choix encore visible, sinon la démo la plus répondue', () => {
    const o = orderDemos(demos, overview);
    expect(surveyDemo('fin', 'acc', o)).toBe('fin');
    expect(surveyDemo('', 'crm', o)).toBe('crm');
    expect(surveyDemo('', 'supprimee', o)).toBe('onb');
    expect(surveyDemo('', '', o)).toBe('onb');
    expect(surveyDemo('', '', [])).toBe('');
  });
});
