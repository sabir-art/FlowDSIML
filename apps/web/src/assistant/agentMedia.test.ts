import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (): EditSnapshot =>
  ({
    steps: [
      {
        id: 's1',
        kind: 'image',
        title: 'Écran 1',
        body: '',
        options: { display: 'screen' },
        cta: null,
        video: {},
        chapter_id: null,
        zoom: null,
        blurs: [{ x: 0.5, y: 0.5, w: 0.1, h: 0.1 }],
        image_path: 'cap/s1.png',
      },
      {
        id: 's2',
        kind: 'text',
        title: 'Fin',
        body: '',
        options: {},
        cta: null,
        video: {},
        chapter_id: null,
        zoom: null,
        blurs: [],
        image_path: null,
      },
    ],
    hotspots: [
      {
        id: 'h1',
        step_id: 's1',
        position: 0,
        title: '',
        body: '',
        placement: 'auto',
        pulse: true,
        x: 0.5,
        y: 0.5,
        w: 0.1,
        h: 0.1,
        action: { type: 'next' },
      },
    ],
  }) as unknown as EditSnapshot;

describe('médias et liens de l’agent (A3c)', () => {
  it('set_zoom : centre en %, échelle ; échelle 1 retire le zoom ; hors bornes refusé', () => {
    const r = planEdit('set_zoom', { step: 1, x: 25, y: 75, scale: 2 }, snap());
    expect(r.ok && r.edit.changes[0]).toEqual({
      table: 'steps',
      id: 's1',
      before: { zoom: null },
      after: { zoom: { x: 0.25, y: 0.75, scale: 2 } },
    });
    // Recette UX A3d : l'échelle seule, sans coordonnées
    expect(r.ok && r.edit.preview[0]!.after).toBe('×2');
    const zoomed = snap();
    (zoomed.steps[0] as { zoom?: unknown }).zoom = { x: 0.5, y: 0.5, scale: 2 };
    const moved = planEdit('set_zoom', { step: 1, x: 25, y: 75, scale: 2 }, zoomed);
    expect(moved.ok && [moved.edit.preview[0]!.before, moved.edit.preview[0]!.after]).toEqual([
      '×2',
      '×2|moved',
    ]);
    // Centre sur une bulle titrée de l'étape : son titre, pour « ×2, centré sur la bulle « … » »
    const withBubble = snap();
    withBubble.hotspots = [
      { ...withBubble.hotspots[0]!, step_id: 's1', x: 0.2, y: 0.7, w: 0.1, h: 0.1, title: 'Créer' },
    ];
    const on = planEdit('set_zoom', { step: 1, x: 25, y: 75, scale: 3 }, withBubble);
    expect(on.ok && on.edit.preview[0]!.after).toBe('×3|on:Créer');
    expect(planEdit('set_zoom', { step: 1, scale: 1 }, snap())).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(planEdit('set_zoom', { step: 1, scale: 9 }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('set_crop : non destructif, bulles et flous ramenés dans le cadre (règle de l’éditeur)', () => {
    const r = planEdit('set_crop', { step: 1, x: 50, y: 50, w: 50, h: 50 }, snap());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const step = r.edit.changes.find((c) => c.table === 'steps')!;
    expect(step.after.options).toEqual({ display: 'screen', crop: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } });
    // Une boîte au coin (0,5 ; 0,5) du cadre d'origine arrive au coin (0 ; 0) du nouveau cadre, deux fois plus grande
    expect(step.after.blurs).toEqual([{ x: 0, y: 0, w: 0.2, h: 0.2 }]);
    expect(r.edit.changes.find((c) => c.table === 'hotspots')!.after).toEqual({ x: 0, y: 0, w: 0.2, h: 0.2 });
    // Étape sans capture, ou cadre qui sort de l'image : refusé
    expect(planEdit('set_crop', { step: 2, w: 50, h: 50 }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(planEdit('set_crop', { step: 1, x: 60, w: 50 }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('set_link : la bulle mène à l’étape choisie ; vers sa propre étape refusé ; unlink la remet à « suivante »', () => {
    const r = planEdit('set_link', { zone: 'h1', step: 2 }, snap());
    expect(r.ok && r.edit.changes[0]!.after).toEqual({ action: { type: 'goto', stepId: 's2' } });
    expect(r.ok && [r.edit.preview[0]!.before, r.edit.preview[0]!.after]).toEqual(['next', 'goto:2']);
    expect(planEdit('set_link', { zone: 'h1', step: 1 }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(planEdit('set_link', { zone: 'hx', step: 2 }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    const linked = snap();
    linked.hotspots[0]!.action = { type: 'goto', stepId: 's2' };
    const u = planEdit('unlink', { zones: ['h1'] }, linked);
    expect(u.ok && u.edit.changes[0]!.after).toEqual({ action: { type: 'next' } });
    expect(planEdit('unlink', { zones: ['h1'] }, snap())).toEqual({ ok: false, code: 'NO_CHANGE' });
  });
});
