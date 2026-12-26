// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { FRAME_RUNTIME, LIVE_SHIM } from '@flowdsiml/player-core';
import { compact } from '../vite.scripts';

describe('scripts des pages HTML, réduits (vite.scripts.ts)', () => {
  it('ils se lisent toujours, en mode strict, sans commentaire ni retrait', () => {
    for (const s of [FRAME_RUNTIME, LIVE_SHIM]) {
      expect(() => new Function(s)).not.toThrow();
      expect(s).toContain('use strict');
      expect(s).not.toMatch(/^\s*\/\/|\/\*|^[ \t]+/m);
    }
  });
  it('ils tiennent dans une balise <script>', () => {
    for (const s of [FRAME_RUNTIME, LIVE_SHIM]) expect(s).not.toMatch(/<\/script|<!--/i);
  });
  it('script de cadre : sans les outils de l’éditeur, avec ce que le lecteur emploie', () => {
    for (const mot of ['mouseover', 'mouseleave', 'crosshair']) expect(FRAME_RUNTIME).not.toContain(mot);
    for (const mot of ['touchmove', 'data-fd-scroll', 'fd-zones', 'ready', 'pinch'])
      expect(FRAME_RUNTIME).toContain(mot);
  });
  it('une adresse et un texte ne changent pas', async () => {
    const s = await compact(
      "  // retiré\n  window.u = 'https://a.example/x'; /* retiré */ window.t = 'é « ok »';\n",
    );
    const w: Record<string, string> = {};
    new Function('window', s)(w);
    expect(w).toEqual({ u: 'https://a.example/x', t: 'é « ok »' });
    expect(s).not.toContain('retiré');
  });
});
