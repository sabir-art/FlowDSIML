import { describe, expect, it } from 'vitest';
import { runReadTool, type DemoSnapshot } from './agentTools';

const demo: DemoSnapshot = {
  title: 'Démo CRM',
  steps: [
    {
      id: 's2',
      position: 1,
      kind: 'image',
      title: 'Écran 2',
      body: null,
      chapter_id: 'c1',
      page_title: 'Opportunités',
    },
    {
      id: 's1',
      position: 0,
      kind: 'image',
      title: 'Écran 1',
      body: 'Bienvenue',
      chapter_id: null,
      page_title: null,
    },
  ],
  chapters: [{ id: 'c1', position: 0, title: 'Vente' }],
  hotspots: [
    { id: 'h2', step_id: 's2', position: 1, title: 'Deux', body: 'b' },
    { id: 'h1', step_id: 's2', position: 0, title: 'Un', body: 'a' },
  ],
  settings: { locale: 'fr', captions: true, password: 'secret-fictif', accessToken: 'x' },
};
const parse = (r: { content: string }) => JSON.parse(r.content);

describe('AGENT-01 A2b : outils de lecture dans le navigateur', () => {
  it('plan de la démo, dans l’ordre, avec les chapitres', () => {
    expect(parse(runReadTool('get_demo_outline', {}, demo))).toEqual({
      title: 'Démo CRM',
      steps: [
        { n: 1, id: 's1', kind: 'image', title: 'Écran 1', chapter: null },
        { n: 2, id: 's2', kind: 'image', title: 'Écran 2', chapter: 'Vente' },
      ],
      // A3b : identifiants pour les modifications de structure
      chapters: [{ id: 'c1', title: 'Vente' }],
      quiz: [],
      forms: [],
    });
  });

  it('étape par numéro ou par identifiant, bulles dans l’ordre ; étape inconnue : erreur', () => {
    const r = parse(runReadTool('get_step', { step: '2' }, demo));
    expect(r).toMatchObject({ n: 2, title: 'Écran 2', page: 'Opportunités' });
    expect(r.bubbles.map((b: { title: string }) => b.title)).toEqual(['Un', 'Deux']);
    // A3a : identifiants pour les modifications (étape, bulles, textes non vides)
    expect([r.id, r.bubbles[0].id]).toEqual(['s2', 'h1']);
    expect(r.texts.map((x: { id: string }) => x.id)).toContain('h:h1:body');
    expect(parse(runReadTool('get_step', { step: 's1' }, demo)).n).toBe(1);
    expect(runReadTool('get_step', { step: '9' }, demo)).toEqual({
      content: '{"error":"UNKNOWN_STEP"}',
      isError: true,
    });
  });

  it('publication : « Vérifier » et différences rendus tels quels ; version en ligne pas encore lue : NOT_READY', () => {
    const check = { canPublish: true, blocking: null, toComplete: [], branching: {} };
    expect(parse(runReadTool('check_demo', {}, { ...demo, check: () => check }))).toEqual(check);
    expect(runReadTool('get_publish_diff', {}, { ...demo, diff: () => null }).isError).toBe(true);
    expect(
      parse(runReadTool('get_publish_diff', {}, { ...demo, diff: () => ({ published: false }) })),
    ).toEqual({
      published: false,
    });
  });

  it('médiathèque : identifiant, nom et taille seulement ; pas encore lue : NOT_READY', () => {
    const rows = [{ id: 'm1', name: 'Écran CRM.png', width: 1280, height: 800, path: 'ws/m1.png' }];
    expect(parse(runReadTool('list_media', {}, { ...demo, media: () => rows }))).toEqual({
      images: [{ id: 'm1', name: 'Écran CRM.png', width: 1280, height: 800 }],
      fonts: [],
    });
    // A3d : polices importées, identifiant, nom et date d'import seulement (jamais le chemin)
    const fonts = [
      { id: 'f1', name: 'Marque.woff2', path: 'ws/f1.woff2', created_at: '2026-12-03T10:00:00Z' },
    ];
    expect(
      parse(runReadTool('list_media', {}, { ...demo, media: () => rows, fonts: () => fonts })).fonts,
    ).toEqual([{ id: 'f1', name: 'Marque.woff2', imported: '2026-12-03' }]);
    expect(runReadTool('list_media', {}, { ...demo, media: () => null }).isError).toBe(true);
  });

  it('réglages : jamais de mot de passe ni de jeton', () => {
    expect(parse(runReadTool('get_settings', {}, demo))).toEqual({ locale: 'fr', captions: true });
  });

  it('outil pas encore livré : NOT_YET ; dialogue sans effet', () => {
    expect(runReadTool('get_analytics_summary', {}, demo).isError).toBe(true);
    expect(parse(runReadTool('propose_plan', { steps: ['a'] }, demo))).toEqual({ ok: true });
  });

  it('plan de la démo : formulaires (delete_form), titre, champs et étapes qui l’affichent', () => {
    const d: DemoSnapshot = {
      ...demo,
      steps: demo.steps.map((x) => (x.id === 's2' ? { ...x, gate_form_id: 'f1' } : x)),
      forms: [{ id: 'f1', title: 'Accédez à la démo', fields: [{ key: 'email' }, { key: 'nom' }] }],
    };
    const r = JSON.parse(runReadTool('get_demo_outline', {}, d).content) as { forms: unknown };
    expect(r.forms).toEqual([
      {
        id: 'f1',
        title: 'Accédez à la démo',
        fields: 2,
        steps: [2],
        fieldList: [
          { key: 'email', label: '', type: 'text', required: false },
          { key: 'nom', label: '', type: 'text', required: false },
        ],
      },
    ]);
  });
});
