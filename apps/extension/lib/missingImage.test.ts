// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MISSING_ATTR, markMissing } from './missingImage';

describe('image non copiée : zone neutre, rien de l’image ne reste', () => {
  it('pixel fixe, marque posée, place et texte gardés', () => {
    document.body.innerHTML =
      '<img id="i" class="logo" src="https://site.example/logo.png" alt="Logo" width="40" height="20" style="margin:2px">';
    const img = document.getElementById('i')!;
    markMissing(img);
    expect(img.getAttribute('src')).toBe(
      'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    );
    expect(img.getAttribute(MISSING_ATTR)).toBe('image');
    expect(img.outerHTML).toContain('class="logo"');
    expect(img.outerHTML).toContain('alt="Logo"');
    expect(img.outerHTML).toContain('width="40"');
    expect(img.outerHTML).not.toContain('site.example');
  });
  it('srcset, sizes et attributs data-* porteurs d’une adresse retirés ; les autres gardés', () => {
    document.body.innerHTML =
      '<img id="i" src="/a.png" srcset="/a.png 2x" sizes="40px" data-src="/a.png" data-original="https://cdn.example/a.webp?v=2" ' +
      'data-lazy="../img/a.jpg" data-proto="//cdn.example/a" data-role="logo" data-index="3" data-fd-blurred="">';
    const img = document.getElementById('i')!;
    markMissing(img);
    const names = [...img.attributes].map((a) => a.name).sort();
    expect(names).toEqual(['data-fd-blurred', 'data-fd-missing', 'data-index', 'data-role', 'id', 'src']);
  });
});
