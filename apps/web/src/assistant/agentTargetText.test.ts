import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import fr from '../locales/fr.json';
import en from '../locales/en.json';
import { whereOf } from './agentHotspotTarget';
import { spotAlt, targetText, whereText } from './agentTargetText';

/** t() minimal sur les fichiers de textes (gabarits {{x}}), sans i18next. */
const tOf = (dict: unknown) =>
  ((key: string, vars: Record<string, string> = {}) => {
    const v = key.split('.').reduce<unknown>((n, k) => (n as Record<string, unknown>)?.[k], dict);
    return String(v).replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
  }) as unknown as TFunction;
const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('AGENT-01 (b) : textes de l’élément visé', () => {
  it('position en mots : tiers du centre de la boîte', () => {
    expect(whereOf({ x: 0.8, y: 0.05, w: 0.1, h: 0.04 })).toEqual({ v: 'top', h: 'right' });
    expect(whereOf({ x: 0.4, y: 0.45, w: 0.2, h: 0.1 })).toEqual({ v: 'middle', h: 'center' });
    expect(whereOf({ x: 0, y: 0.9, w: 0.1, h: 0.05 })).toEqual({ v: 'bottom', h: 'left' });
  });
  it('français : « Sur : bouton « Exporter » », « En haut à droite de l’écran », « Au centre de l’écran »', () => {
    const t = tOf(fr);
    expect(sp(targetText(t, '|el|button|Exporter'))).toBe('Sur : bouton « Exporter »');
    expect(sp(targetText(t, '|el|other|Tableau de bord'))).toBe('Sur : « Tableau de bord »');
    expect(sp(targetText(t, '|el|radio|Mensuel'))).toBe('Sur : « Mensuel »');
    expect(sp(targetText(t, '|el|link|A | B'))).toBe('Sur : lien « A | B »');
    expect(whereText(t, 'top|right')).toBe('En haut à droite de l’écran');
    expect(whereText(t, 'middle|center')).toBe('Au centre de l’écran');
  });
  it('anglais : “On: button “Export””, “At the top right of the screen”', () => {
    const t = tOf(en);
    expect(targetText(t, '|el|button|Export')).toBe('On: button “Export”');
    expect(targetText(t, '|el|combobox|Plan')).toBe('On: drop-down “Plan”');
    expect(whereText(t, 'top|right')).toBe('At the top right of the screen');
    expect(whereText(t, 'middle|center')).toBe('In the centre of the screen');
  });
  it('alt de la vignette : la cible entière, position en minuscule', () => {
    expect(sp(spotAlt(tOf(fr), 3, '|el|button|Exporter', 'top|right'))).toBe(
      'Étape 3, bulle posée sur le bouton « Exporter », en haut à droite de l’écran',
    );
    expect(sp(spotAlt(tOf(fr), 2, '|el|other|Tableau de bord', 'middle|center'))).toBe(
      'Étape 2, bulle posée sur « Tableau de bord », au centre de l’écran',
    );
    expect(sp(spotAlt(tOf(fr), 1, '|clicked', 'bottom|left'))).toBe(
      'Étape 1, bulle posée sur l’élément cliqué à la capture, en bas à gauche de l’écran',
    );
    expect(spotAlt(tOf(en), 3, '|el|button|Export', 'top|right')).toBe(
      'Step 3, bubble placed on the “Export” button, at the top right of the screen',
    );
  });
});
