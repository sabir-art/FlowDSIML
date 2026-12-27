import { describe, expect, it } from 'vitest';
import { gdprSummary } from './GdprDialog';
import { atDomains } from '../share/domains';

describe('gdprSummary', () => {
  it('compte calques, flous incrustés et détections non floutées par étape', () => {
    const s = gdprSummary([
      {
        blurs: [{ x: 0, y: 0, w: 0.1, h: 0.1 }],
        element_meta: { pii: [{ blurred: true }, { blurred: true }] },
      },
      { blurs: [], element_meta: { pii: [{ blurred: false }, { blurred: true }] } },
      { blurs: [], element_meta: {} },
    ]);
    expect(s).toEqual({
      blurred: 4,
      pending: 1,
      pendingSteps: [2],
      ignored: 0,
      ignoredStep: null,
      ignoredSure: [],
      imported: 0,
      importedOk: 0,
      importedStep: null,
      aiText: 0,
      scrollSteps: [],
      pageZones: 0,
      cutSteps: [],
    });
  });
  it('vidéos importées avec des coupes : numéros des étapes ; une vidéo enregistrée est vraiment coupée', () => {
    const cuts = [{ from: 1000, to: 2000 }];
    const v = (video_path: string, imported: boolean, c = cuts) => ({
      blurs: [],
      element_meta: { imported },
      kind: 'video' as const,
      video_path,
      video: { cuts: c },
    });
    const s = gdprSummary([
      v('w/d/a.mp4', true),
      v('w/d/b.webm', false),
      v('w/d/c.webm', true),
      v('w/d/d.mp4', true, []),
    ]);
    expect(s.cutSteps).toEqual([1, 3]);
  });
  it('ED-07 : détections ignorées ; e-mail, téléphone et numéro de sécurité sociale listés à part', () => {
    const off = (type: string, more = {}) => ({ type, ignored: true, ...more });
    const s = gdprSummary([
      { blurs: [], element_meta: {} },
      { blurs: [], element_meta: { pii: [off('name'), off('email')] } },
      { blurs: [], element_meta: { pii: [off('nir'), off('phone', { blurred: true })] } },
    ]);
    expect([s.ignored, s.ignoredStep, s.pending]).toEqual([3, 2, 0]);
    expect(s.ignoredSure).toEqual([
      { type: 'email', step: 2 },
      { type: 'nir', step: 3 },
    ]);
  });
  it('noms que la capture n’avait pas repérés : ajoutés à leur étape, même sans liste de détections', () => {
    const s = gdprSummary(
      [
        { blurs: [], element_meta: { pii: [{ blurred: false }] } },
        { blurs: [], element_meta: {} },
      ],
      [1, 2],
    );
    expect([s.pending, s.pendingSteps]).toEqual([4, [1, 2]]);
  });
  it('compte les éléments floutés des pages HTML, à la capture et dans l’éditeur, mais pas les autres masquages', () => {
    const op = (id: string, name: string) => ({ id, sel: `#${id}`, op: name, scope: 'step' });
    const s = gdprSummary([
      { blurs: [{ x: 0, y: 0, w: 0.1, h: 0.1 }], element_meta: {} },
      {
        kind: 'html',
        blurs: [],
        element_meta: {},
        html_meta: { blurred: 2 },
        html_ops: [op('a', 'blur'), op('b', 'hide'), op('c', 'remove'), op('d', 'mask'), op('e', 'blur')],
      },
      { kind: 'html', blurs: [], element_meta: {}, html_meta: {}, html_ops: [] },
    ]);
    expect(s.blurred).toBe(5);
  });
  it('compte les images importées des étapes Avant / Après (non vérifiées)', () => {
    const s = gdprSummary([
      {
        kind: 'before_after',
        blurs: [],
        element_meta: {},
        options: {
          beforeAfter: {
            sources: { before: { kind: 'upload', name: 'ancien.png' }, after: { kind: 'step', stepId: 'x' } },
          },
        },
      },
    ]);
    expect(s.imported).toBe(1);
  });
  it('compte les zones floutées de la capture « Avant »', () => {
    const zone = { x: 0, y: 0, w: 0.1, h: 0.1 };
    const s = gdprSummary([
      { kind: 'before_after', blurs: [zone], before_blurs: [zone, zone], element_meta: {} },
    ]);
    expect(s.blurred).toBe(3);
  });
  it('REV-07 : images importées dans les étapes', () => {
    const s = gdprSummary([
      { kind: 'image', blurs: [], element_meta: { imported: true } },
      { kind: 'image', blurs: [], element_meta: { imported: true, pii: [] } },
      { kind: 'image', blurs: [], element_meta: {} },
    ]);
    expect(s.imported).toBe(2);
  });
  it('CR-02 : une image vérifiée à la main n’est plus comptée ; la première qui reste est donnée', () => {
    const seen = { imported: true, verifiedBy: 'u1', verifiedAt: '2026-12-26T14:05:00Z' };
    const s = gdprSummary([
      { kind: 'image', blurs: [], element_meta: seen },
      { kind: 'image', blurs: [], element_meta: { imported: true } },
    ]);
    expect([s.imported, s.importedOk, s.importedStep]).toEqual([1, 1, 2]);
  });
  it('L28 051 : image remplacée dans une capture HTML comptée comme importée', () => {
    const s = gdprSummary([
      {
        kind: 'html',
        blurs: [],
        element_meta: null,
        html_ops: [
          { id: 'a', sel: 'img', op: 'image', value: 'w/x.png', scope: 'step' },
          { id: 'b', sel: 'h1', op: 'text', value: 'Titre', scope: 'step' },
        ],
      },
    ] as never);
    expect(s.imported).toBe(1);
  });
});

