// @vitest-environment jsdom
/**
 * Rendu des étapes partagé entre le lecteur et l'éditeur : police de la médiathèque (aucune injection CSS),
 * bulle près des bords, zones Spotlight (la bulle ne recouvre jamais la zone éclairée), pied d'une étape
 * « Fenêtre » qui passe l'aide sous les boutons quand elle ne tient plus sur une ligne.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { boxStyle, fontFaceCss, spotlightAnchor, stackWindowHint, tipClass, type Box } from './index';

describe('fontFaceCss : police importée, jamais d’injection CSS', () => {
  it('WOFF2 en https : règle @font-face', () => {
    expect(fontFaceCss({ fontUrl: 'https://cdn.example/police.woff2' })).toBe(
      "@font-face{font-family:'TutoClick Media';src:url(\"https://cdn.example/police.woff2\") format('woff2');font-display:swap}",
    );
  });

  it.each([
    ['absente', null],
    ['http', 'http://cdn.example/police.woff2'],
    ['guillemet', 'https://cdn.example/a".woff2'],
    ['parenthèse', 'https://cdn.example/a).woff2'],
    ['accolade de sortie', 'https://cdn.example/a);}body{display:none'],
    ['espace', 'https://cdn.example/a b.woff2'],
    ['chevron', 'https://cdn.example/<style>'],
    ['javascript', 'javascript:alert(1)'],
  ])('adresse refusée (%s) : chaîne vide', (_n, fontUrl) => {
    expect(fontFaceCss({ fontUrl: fontUrl as string | null })).toBe('');
  });
});

describe('tipClass : bulle décalée près des bords', () => {
  it('près du bord droit : décalée à gauche ; au centre : rien', () => {
    expect(tipClass({ x: 0.85, y: 0.1, w: 0.05, h: 0.05 }, 'bottom')).toBe(
      'p-tip p-tip-bottom p-tip-shift-l',
    );
    expect(tipClass({ x: 0.45, y: 0.1, w: 0.1, h: 0.05 }, 'bottom')).toBe('p-tip p-tip-bottom');
  });

  it('à gauche ou à droite d’une zone : jamais de décalage horizontal', () => {
    expect(tipClass({ x: 0.9, y: 0.5, w: 0.05, h: 0.05 }, 'left')).toBe('p-tip p-tip-left');
  });
});

describe('boxStyle : zone Spotlight en pourcentages', () => {
  it('fractions vers pourcentages, arrondis au millième', () => {
    expect(boxStyle({ x: 0.1, y: 0.25, w: 0.333333, h: 0.5 })).toEqual({
      left: '10%',
      top: '25%',
      width: '33.333%',
      height: '50%',
    });
  });
});

describe('spotlightAnchor : la bulle s’ancre au bord de la zone, jamais dessus', () => {
  const zone: Box = { x: 0.3, y: 0.3, w: 0.2, h: 0.1 };
  const inside = (p: { x: number; y: number }) =>
    p.x > zone.x && p.x < zone.x + zone.w && p.y > zone.y && p.y < zone.y + zone.h;
  const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

  it.each([
    ['top', { x: 0.4, y: 0.3 }],
    ['bottom', { x: 0.4, y: 0.4 }],
    ['left', { x: 0.3, y: 0.35 }],
    ['right', { x: 0.5, y: 0.35 }],
  ] as const)('%s : point d’ancrage sur le bord correspondant', (placement, edge) => {
    const { box, placement: p } = spotlightAnchor(zone, placement);
    expect(p).toBe(placement);
    const c = center(box);
    expect(c.x).toBeCloseTo(edge.x, 6);
    expect(c.y).toBeCloseTo(edge.y, 6);
    expect(inside(c)).toBe(false);
    expect(box.w).toBeLessThan(0.001);
  });

  it('placement automatique : résolu comme pour une bulle classique, autres champs gardés', () => {
    const z = { ...zone, id: 'h1' };
    const { box, placement } = spotlightAnchor(z, 'auto');
    expect(placement).toBe('bottom');
    expect(box.id).toBe('h1');
  });
});

describe('stackWindowHint : aide sous les boutons quand la ligne déborde (EXT-02 §6.1)', () => {
  afterEach(() => vi.restoreAllMocks());
  const foot = (width: number) => {
    const f = document.createElement('div');
    f.innerHTML = '<span>Aide</span><div class="btns"></div>';
    Object.defineProperty(f, 'clientWidth', { value: width });
    vi.spyOn(f.lastElementChild!, 'getBoundingClientRect').mockReturnValue({ width: 120 } as DOMRect);
    return f;
  };
  // jsdom ne mesure pas le texte (Range sans getBoundingClientRect) : la plage rend la largeur voulue
  const textWidth = (w: number) =>
    vi.spyOn(document, 'createRange').mockReturnValue({
      selectNodeContents: () => undefined,
      getBoundingClientRect: () => ({ width: w }) as DOMRect,
    } as unknown as Range);

  it('tout tient sur une ligne : pas empilé', () => {
    textWidth(200);
    const f = foot(400);
    expect(stackWindowHint(f)).toBe(false);
    expect(f.classList.contains('is-stacked')).toBe(false);
  });

  it('aide + 8 px + boutons plus larges que le pied : empilé', () => {
    textWidth(300);
    const f = foot(400);
    expect(stackWindowHint(f)).toBe(true);
    expect(f.classList.contains('is-stacked')).toBe(true);
  });

  it('déjà empilé : largeur mesurée en 12 px, ramenée à 13 px (pas d’aller-retour)', () => {
    textWidth(250);
    const f = foot(380);
    f.classList.add('is-stacked');
    // 250 × 13/12 ≈ 270,8 ; + 8 + 120 = 398,8 > 380 : reste empilé
    expect(stackWindowHint(f)).toBe(true);
  });

  it('pied sans aide ou sans boutons : rien', () => {
    const f = document.createElement('div');
    f.innerHTML = '<span>seul</span>';
    expect(stackWindowHint(f)).toBe(false);
  });
});
