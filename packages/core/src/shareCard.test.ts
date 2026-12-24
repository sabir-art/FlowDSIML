/** Carte des liens partagés : complète, et sans aucune marque (espaces en marque blanche). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SHARE_CARD, shareCardTags } from './shareCard';

const value = (tags: ReturnType<typeof shareCardTags>, key: string) =>
  tags.find((t) => t.attrs.property === key || t.attrs.name === key)?.attrs.content;

describe('carte de partage du lecteur', () => {
  it('titre, phrase, et image à son adresse complète sous le chemin du lecteur', () => {
    const tags = shareCardTags('https://demos.example', '/outil/player/');
    expect(value(tags, 'og:title')).toBe('Parcours interactif');
    expect(value(tags, 'og:description')!.length).toBeLessThanOrEqual(100);
    expect(value(tags, 'og:image')).toBe('https://demos.example/outil/player/carte-partage.png');
    expect(value(tags, 'og:image:alt')).toBe(SHARE_CARD.imageAlt);
  });

  it('sans origine publique : pas d’image (une adresse relative serait refusée)', () => {
    for (const o of [undefined, '', 'http://localhost:5174']) {
      const tags = shareCardTags(o, '/');
      expect(value(tags, 'og:title')).toBeTruthy();
      expect(value(tags, 'og:image')).toBeUndefined();
    }
  });

  it('marque blanche : ni nom de l’outil, ni nom de site, dans la carte comme dans la page du lecteur', () => {
    const texts = shareCardTags('https://demos.example', '/').map((t) => Object.values(t.attrs).join(' '));
    const page = readFileSync(
      fileURLToPath(new URL('../../../apps/player/index.html', import.meta.url)),
      'utf8',
    );
    const shown = page.replace(/<!--[\s\S]*?-->/g, '');
    for (const t of [...texts, shown]) expect(t).not.toMatch(/tuto\s?click|flowdsiml/i);
    expect(texts.join(' ')).not.toContain('og:site_name');
  });

  it('image livrée : PNG de 1200 × 630, moins de 100 Ko', () => {
    const png = readFileSync(
      fileURLToPath(new URL(`../../../apps/player/public/${SHARE_CARD.image}`, import.meta.url)),
    );
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([SHARE_CARD.width, SHARE_CARD.height]);
    expect(png.length).toBeLessThan(100 * 1024);
  });
});
