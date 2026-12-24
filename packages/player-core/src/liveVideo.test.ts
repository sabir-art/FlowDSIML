/**
 * Vidéos d'une page vivante (spec vivant-video) : ce qui peut entrer dans le cadre vidéo du lecteur. Le parcours dans
 * un vrai navigateur est vérifié par apps/web/e2e/vivant-video.e2e.cjs.
 */
import { describe, expect, it } from 'vitest';
import { FRAME_SOURCES } from './liveFrames';
import { parseFromFrame } from './htmlFrame';
import { VIDEO_OF, isVideoId, videoSrc } from './liveVideo';

const ID = 'aB3_-xYz012';
const videoOf = new Function(`return (${VIDEO_OF})`)() as (href: string) => string | null;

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

describe('cadres vidéo de la page', () => {
  it('YouTube : identifiant lu, avec ou sans « nocookie » et réglages', () => {
    for (const u of [
      `https://www.youtube.com/embed/${ID}`,
      `https://youtube.com/embed/${ID}?start=12&rel=0`,
      `https://www.youtube-nocookie.com/embed/${ID}/`,
      `http://www.youtube.com/embed/${ID}#t`,
    ])
      expect(videoOf(u), u).toBe(ID);
  });

  it('lecteur vidéo non lisible dans la démo : encart sans bouton', () => {
    for (const u of [
      'https://www.youtube.com/embed/videoseries?list=PL1',
      'https://www.youtube.com/embed/live_stream?channel=x',
      'https://www.youtube.com/embed/',
      'https://www.youtube.com/embed',
      `https://www.youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/embed/${ID}x`,
      'https://www.youtube.com',
      `https://youtu.be/${ID}`,
      'https://player.vimeo.com/video/76979871',
      'https://www.loom.com/embed/0123456789abcdef',
    ])
      expect(videoOf(u), u).toBe('');
  });

  it('autre site, même au nom voisin : pas une vidéo', () => {
    for (const u of [
      `https://youtube.com.tiers.example/embed/${ID}`,
      `https://tiers.example/www.youtube.com/embed/${ID}`,
      `https://youtube.com@tiers.example/embed/${ID}`,
      `https://faux-youtube.com/embed/${ID}`,
      'https://www.openstreetmap.org/export/embed.html',
      'data:text/html,https://www.youtube.com/embed/',
    ])
      expect(videoOf(u), u).toBeNull();
  });

  it('aucun lecteur vidéo n’est admis dans la page elle-même', () => {
    for (const u of FRAME_SOURCES) expect(videoOf(u), u).toBeNull();
  });
});
