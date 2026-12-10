import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../lib/contrast';
import { FONTS } from '../pages/editor/styles/presets';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (theme: Record<string, unknown> = {}): EditSnapshot =>
  ({
    steps: [],
    hotspots: [],
    demo: { id: 'd1', settings: { locale: 'fr', theme, voice: { player: 'bubble' } } },
    media: [
      {
        id: 'm1',
        name: 'logo-acme.png',
        path: 'ws/logo-acme.png',
        mime: 'image/png',
        width: 200,
        height: 80,
        created_at: '',
      },
    ],
    publicUrl: (p: string) => `https://media.example/${p}`,
  }) as unknown as EditSnapshot;

const plan = (input: Record<string, unknown>, theme?: Record<string, unknown>) =>
  planEdit('set_theme', input, snap(theme));
const themeOf = (r: ReturnType<typeof plan>) =>
  r.ok
    ? ((r.edit.changes[0]!.after.settings as Record<string, unknown>).theme as Record<string, unknown>)
    : null;

describe('set_theme étendu (A3d, spec §3.4)', () => {
  it('contraste : couleur principale trop claire pour le texte des boutons → la plus proche qui passe, et la note', () => {
    const r = plan({ primary: '#F5A3C7' });
    const t = themeOf(r)!;
    expect(t.primary).not.toBe('#F5A3C7');
    expect(contrastRatio(t.primary as string, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    const note = r.ok ? r.edit.preview.find((l) => l.field === 'contrast') : undefined;
    const [field, asked, ratio, applied, ratio2, other] = note!.after.split('|');
    expect([field, asked, ratio, applied, other]).toEqual([
      'primary',
      '#F5A3C7',
      '1.9',
      t.primary,
      'onPrimary',
    ]);
    expect(Number(ratio2)).toBeGreaterThanOrEqual(4.5);
    // La note n'est pas comptée comme un changement
    expect(r.ok && r.edit.count).toBe(1);
  });

  it('contraste : texte sur bulles 4,5:1, points d’intérêt sur le fond 3:1 ; une couleur qui passe est gardée telle quelle', () => {
    const t1 = themeOf(plan({ text: '#DDDDDD' }))!;
    expect(contrastRatio(t1.text as string, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    const t2 = themeOf(plan({ hotspot: '#F0F4F8' }))!;
    expect(contrastRatio(t2.hotspot as string, '#EEF2F6')).toBeGreaterThanOrEqual(3);
    expect(themeOf(plan({ text: '#222222' }))!.text).toBe('#222222');
    // Les deux couleurs d'une paire demandées : le premier plan est corrigé, l'arrière-plan gardé
    const t3 = themeOf(plan({ surface: '#F5F5F5', text: '#FAFAFA' }))!;
    expect(t3.surface).toBe('#F5F5F5');
    expect(contrastRatio(t3.text as string, '#F5F5F5')).toBeGreaterThanOrEqual(4.5);
  });

  it('police, arrondis, « Pilule », fond dégradé : lignes de la carte en valeurs simples', () => {
    const r = plan({ font: 'Georgia', radius: 8, pillButtons: true, gradient: true }, { buttonRadius: 12 });
    const t = themeOf(r)!;
    expect(t).toMatchObject({
      fontFamily: FONTS[4],
      fontUrl: null,
      radius: 8,
      buttonRadius: 999,
      backgroundGradient: true,
    });
    expect(r.ok && r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['font', 'Plus Jakarta Sans', 'Georgia'],
      ['radius', '20', '8'],
      ['buttonRadius', '12', 'pill'],
      ['gradient', 'false', 'true'],
    ]);
    const back = plan({ buttonRadius: 8 }, { buttonRadius: 999 });
    expect(back.ok && back.edit.preview[0]).toMatchObject({
      field: 'buttonRadius',
      before: 'pill',
      after: '8',
    });
  });

  it('cadre du navigateur : clés données seulement, adresse saisie montrée en clair', () => {
    const r = plan({ frame: { style: 'dark', address: 'app.exemple.fr' } });
    expect(themeOf(r)!.frame).toMatchObject({ style: 'dark', address: 'app.exemple.fr', addressBar: true });
    expect(r.ok && r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['frameStyle', 'light', 'dark'],
      ['address', '', 'app.exemple.fr'],
    ]);
  });

  it('logo : image déjà dans la médiathèque, désignée par son identifiant ; inconnue refusée', () => {
    const r = plan({ logo: 'm1' });
    expect(themeOf(r)!.logoUrl).toBe('https://media.example/ws/logo-acme.png');
    expect(r.ok && r.edit.preview[0]).toMatchObject({ field: 'logo', before: '', after: 'logo-acme.png' });
    expect(plan({ logo: 'm9' })).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
  });

  it('police importée de la médiathèque : même réglage que l’onglet Design ; avec font, refusée ; inconnue refusée', () => {
    const fonts = [
      {
        id: 'f1',
        name: 'Marque.woff2',
        path: 'ws/marque.woff2',
        mime: 'font/woff2',
        width: null,
        height: null,
        created_at: '',
      },
    ];
    const s = { ...snap(), fonts } as EditSnapshot;
    const r = planEdit('set_theme', { fontMedia: 'f1' }, s);
    expect(themeOf(r)).toMatchObject({
      fontUrl: 'https://media.example/ws/marque.woff2',
      fontFamily: "'TutoClick Media', system-ui, sans-serif",
    });
    expect(r.ok && r.edit.preview[0]).toMatchObject({
      field: 'font',
      before: 'Plus Jakarta Sans',
      after: 'Marque',
    });
    // Revenir à une police de Design depuis la police importée : la ligne nomme la police importée
    const back = planEdit('set_theme', { font: 'Inter' }, {
      ...s,
      demo: { id: 'd1', settings: { theme: themeOf(r) } },
    } as EditSnapshot);
    expect(back.ok && back.edit.preview[0]).toMatchObject({
      field: 'font',
      before: 'Marque',
      after: 'Inter',
    });
    expect(themeOf(back)).toMatchObject({ fontUrl: null, fontFamily: FONTS[2] });
    // Nom vide une fois l'extension retirée : le libellé de l'onglet Design (« Police de la médiathèque »)
    const bare = { ...s, fonts: [{ ...fonts[0]!, name: '.woff2' }] } as EditSnapshot;
    const r2 = planEdit('set_theme', { fontMedia: 'f1' }, bare);
    expect(r2.ok && r2.edit.preview[0]?.after).toBe('media');
    expect(planEdit('set_theme', { fontMedia: 'f9' }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('set_theme', { fontMedia: 'f1', font: 'Inter' }, s)).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });

  it('refus : clé inconnue, couleur ou police invalide, « Pilule » et arrondi donnés ensemble ; rien qui change', () => {
    for (const input of [
      { showBranding: false },
      { primary: 'rouge' },
      { font: 'Comic Sans' },
      { pillButtons: true, buttonRadius: 4 },
      { radius: 40 },
      { frame: { style: 'néon' } },
    ])
      expect(plan(input)).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(plan({ primary: '#a3195b', radius: 20 })).toEqual({ ok: false, code: 'NO_CHANGE' });
  });

  it('le reste des réglages et du thème est gardé', () => {
    const r = plan({ background: '#F8FAFC' }, { primary: '#123456', showBranding: false });
    expect(r.ok && r.edit.changes[0]!.after.settings).toEqual({
      locale: 'fr',
      theme: { primary: '#123456', showBranding: false, background: '#F8FAFC' },
      voice: { player: 'bubble' },
    });
  });
});
