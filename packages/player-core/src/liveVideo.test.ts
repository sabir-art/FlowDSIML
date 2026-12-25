/**
 * Vidéos d'une page vivante (spec vivant-video) : ce qui peut entrer dans le cadre vidéo du lecteur. Le parcours dans
 * un vrai navigateur est vérifié par apps/web/e2e/vivant-video.e2e.cjs.
 */
import { describe, expect, it } from 'vitest';
import { FRAME_SOURCES } from './liveFrames';
import { buildSrcdoc, parseFromFrame, thumbSrcdoc } from './htmlFrame';
import {
  MAX_VIDEOS,
  STAY_NOTES,
  VIDEO_DECOR_NOTE,
  VIDEO_OFF_NOTE,
  VIDEO_WAIT_NOTE,
  isVideoId,
  videoSrc,
  withVideoNotes,
} from './liveVideo';

const ID = 'aB3_-xYz012';

/** Formes piégées : jamais une adresse, jamais autre chose que 11 signes. */
const TRAPS: unknown[] = [
  '',
  'court',
  `${ID}x`,
  `${ID}\n`,
  ` ${ID.slice(1)}`,
  '../../watch',
  'a/b?c=d&e=f',
  '%2e%2e%2f%2e',
  'aB3_-xYz01"',
  'aB3_-xYz01#',
  'aB3_-xYz01é',
  'javascript:',
  'videoseries',
  'live_stream',
  'https://www.youtube-nocookie.com/embed/aB3_-xYz012',
  'blob:https://site.example/x',
  'data:text/html,x',
  null,
  undefined,
  12345678901,
  [ID],
  { toString: () => ID },
];

describe('identifiant de vidéo', () => {
  it('un identifiant valable donne toujours la même adresse youtube-nocookie', () => {
    expect(videoSrc(ID)).toBe(`https://www.youtube-nocookie.com/embed/${ID}?autoplay=1`);
  });

  it('une forme piégée ne donne aucune adresse, et son message est ignoré', () => {
    for (const x of TRAPS) {
      expect(isVideoId(x), String(x)).toBe(false);
      expect(videoSrc(x), String(x)).toBeNull();
      expect(parseFromFrame({ fd: 1, t: 'video', id: x }), String(x)).toBeNull();
    }
  });

  it('du message de la page, le lecteur ne garde que l’identifiant', () => {
    expect(
      parseFromFrame({ fd: 1, t: 'video', id: ID, url: 'https://tiers.example/', src: 'x', srcdoc: '<p>' }),
    ).toEqual({ fd: 1, t: 'video', id: ID });
  });
});

describe('liste des vidéos de la page', () => {
  it('des identifiants valables seulement, en nombre borné', () => {
    expect(parseFromFrame({ fd: 1, t: 'videos', ids: [ID, ID] })).toEqual({
      fd: 1,
      t: 'videos',
      ids: [ID, ID],
    });
    expect(parseFromFrame({ fd: 1, t: 'videos', ids: [] })).toEqual({ fd: 1, t: 'videos', ids: [] });
    for (const ids of [[ID, 'https://tiers.example/'], 'x', null, Array(MAX_VIDEOS + 1).fill(ID)])
      expect(parseFromFrame({ fd: 1, t: 'videos', ids })).toBeNull();
  });
});

describe('adresses admises dans la page elle-même', () => {
  it('des cartes seulement, jamais un lecteur vidéo', () => {
    expect(FRAME_SOURCES).toEqual([
      'https://www.openstreetmap.org/export/embed.html',
      'https://www.google.com/maps/embed',
      'https://www.google.com/maps',
    ]);
  });
});

describe('copie fixe : encart à la place d’une vidéo marquée', () => {
  const MARQUE = '<iframe data-tc-video="" class="v" width="560" height="315"></iframe>';
  const contenu = (h: string) =>
    /srcdoc='([^']*)'/.exec(h)?.[1]?.replace(/&#39;/g, "'").replace(/&amp;/g, '&');

  it('le même encart que la page vivante, sans script, à la taille du cadre', async () => {
    for (const doc of [withVideoNotes(MARQUE), await buildSrcdoc(`<p>a</p>${MARQUE}`), thumbSrcdoc(MARQUE)]) {
      expect(contenu(doc)).toBe(VIDEO_OFF_NOTE);
      expect(doc).toContain(
        'class="v" width="560" height="315" title="Vidéo non disponible dans la démo" sandbox=""',
      );
    }
    expect(VIDEO_OFF_NOTE).not.toMatch(/<script|<button|<a /);
  });

  it('en attendant la page vivante : encart sombre, son icône seule, le gris gardé à côté', async () => {
    const doc = await buildSrcdoc(MARQUE, true);
    expect(contenu(doc)).toBe(VIDEO_WAIT_NOTE);
    expect(VIDEO_WAIT_NOTE).toContain('<title>Vidéo</title>');
    expect(VIDEO_WAIT_NOTE).toMatch(/<body><svg[^>]*>.*<\/svg><\/body><\/html>$/);
    expect(VIDEO_WAIT_NOTE).not.toMatch(/<script|<button|non disponible|Lire/);
    expect(doc).toContain("data-tc-stay='<!doctype html>");
    expect(STAY_NOTES).toContain('data-tc-stay');
  });

  it('vidéo de fond : fond uni, cachée aux lecteurs d’écran, que la copie reste ou non', async () => {
    const fond = MARQUE.replace('data-tc-video=""', 'data-tc-video="fond"');
    for (const attente of [false, true]) {
      const doc = await buildSrcdoc(fond, attente);
      expect(contenu(doc)).toBe(VIDEO_DECOR_NOTE);
      expect(doc).toContain('class="v" width="560" height="315" aria-hidden="true" tabindex="-1" sandbox=""');
      expect(doc).not.toMatch(/data-tc-stay='</);
    }
    expect(VIDEO_DECOR_NOTE).toMatch(/<title><\/title>.*<body><\/body>/);
  });

  it('tout autre cadre reste tel quel, sans encart', () => {
    for (const x of [
      '<iframe></iframe>',
      '<iframe data-tc-video="" src="https://tiers.example/"></iframe>'.replace(' src', ' SRC'),
      '<iframe class="a" data-tc-video=""></iframe>',
      '<iframe data-tc-video="">x</iframe>',
    ])
      expect(withVideoNotes(x)).toBe(x);
  });
});