describe('L49 : ligne du bilan (pages analysées)', async () => {
  const i18next = (await import('i18next')).default.createInstance();
  const fr = (await import('../../locales/fr.json')).default;
  await i18next.init({ lng: 'fr', resources: { fr: { translation: fr } } });
  const { securityLine } = await import('./GdprDialog');
  const line = (...s: Array<'safe' | 'removed' | 'partial'>) => securityLine(i18next.t, s);
  it('morceaux accordés, morceau nul omis, une seule page sans chiffre répété', () => {
    expect(line('safe', 'safe', 'removed')).toBe('3 pages analysées : 2 sûres, 1 avec éléments neutralisés');
    expect(line('safe', 'removed', 'removed')).toBe(
      '3 pages analysées : 1 sûre, 2 avec éléments neutralisés',
    );
    expect(line('safe', 'safe')).toBe('2 pages analysées : 2 sûres');
    expect(line('safe')).toBe('1 page analysée : sûre');
    expect(line('removed')).toBe('1 page analysée : avec éléments neutralisés');
  });
});

describe('atDomains (D20)', () => {
  it('nomme un domaine, ou plusieurs en français avec un @ devant chacun après le premier', () => {
    expect(atDomains(['ml-exemple.fr'])).toBe('ml-exemple.fr');
    expect(atDomains(['ml-exemple.fr', 'ml-voisine.fr'])).toBe('ml-exemple.fr et @ml-voisine.fr');
    expect(atDomains(['a.fr', 'b.fr', 'c.fr'])).toBe('a.fr, @b.fr et @c.fr');
  });

  it('étape avec défilement : signalée, sauf recadrée ou sans page entière', () => {
    const fullPage = { path: 'x/p.webp', width: 1280, height: 3000, top: 0, viewportHeight: 720 };
    const scroll = { type: 'scroll', direction: 'down', distance: 300, duration: 1.2 };
    const step = (options: Record<string, unknown>) =>
      ({ kind: 'image', blurs: [], element_meta: {}, options }) as unknown as Parameters<
        typeof gdprSummary
      >[0][number];
    expect(
      gdprSummary([
        step({ fullPage }),
        step({ fullPage, animation: scroll }),
        step({ fullPage, animation: scroll, crop: { x: 0, y: 0, w: 0.5, h: 1 } }),
        step({ animation: scroll }),
      ]).scrollSteps,
    ).toEqual([2]);
  });

  it('zones masquées sur la page entière : comptées si le visiteur voit la page', () => {
    const zone = { x: 0, y: 0.9, w: 0.5, h: 0.05 };
    const fullPage = {
      path: 'x/p.webp',
      width: 1280,
      height: 3000,
      top: 0,
      viewportHeight: 720,
      masks: [zone, zone],
    };
    const step = (options: Record<string, unknown>) =>
      ({ kind: 'image', blurs: [zone], element_meta: {}, options }) as unknown as Parameters<
        typeof gdprSummary
      >[0][number];
    const animation = { type: 'scroll', direction: 'down', distance: 300, duration: 1.2 };
    expect(gdprSummary([step({ fullPage, animation })])).toMatchObject({ pageZones: 2, blurred: 3 });
    expect(gdprSummary([step({ fullPage })])).toMatchObject({ pageZones: 0, blurred: 1 });
  });
});
