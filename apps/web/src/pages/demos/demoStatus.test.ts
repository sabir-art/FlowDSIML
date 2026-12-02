import { describe, expect, it } from 'vitest';
import { DEMO_STATUS_TONE } from './demoStatus';

describe('DEMO_STATUS_TONE (BADGE-01)', () => {
  it('suit l’inventaire de la spec', () => {
    expect(DEMO_STATUS_TONE).toEqual({
      published: 'success',
      scheduled: 'info',
      modified: 'attention',
      expired: 'danger',
      draft: 'neutral',
      archived: 'neutral',
    });
  });
});
