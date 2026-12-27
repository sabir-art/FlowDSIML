import { expect, it } from 'vitest';
import { noteStepChoice, watchStepChoice } from './stepChoice';

const steps = (...ids: string[]) => ids.map((id) => ({ id }));

it('étape choisie pendant l’annulation : suivie à son nouveau rang ; sinon null', () => {
  noteStepChoice('a');
  const since = watchStepChoice();
  expect(since(steps('a', 'b'))).toBeNull();
  noteStepChoice('b');
  expect(since(steps('a', 'rétablie', 'b'))).toBe(2);
  // Choisie puis supprimée : rien à garder
  expect(since(steps('a'))).toBeNull();
  noteStepChoice(undefined);
  expect(since(steps('a', 'b'))).toBeNull();
});
