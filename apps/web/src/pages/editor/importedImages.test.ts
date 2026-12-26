import { describe, expect, it } from 'vitest';
import { dropVerification, importedCount, setVerified, verification } from './importedImages';
import type { StepRow } from './types';

const step = (o: object) => ({ id: 's', kind: 'image', image_path: 'a.png', ...o }) as unknown as StepRow;

describe('images importées, vérifiées à la main (CR-02)', () => {
  it('compte les images importées de chaque sorte d’étape', () => {
    expect(importedCount(step({ element_meta: { imported: true } }))).toBe(1);
    expect(importedCount(step({ element_meta: {} }))).toBe(0);
    const sources = { before: { kind: 'upload', name: 'a' }, after: { kind: 'step', stepId: 'x' } };
    expect(importedCount(step({ kind: 'before_after', options: { beforeAfter: { sources } } }))).toBe(1);
    expect(importedCount(step({ kind: 'html', html_ops: [{ op: 'image' }, { op: 'blur' }] }))).toBe(1);
  });

  it('cocher garde le reste, décocher retire le nom et la date', () => {
    const on = step({ element_meta: setVerified(step({ element_meta: { imported: true } }), 'u1') });
    expect(verification(on)).toMatchObject({ by: 'u1' });
    expect(setVerified(on, null)).toEqual({ imported: true });
  });

  it('image remplacée ou recadrée : la vérification part, et « Annuler » ne la rend pas', () => {
    const s = step({
      element_meta: { imported: true, verifiedBy: 'u1', verifiedAt: '2026-12-26T14:05:00Z' },
    });
    for (const patch of [{ image_path: 'b.png' }, { options: { crop: { x: 0 } } }] as Partial<StepRow>[]) {
      const d = dropVerification(s, patch);
      expect(d.patch.element_meta).toEqual({ imported: true });
      expect(d.row?.element_meta).toEqual({ imported: true });
    }
  });

  it('titre, flou ou autre réglage : elle reste', () => {
    const s = step({
      element_meta: { imported: true, verifiedBy: 'u1', verifiedAt: '2026-12-26T14:05:00Z' },
    });
    const patch = { title: 'Autre', blurs: [{ x: 0, y: 0, w: 1, h: 1 }] } as unknown as Partial<StepRow>;
    expect(dropVerification(s, patch)).toEqual({ row: s, patch });
  });
});
