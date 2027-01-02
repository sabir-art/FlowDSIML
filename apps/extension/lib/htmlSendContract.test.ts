import { describe, expect, it } from 'vitest';
import { hasEmailLink, metaLinks, sandboxRefused } from './htmlSendContract';

const link = (over: Partial<{ sel: string; href: string; label: string }> = {}) => ({
  sel: '#a',
  href: 'https://app.acme.example/page',
  label: 'Page',
  ...over,
});

describe('metaLinks : liens à la forme que la base accepte', () => {
  it('garde un lien http(s) tel quel', () => {
    expect(metaLinks([link(), link({ href: 'http://app.acme.example/' })])).toEqual([
      link(),
      link({ href: 'http://app.acme.example/' }),
    ]);
  });
  it("sans `email`, retire un lien e-mail : une base qui ne le connaît pas refuserait l'étape entière", () => {
    expect(metaLinks([link({ href: 'mailto:' }), link()])).toEqual([link()]);
  });
  it('avec `email`, garde le lien e-mail (sans adresse), pour le plan de l’éditeur', () => {
    const links = [link({ href: 'mailto:' }), link()];
    expect(metaLinks(links, true)).toEqual(links);
    expect(hasEmailLink(links)).toBe(true);
    expect(hasEmailLink([link()])).toBe(false);
    // Jamais une adresse e-mail : seul le lien sans adresse est reconnu
    expect(metaLinks([link({ href: 'mailto:contact@exemple.example' })], true)).toEqual([]);
  });
  it('retire une adresse ou un sélecteur trop longs, ou un sélecteur vide', () => {
    const out = metaLinks([
      link({ href: `https://app.acme.example/?q=${'x'.repeat(2000)}` }),
      link({ sel: `div${' > div'.repeat(100)}` }),
      link({ sel: '' }),
      link({ href: `https://app.acme.example/${'x'.repeat(1975)}` }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.href).toHaveLength(2000);
  });
  it('coupe le libellé à 120 caractères et la liste à 300 liens valables', () => {
    expect(metaLinks([link({ label: 'x'.repeat(200) })])[0]!.label).toHaveLength(120);
    const many = [
      link({ href: 'mailto:' }),
      ...Array.from({ length: 320 }, (_, i) => link({ sel: `#a${i}` })),
    ];
    const out = metaLinks(many);
    expect(out).toHaveLength(300);
    expect(out[0]!.sel).toBe('#a0');
  });
});

describe('sandboxRefused : base qui ne connaît pas encore les pages non ajoutées', () => {
  it('reconnaît le refus de la contrainte du Sandbox', () => {
    expect(
      sandboxRefused({
        code: '23514',
        message: 'new row for relation "demos" violates check constraint "demos_sandbox_check"',
      }),
    ).toBe(true);
  });
  it('ne prend pas une autre erreur pour ce refus', () => {
    expect(sandboxRefused(null)).toBe(false);
    expect(sandboxRefused({ code: '23505', message: 'duplicate key' })).toBe(false);
    expect(sandboxRefused({ code: '23514', message: 'violates check constraint "steps_html_ok"' })).toBe(
      false,
    );
  });
});
