import { describe, expect, it } from 'vitest';
import i18next, { type TFunction } from 'i18next';
import fr from '../locales/fr.json';
import en from '../locales/en.json';
import { declineNote, declineOf, noteTitleKey, type Decline } from './agentNotes';
import { pickOf, seenLabels, targetCase } from './agentTargetReply';
import { targetQuestionText, placeText } from './AgentTargetQuestion';

/** Vrai i18next (pluriels compris), sans échappement, comme l'app. */
async function tFor(lng: 'fr' | 'en'): Promise<TFunction> {
  const i = i18next.createInstance();
  await i.init({
    lng,
    resources: { fr: { translation: fr }, en: { translation: en } },
    interpolation: { escapeValue: false },
  });
  return i.t;
}
const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

const clicked = {
  tag: 'BUTTON',
  label: 'Nouvelle opportunité',
  element: { left: 128, top: 80, width: 256, height: 40 },
  viewport: { width: 1280, height: 800 },
};
const T = (id: string, x: number, y: number, label: string, role = 'button') => ({
  id,
  rect: { x, y, w: 0.1, h: 0.04 },
  label,
  role,
});
const base = [
  T('t1', 0.8, 0.05, 'Exporter'),
  T('t2', 0.05, 0.3, 'Factures', 'link'),
  T('t3', 0.8, 0.45, 'Modifier'),
  T('t4', 0.05, 0.45, 'Modifier'),
  T('t6', 0.4, 0.9, 'Paramètres', 'tab'),
];
const stepWith = (targets: unknown[], extra: Record<string, unknown> = {}) => ({
  id: 's1',
  kind: 'image',
  element_meta: { ...clicked, targets },
  ...extra,
});

/** Texte de la note d'un refus `not_found` recalculé sur l'étape, comme useAgentRun. */
function notFoundText(t: TFunction, step: ReturnType<typeof stepWith>, query: string): string {
  const d = declineOf({ kind: 'not_found', step: 1, query });
  const c = targetCase(step, d.query ?? '');
  const note = declineNote({ ...d, kind: c.kind, list: c.list } as Decline, false);
  return t(noteTitleKey(note), note.params);
}

describe('AGENT-01 (b) : élément introuvable', () => {
  it('« Je ne trouve pas … » avec au plus 8 éléments vus, les plus proches d’abord', async () => {
    const t = await tFor('fr');
    const many = [
      ...base,
      ...[1, 2, 3, 4, 5].map((i) => T(`t${10 + i}`, 0.1 * i, 0.7, `Menu ${i}`, 'menuitem')),
    ];
    const step = stepWith(many);
    expect(seenLabels(step, 'Paramètres avancés')[0]).toBe('Paramètres');
    expect(seenLabels(step, 'x')).toHaveLength(8);
    // Libellés distincts : « Modifier » une seule fois
    expect(seenLabels(step, 'x').filter((l) => l === 'Modifier')).toHaveLength(1);
    expect(sp(notFoundText(t, stepWith(base), 'Aide'))).toBe(
      'Je ne trouve pas « Aide » sur cette capture. Les éléments que je vois : Nouvelle opportunité, Exporter, Factures, Modifier, Paramètres.',
    );
    const tEn = await tFor('en');
    expect(notFoundText(tEn, stepWith(base), 'Help')).toBe(
      'I can’t find “Help” on this capture. The elements I can see: Nouvelle opportunité, Exporter, Factures, Modifier, Paramètres.',
    );
  });

  it('élément flouté ou avec une donnée personnelle : réponse identique, au caractère près, à un élément absent', async () => {
    for (const lng of ['fr', 'en'] as const) {
      const t = await tFor(lng);
      const absent = notFoundText(t, stepWith(base), 'Jean Martin');
      // Le même élément, présent mais sous un flou ajouté dans l'éditeur
      const blurred = notFoundText(
        t,
        stepWith([...base, T('t9', 0.05, 0.6, 'Jean Martin', 'link')], {
          blurs: [{ x: 0, y: 0.55, w: 0.3, h: 0.1 }],
        }),
        'Jean Martin',
      );
      // Un libellé avec une adresse e-mail (fictive), retiré pour donnée personnelle
      const absentMail = notFoundText(t, stepWith(base), 'Écrire à camille@exemple.fr');
      const personal = notFoundText(
        t,
        stepWith([...base, T('t9', 0.5, 0.6, 'Écrire à camille@exemple.fr')]),
        'Écrire à camille@exemple.fr',
      );
      expect(blurred).toBe(absent);
      expect(personal).toBe(absentMail);
      // Jamais proposés en choix rapide
      const s = stepWith([...base, T('t9', 0.05, 0.6, 'Modifier')], {
        blurs: [{ x: 0, y: 0.55, w: 0.3, h: 0.1 }],
      });
      expect(pickOf(s, ['t3', 't4', 't9'])?.options.map((o) => o.id)).toEqual(['t3', 't4']);
    }
  });

  it('hors du cadrage, ancienne capture, sans éléments : la phrase fixe de l’app', async () => {
    const t = await tFor('fr');
    const text = (step: Parameters<typeof targetCase>[0], query: string, n = 3) => {
      const c = targetCase(step, query);
      const note = declineNote(
        { ...declineOf({ kind: 'not_found', step: n, query }), ...c } as Decline,
        false,
      );
      return sp(t(noteTitleKey(note), note.params));
    };
    // Cadrage sur la moitié gauche : « Exporter » (à droite) en sort
    const cropped = stepWith(base, { options: { crop: { x: 0, y: 0, w: 0.5, h: 1 } } });
    expect(text(cropped, 'exporter')).toBe(
      'Cet élément est en dehors du cadrage de l’étape 3. Modifiez le cadrage, ou choisissez un autre élément.',
    );
    // Ancienne capture : l'élément cliqué seulement
    expect(text({ id: 's2', kind: 'image', element_meta: clicked }, 'Exporter')).toMatch(
      /^Cette capture a été faite avant que TutoClick relève les éléments de la page : je ne peux viser que l’élément cliqué\./,
    );
    // Image importée et vidéo
    const none = 'Cette étape n’a pas d’éléments relevés. Placez la bulle vous-même.';
    expect(text({ id: 's3', kind: 'image', element_meta: null }, 'Exporter')).toBe(none);
    expect(text({ id: 's4', kind: 'video' }, 'Exporter')).toBe(none);
    expect(text(undefined, 'Exporter')).toBe(none);
  });
});

