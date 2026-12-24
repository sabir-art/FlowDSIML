import { describe, expect, it } from 'vitest';
import { artType, typeArtSvg, type ArtType } from './typeArt';

describe('typeArt (r108 §1, r125)', () => {
  const types: ArtType[] = ['captures', 'html', 'video', 'sandbox'];

  it('un dessin distinct par type, sur la grille 16:10, décoratif', () => {
    const all = types.map((t) => typeArtSvg(t, 'x-art'));
    expect(new Set(all).size).toBe(4);
    for (const [i, svg] of all.entries()) {
      expect(svg).toContain('viewBox="0 0 160 100"');
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain(`data-art="${types[i]}"`);
      expect(svg).toContain('class="x-art"');
    }
  });

  it('aucune couleur en dur : seulement les variables --art-*', () => {
    for (const t of types) {
      const svg = typeArtSvg(t, 'x-art');
      expect(svg).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      expect(svg).not.toMatch(/rgba?\(/);
      const colors = [...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1] ?? '');
      expect(colors.every((c) => c === 'none' || /^var\(--art-[a-z-]+\)$/.test(c))).toBe(true);
    }
  });

  it('un seul accent par dessin, la couleur primary de la surface', () => {
    for (const t of types) expect(typeArtSvg(t, 'x-art')).toContain('var(--art-accent)');
  });

  it('recadré par défaut (vignette 16:10), entier sur demande (bandeau du catalogue)', () => {
    expect(typeArtSvg('html', 'x-art')).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(typeArtSvg('html', 'x-art', 'meet')).toContain('preserveAspectRatio="xMidYMid meet"');
  });

  it('type inconnu ou absent : captures', () => {
    expect(artType('video')).toBe('video');
    expect(artType('sandbox')).toBe('sandbox');
    expect(artType(null)).toBe('captures');
    expect(artType('autre')).toBe('captures');
  });
});
