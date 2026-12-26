import { describe, expect, it } from 'vitest';
import { FRAME_RUNTIME, LIVE_SHIM } from '@flowdsiml/player-core';
import { slim } from '../vite.scripts';

describe('scripts des pages HTML, sans leurs commentaires (vite.scripts.ts)', () => {
  it('ils se lisent toujours, sans ligne de commentaire', () => {
    for (const s of [FRAME_RUNTIME, LIVE_SHIM]) {
      expect(() => new Function(s)).not.toThrow();
      expect(s).not.toMatch(/^\s*\/\//m);
    }
  });
  it('commentaire d’une ligne « /** */ » : retiré seul, gardé en cours de ligne', () => {
    expect(slim('  /** retiré */\n  var a = 1; /* gardé */\n  /* a */ var b;\n')).toBe(
      'var a = 1; /* gardé */\n/* a */ var b;\n',
    );
  });
  it('une adresse n’est pas un commentaire', () => {
    expect(slim("  // retiré\n  var u = 'https://a.example/x'; // gardé\n")).toBe(
      "var u = 'https://a.example/x'; // gardé\n",
    );
  });
});
