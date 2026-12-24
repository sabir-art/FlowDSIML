import { describe, expect, it } from 'vitest';
import { LIVE_BYTES_MAX, isLive, liveTitle, parseLive, withThumbs } from './live';

const APP = 'https://app.exemple.example';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('parseLive : origine exacte et schéma strict', () => {
  it('les trois messages valides', () => {
    expect(parseLive({ type: 'fd:live', v: 1, demoId: null, have: [id(1)] }, APP, APP)).toEqual({
      ok: true,
      req: { type: 'fd:live', demoId: null, have: [id(1)] },
    });
    expect(parseLive({ type: 'fd:live-image', v: 1, id: id(2) }, APP, APP)).toEqual({
      ok: true,
      req: { type: 'fd:live-image', id: id(2) },
    });
    expect(parseLive({ type: 'fd:live-focus', v: 1 }, APP, APP)).toEqual({
      ok: true,
      req: { type: 'fd:live-focus' },
    });
  });
  it('autre origine : refus, même pour un message valide', () => {
    for (const from of ['https://ailleurs.example', `${APP}.evil.example`, undefined])
      expect(parseLive({ type: 'fd:live-focus', v: 1 }, from, APP)).toEqual({ ok: false, error: 'origin' });
  });
  it('clé en trop, en moins, mauvais type, identifiant mal formé, trop d’identifiants', () => {
    const bad = [
      { type: 'fd:live', v: 1, demoId: null, have: [], extra: 1 },
      { type: 'fd:live', v: 1, demoId: null },
      { type: 'fd:live', v: 2, demoId: null, have: [] },
      { type: 'fd:live', v: 1, demoId: 'x', have: [] },
      { type: 'fd:live', v: 1, demoId: null, have: ['x'] },
      { type: 'fd:live', v: 1, demoId: null, have: Array.from({ length: 201 }, (_, i) => id(i)) },
      { type: 'fd:live-image', v: 1, id: '../secret' },
      { type: 'fd:live-focus', v: 1, id: id(1) },
    ];
    for (const m of bad) expect(parseLive(m, APP, APP)).toEqual({ ok: false, error: 'schema' });
  });
  it('isLive ne reconnaît que ce contrat', () => {
    expect(isLive({ type: 'fd:live' })).toBe(true);
    expect(isLive({ type: 'fd:live-image' })).toBe(true);
    expect(isLive({ type: 'fd:add-status' })).toBe(false);
    expect(isLive(null)).toBe(false);
  });
});

describe('withThumbs : vignettes manquantes seulement, bornées', () => {
  const steps = Array.from({ length: 25 }, (_, i) => ({ id: id(i), title: `Étape ${i + 1}` }));
  it('pas de vignette pour une étape que l’app a déjà ; 20 au plus par réponse', async () => {
    const out = await withThumbs(steps, [id(0), id(1)], async () => 'data:image/webp;base64,AAAA');
    expect(out.map((s) => s.id)).toEqual(steps.map((s) => s.id));
    expect(out[0]!.thumb).toBeUndefined();
    expect(out.filter((s) => s.thumb).length).toBe(20);
    expect(out[22]!.thumb).toBeUndefined();
  });
  it('1 Mo au plus : la vignette qui ferait dépasser attend le message suivant', async () => {
    const big = 'x'.repeat(LIVE_BYTES_MAX / 2 + 10);
    const out = await withThumbs(steps.slice(0, 3), [], async () => big);
    expect(out.map((s) => !!s.thumb)).toEqual([true, false, false]);
  });
  it('étape sans image (HTML) : pas de vignette, l’étape reste dans la liste', async () => {
    const out = await withThumbs(steps.slice(0, 2), [], async () => null);
    expect(out).toEqual([
      { id: id(0), title: 'Étape 1' },
      { id: id(1), title: 'Étape 2' },
    ]);
  });
});

describe('liveTitle', () => {
  it('titre de la page, nettoyé', () => {
    expect(liveTitle('  Liste   des clients ', 3)).toBe('Liste des clients');
  });
  it('donnée personnelle reconnue, ou titre vide : « Étape n »', () => {
    expect(liveTitle('Fiche de camille.martin@acme.example', 2)).toBe('Étape 2');
    expect(liveTitle('', 4)).toBe('Étape 4');
    expect(liveTitle(undefined, 1)).toBe('Étape 1');
  });
});

describe('lot 23 : le compte de l’app accompagne les messages fd:live', () => {
  const moi = '99999999-9999-4999-8999-999999999999';
  it('champ « user » accepté sur les trois messages, et rendu avec la demande', () => {
    expect(parseLive({ type: 'fd:live', v: 1, demoId: null, have: [], user: moi }, APP, APP)).toEqual({
      ok: true,
      req: { type: 'fd:live', demoId: null, have: [], user: moi },
    });
    expect(parseLive({ type: 'fd:live-image', v: 1, id: id(2), user: moi }, APP, APP)).toEqual({
      ok: true,
      req: { type: 'fd:live-image', id: id(2), user: moi },
    });
    expect(parseLive({ type: 'fd:live-focus', v: 1, user: moi }, APP, APP)).toEqual({
      ok: true,
      req: { type: 'fd:live-focus', user: moi },
    });
  });
  it('« user » mal formé, ou toute autre clé en plus : refus', () => {
    expect(parseLive({ type: 'fd:live', v: 1, demoId: null, have: [], user: 'moi' }, APP, APP)).toEqual({
      ok: false,
      error: 'schema',
    });
    expect(parseLive({ type: 'fd:live-focus', v: 1, user: null }, APP, APP)).toEqual({
      ok: false,
      error: 'schema',
    });
    expect(parseLive({ type: 'fd:live-focus', v: 1, user: moi, email: 'a@acme.example' }, APP, APP)).toEqual({
      ok: false,
      error: 'schema',
    });
  });
});
