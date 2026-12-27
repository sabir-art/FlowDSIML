import { describe, expect, it } from 'vitest';
import { manifestSchema } from '@flowdsiml/manifest';
import { publishDiff } from './publishDiff';

const img = { url: 'a.webp', width: 1280, height: 800 };
const hs = (id: string, title: string, x = 0.1) => ({ id, x, y: 0.1, w: 0.1, h: 0.1, title });
const manifest = (over: Record<string, unknown>) => ({
  schemaVersion: 1,
  demoId: 'd',
  versionId: 'v',
  workspaceId: 'w',
  title: 'Démo',
  publishedAt: '2026-12-03T09:00:00Z',
  theme: {},
  steps: [
    { id: 's1', kind: 'image', image: img, title: 'Accueil', hotspots: [hs('h1', 'Ici')] },
    { id: 's2', kind: 'image', image: img, title: 'Liste', hotspots: [hs('h2', 'Là')] },
    { id: 's3', kind: 'image', image: img, title: 'Fin' },
  ],
  ...over,
});
const live = (over: Record<string, unknown> = {}) => ({
  manifest: manifest(over),
  publishedAt: '2026-12-03T09:00:00Z',
});
const draft = (over: Record<string, unknown> = {}) => manifestSchema.parse(manifest(over));

describe('résumé des différences avec la version en ligne', () => {
  it('première publication : le nombre d’étapes', () => {
    expect(publishDiff(null, draft())).toEqual({ kind: 'first', steps: 3 });
  });

  it('rien de changé', () => {
    expect(publishDiff(live(), draft())).toEqual({ kind: 'same', at: '2026-12-03T09:00:00Z' });
  });

  it('logo publié sous le nom de sa copie : rien de changé ; un autre logo : changé', () => {
    const base = 'https://x.example/storage/v1/object/public';
    const online = live({ theme: { logoUrl: `${base}/published/d/assets/logo-l1-c1.webp` } });
    const as = (n: string) => draft({ theme: { logoUrl: `${base}/branding/w/${n}.jpg` } });
    expect(publishDiff(online, as('l1')).kind).toBe('same');
    expect(publishDiff(online, as('l2')).kind).toBe('changes');
  });

  it('manifeste illisible : comparaison impossible', () => {
    expect(publishDiff({ manifest: { nope: true }, publishedAt: 'x' }, draft())).toEqual({ kind: 'error' });
  });

  it('étapes, bulles, titres, thème, lecteur : lignes dans l’ordre, total des éléments', () => {
    const d = publishDiff(
      live(),
      draft({
        theme: { primary: '#000000', radius: 8 },
        voice: { captions: false, player: 'bubble', orbLook: 'aura', orbPlace: 'auto' },
        steps: [
          { id: 's2', kind: 'image', image: img, title: 'Liste', hotspots: [hs('h2', 'Là', 0.5)] },
          {
            id: 's1',
            kind: 'image',
            image: img,
            title: 'Accueil v2',
            body: 'Nouveau',
            hotspots: [hs('h1', 'Ici')],
          },
          { id: 's4', kind: 'image', image: img, title: 'Exporter' },
        ],
      }),
    );
    expect(d.kind === 'changes' && d.lines).toEqual([
      { key: 'stepsAdded', tone: 'add', count: 1, target: { kind: 'step', n: 3, title: 'Exporter' } },
      { key: 'stepsRemoved', tone: 'del', count: 1, target: { kind: 'step', n: 3, title: 'Fin' } },
      { key: 'stepsMoved', tone: 'mov', count: 2 },
      { key: 'bubbles', tone: 'mod', count: 1, target: { kind: 'steps', list: [1] } },
      { key: 'titles', tone: 'mod', count: 1, target: { kind: 'steps', list: [2] } },
      { key: 'texts', tone: 'mod', count: 1, target: { kind: 'steps', list: [2] } },
      { key: 'theme', tone: 'mod', count: 1, target: { kind: 'keys', keys: ['primary', 'radius'] } },
      { key: 'player', tone: 'mod', count: 1, target: { kind: 'keys', keys: ['captions'] } },
    ]);
    expect(d.kind === 'changes' && d.total).toBe(9);
  });

  it('zones floutées, quiz, chapitres', () => {
    const q = (id: string, prompt: string) => ({ id, type: 'single', prompt, answers: [] });
    const d = publishDiff(
      live({
        chapters: [{ id: 'c1', title: 'Vente' }],
        quiz: { questions: [q('q1', 'A ?'), q('q2', 'B ?')] },
      }),
      draft({
        chapters: [{ id: 'c1', title: 'Ventes' }],
        quiz: { questions: [q('q1', 'A ?'), q('q3', 'C ?')] },
        steps: [
          {
            id: 's1',
            kind: 'image',
            image: img,
            title: 'Accueil',
            hotspots: [hs('h1', 'Ici')],
            blurs: [{ x: 0, y: 0, w: 0.2, h: 0.1 }],
          },
          { id: 's2', kind: 'image', image: img, title: 'Liste', hotspots: [hs('h2', 'Là')] },
          { id: 's3', kind: 'image', image: img, title: 'Fin' },
        ],
      }),
    );
    expect(d.kind === 'changes' && d.lines.map((l) => [l.key, l.count])).toEqual([
      ['chaptersChanged', 1],
      ['blursAdded', 1],
      ['quizAdded', 1],
      ['quizRemoved', 1],
    ]);
  });
});
