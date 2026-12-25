import { describe, expect, it } from 'vitest';
import { EMBED_RULES, embedFrame, embedOfTag, embedWith } from './embedFrame';

const ID = 'aB3_-xYz012';
const YT = 'https://www.youtube-nocookie.com/embed/';

describe('vidéos et cartes gardées dans une page capturée', () => {
  it('YouTube : seul l’identifiant est gardé', () => {
    for (const u of [
      `https://www.youtube.com/embed/${ID}`,
      `https://youtube.com/embed/${ID}/?start=12&origin=https://site.example`,
      `https://www.youtube-nocookie.com/embed/${ID}#t`,
      `//www.youtube.com/embed/${ID}`,
    ])
      expect(embedFrame(u, 'https://site.example/p'), u).toEqual({
        service: 'youtube',
        kind: 'video',
        src: YT + ID,
        id: ID,
        decor: false,
      });
  });

  it('identifiant illisible : la vidéo reste reconnue, rien de son adresse n’est gardé', () => {
    for (const u of [
      'https://www.youtube.com/embed/videoseries?list=PL1',
      'https://www.youtube.com/embed/live_stream?channel=x',
      'https://www.youtube.com/embed/',
      `https://www.youtube.com/embed/${ID}x`,
      `https://www.youtube.com/embed/${ID}/autre`,
      'https://www.youtube.com/embed/"><script>',
    ])
      expect(embedFrame(u), u).toMatchObject({ service: 'youtube', src: YT, id: '' });
    expect(embedFrame('https://player.vimeo.com/video/76979871?h=abc')?.src).toBe(
      'https://player.vimeo.com/video/76979871',
    );
    expect(embedFrame('https://www.loom.com/embed/x')?.src).toBe('https://www.loom.com/embed/');
  });

  it('vidéo de fond : reconnue à ses réglages, forme canonique stable', () => {
    const Y = `https://www.youtube.com/embed/${ID}`;
    const fond = `${YT}${ID}?controls=0&loop=1`;
    for (const q of [
      'controls=0&autoplay=1&mute=1',
      'playsinline=1&rel=0&controls=0&loop=1',
      'controls=0&mute=1',
      'controls=0&autoplay=1',
      'autoplay=1&controls=0&showinfo=0&rel=0&loop=1&modestbranding=1&wmode=transparent',
    ]) {
      expect(embedFrame(`${Y}?${q}`), q).toMatchObject({ src: fond, id: ID, decor: true });
      expect(embedFrame(fond), 'relue').toMatchObject({ src: fond, decor: true });
    }
    for (const q of [
      'controls=0',
      'controls=0&loop=0&mute=0',
      'autoplay=1&mute=1',
      'controls=1&autoplay=1&loop=1',
    ])
      expect(embedFrame(`${Y}?${q}`), q).toMatchObject({ src: YT + ID, decor: false });
    expect(embedFrame('https://player.vimeo.com/video/7?background=1&x=2')).toMatchObject({
      src: 'https://player.vimeo.com/video/7?background=1',
      decor: true,
    });
    expect(embedFrame('https://player.vimeo.com/video/7?loop=1')?.decor).toBe(false);
  });

  it('vidéo de fond : reconnue aux attributs posés par la page', () => {
    const src = `https://www.youtube.com/embed/${ID}`;
    expect(embedOfTag({ src, 'aria-hidden': 'true' })?.decor).toBe(true);
    expect(embedOfTag({ src, tabindex: '-1' })?.src).toBe(`${YT}${ID}?controls=0&loop=1`);
    expect(embedOfTag({ src: 'https://www.loom.com/embed/x', tabindex: '-1' })?.decor).toBe(true);
    const sans: Record<string, string>[] = [{}, { 'aria-hidden': 'false' }, { tabindex: '0' }];
    for (const a of sans) expect(embedOfTag({ src, ...a })?.decor).toBe(false);
    // Une carte n'est jamais un décor ; sans adresse, ou ailleurs : rien
    expect(embedOfTag({ src: 'https://www.google.com/maps/embed?pb=1', tabindex: '-1' })?.decor).toBe(false);
    expect(embedOfTag({ tabindex: '-1' })).toBeNull();
    expect(embedOfTag({ src: 'https://tiers.example/', tabindex: '-1' })).toBeNull();
  });

  it('cartes : adresse canonique, réglages utiles seulement', () => {
    expect(
      embedFrame('https://openstreetmap.org/export/embed.html?bbox=2.29,48.85&layer=mapnik&x=1')?.src,
    ).toBe('https://www.openstreetmap.org/export/embed.html?bbox=2.29%2C48.85&layer=mapnik');
    expect(embedFrame('https://www.google.fr/maps/embed?pb=!1m18!2sfr&key=secret')?.src).toBe(
      'https://www.google.com/maps/embed?pb=!1m18!2sfr',
    );
    expect(embedFrame('https://www.google.com/maps/embed?pb=%22%3E%3Cscript%3E')?.src).toBe(
      'https://www.google.com/maps/embed?pb=%22%3E%3Cscript%3E',
    );
  });

  it('ancienne forme de Google Maps : réécrite, avec q, ll, z et t seulement', () => {
    const G = 'https://www.google.com/maps';
    expect(
      embedFrame(
        'https://maps.google.com/maps?f=q&source=s_q&hl=fr&q=10+rue+Exemple,+Lyon&sll=1,2&z=14&t=k&key=secret&output=embed&iwloc=near',
      )?.src,
    ).toBe(`${G}?q=10%20rue%20Exemple%2C%20Lyon&z=14&t=k&output=embed`);
    for (const h of ['maps.google.fr', 'www.google.fr', 'google.com'])
      expect(embedFrame(`https://${h}/maps?ll=48.85,2.29&output=embed`), h).toEqual({
        service: 'google-maps',
        kind: 'map',
        src: `${G}?ll=48.85%2C2.29&output=embed`,
        id: '',
        decor: false,
      });
    for (const u of [
      // Page entière, itinéraire, aucun lieu, autre chemin, hôte voisin
      `${G}?q=Lyon`,
      `${G}?q=Lyon&output=classic`,
      `${G}?q=Lyon&output=classic&output=embed`,
      `${G}?saddr=Lyon&daddr=Paris&output=embed`,
      `${G}?output=embed`,
      `${G}?q=&output=embed`,
      `${G}/place/Lyon?output=embed&q=x`,
      `${G}/?q=Lyon&output=embed`,
      'http://maps.google.com/maps?q=Lyon&output=embed',
      'https://maps.google.com:444/maps?q=Lyon&output=embed',
      'https://moi@maps.google.com/maps?q=Lyon&output=embed',
      'https://maps.google.com.tiers.example/maps?q=Lyon&output=embed',
      'https://www.maps.google.com/maps?q=Lyon&output=embed',
      'https://maps.google.com/url?q=https://tiers.example&output=embed',
    ])
      expect(embedFrame(u), u).toBeNull();
  });

  it('formes piégées : refusées', () => {
    for (const u of [
      '',
      'about:blank',
      `http://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com:8443/embed/${ID}`,
      `https://moi@www.youtube.com/embed/${ID}`,
      `https://moi:mdp@www.youtube.com/embed/${ID}`,
      `https://www.youtube.com@tiers.example/embed/${ID}`,
      `https://www.youtube.com./embed/${ID}`,
      `https://youtube.com.tiers.example/embed/${ID}`,
      `https://sous.youtube.com/embed/${ID}`,
      `https://faux-youtube.com/embed/${ID}`,
      `https://tiers.example/www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/redirect?q=/embed/${ID}`,
      `https://www.youtube.com/embed/../redirect?q=${ID}`,
      'https://www.google.com/maps/embed/v1/place?key=x',
      'https://www.google.com/url?q=/maps/embed',
      'https://www.google.zip/maps/embed?pb=1',
      'https://www.openstreetmap.org/export/embed.html/autre',
      `javascript:location='https://www.youtube.com/embed/${ID}'`,
      `data:text/html,https://www.youtube.com/embed/${ID}`,
      `blob:https://www.youtube.com/embed/${ID}`,
    ])
      expect(embedFrame(u, 'https://site.example/p'), u).toBeNull();
  });

  it('l’adresse gardée ne peut pas sortir d’un attribut, et se relit à l’identique', () => {
    for (const u of [
      `https://www.youtube.com/embed/${ID}`,
      'https://www.google.com/maps/embed?pb=" onload="x',
      'https://maps.google.com/maps?q="><script>&output=embed',
      "https://www.openstreetmap.org/export/embed.html?bbox=1'<>&marker=%26",
    ]) {
      const src = embedFrame(u)!.src;
      expect(src).not.toMatch(/["<>\s]/);
      expect(embedFrame(src)?.src).toBe(src);
    }
  });

  it('la règle se recopie dans une page : elle n’utilise que ses paramètres', () => {
    const copie = new Function(`return (${embedWith.toString()})`)() as typeof embedWith;
    const regles = JSON.parse(JSON.stringify(EMBED_RULES)) as typeof EMBED_RULES;
    expect(copie(regles, `https://www.youtube.com/embed/${ID}`)?.id).toBe(ID);
    expect(copie(regles, 'https://tiers.example/')).toBeNull();
  });
});