describe('AGENT-01 (b) : plusieurs éléments, « Lequel ? »', () => {
  it('2 boutons « Modifier » : question et 2 choix rapides avec leur position', async () => {
    const t = await tFor('fr');
    const pick = pickOf(stepWith(base), ['t3', 't4', 'inconnu']);
    expect(sp(targetQuestionText(t, pick))).toBe('Il y a 2 boutons « Modifier » sur cette capture. Lequel ?');
    expect(pick?.options.map((o) => `${o.label} · ${placeText(t, o.v, o.h)}`)).toEqual([
      'Modifier · au milieu à droite',
      'Modifier · au milieu à gauche',
    ]);
    const tEn = await tFor('en');
    expect(targetQuestionText(tEn, pick)).toBe('There are 2 “Modifier” buttons on this capture. Which one?');
  });

  it('4 homonymes : « Précisez où il se trouve sur l’écran. », sans choix ; rôles mêlés : « éléments »', async () => {
    const t = await tFor('fr');
    const four = stepWith([0.1, 0.3, 0.5, 0.7].map((x, i) => T(`t${i + 1}`, x, 0.5, 'Modifier')));
    const pick = pickOf(four, ['t1', 't2', 't3', 't4']);
    expect(pick?.options).toEqual([]);
    expect(sp(targetQuestionText(t, pick))).toBe(
      'Il y a 4 boutons « Modifier » sur cette capture. Lequel ? Précisez où il se trouve sur l’écran.',
    );
    const mixed = stepWith([T('t1', 0.1, 0.1, 'Aide', 'link'), T('t2', 0.8, 0.1, 'Aide')]);
    expect(sp(targetQuestionText(t, pickOf(mixed, ['t1', 't2'])))).toBe(
      'Il y a 2 éléments « Aide » sur cette capture. Lequel ?',
    );
    const cases = stepWith([
      T('t1', 0.1, 0.1, 'Accepter', 'checkbox'),
      T('t2', 0.8, 0.1, 'Accepter', 'checkbox'),
    ]);
    expect(sp(targetQuestionText(t, pickOf(cases, ['t1', 't2'])))).toBe(
      'Il y a 2 cases « Accepter » sur cette capture. Laquelle ?',
    );
    // Une seule cible connue : pas d'homonymes
    expect(pickOf(stepWith(base), ['t1'])).toBeNull();
  });
});
