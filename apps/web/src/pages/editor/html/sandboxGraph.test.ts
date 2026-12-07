import { describe, expect, it } from 'vitest';
import type { StepRow } from '../types';
import {
  siteCoverage,
  coverage,
  coverageRatio,
  coverageTotal,
  deadByUrl,
  deadLinks,
  sandboxGraph,
} from './sandboxGraph';
import { externalLinks } from './ExternalLinks';

const page = (id: string, url: string, links: Array<[string, string]>, ops: unknown[] = []) =>
  ({
    id,
    kind: 'html',
    title: id,
    html_ops: ops,
    html_meta: { url, links: links.map(([sel, href]) => ({ sel, href })) },
  }) as unknown as StepRow;
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
const D = '00000000-0000-0000-0000-00000000000d';

describe('sandboxGraph', () => {
  const steps = [
    page(A, 'https://app.acme.example/', [['#m > a:nth-of-type(2)', 'https://app.acme.example/agenda#jour']]),
    page(
      B,
      'https://app.acme.example/agenda/',
      [['#m > a:nth-of-type(1)', 'https://app.acme.example/']],
      [{ id: 'l', sel: 'button', op: 'link', value: C, scope: 'step' }],
    ),
    page(C, 'https://app.acme.example/fiche', []),
    page(D, 'https://app.acme.example/parametres', []),
  ];
  it('liens automatiques et explicites, colonnes depuis le départ, page à relier', () => {
    const g = sandboxGraph(steps, { start: A, autoLink: true });
    const by = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    expect(by[A]!.to).toEqual([B]);
    expect(by[B]!.to.sort()).toEqual([A, C].sort());
    expect([by[A]!.col, by[B]!.col, by[C]!.col]).toEqual([0, 1, 2]);
    expect(by[A]!.start).toBe(true);
    expect(g.nodes.filter((n) => n.orphan).map((n) => n.id)).toEqual([D]);
    expect(by[D]!.col).toBe(3);
  });
  it('sans liaison automatique : seuls les liens explicites', () => {
    const g = sandboxGraph(steps, { start: A, autoLink: false });
    const by = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    expect(by[A]!.to).toEqual([]);
    expect(by[B]!.orphan).toBe(true);
  });
});

describe('deadLinks (L48-G)', () => {
  const pg = (id: string, url: string, links: Array<[string, string, string?]>, ops: unknown[] = []) =>
    ({
      id,
      kind: 'html',
      title: id,
      html_ops: ops,
      html_meta: { url, links: links.map(([sel, href, label]) => ({ sel, href, label })) },
    }) as unknown as StepRow;
  const steps = [
    pg(
      A,
      'https://app.acme.example/',
      [
        ['#m a.agenda', 'https://app.acme.example/agenda'],
        ['#m a.factures', '/factures', 'Factures'],
        ['#m a.ext', 'https://autre.example/doc'],
        ['#m a.ancre', '#haut'],
        ['#m a.moi', 'https://app.acme.example/#top'],
        ['#m a.mail', 'mailto:dsi@acme.example'],
        ['#m a.relie', '/aide'],
      ],
      [{ id: 'o1', sel: '#m a.relie', op: 'link', value: B, scope: 'step' }],
    ),
    pg(B, 'https://app.acme.example/agenda', [['nav a.factures', 'https://app.acme.example/factures/']]),
  ];
  it('même site, non capturé, non relié : compté une fois par page d’origine', () => {
    const { dead } = deadLinks(steps, null);
    expect(dead.map((d) => [d.from, d.url, d.label])).toEqual([
      [A, 'https://app.acme.example/factures', 'Factures'],
      [B, 'https://app.acme.example/factures', 'https://app.acme.example/factures'],
    ]);
  });
  it('liens externes, ancres, la page elle-même, mailto et liens reliés à la main : ignorés', () => {
    const urls = deadLinks(steps, null).dead.map((d) => d.url);
    expect(urls.some((u) => u.includes('autre.example') || u.includes('/aide') || u.includes('mailto'))).toBe(
      false,
    );
  });
  it('un lien vers un autre site (autre domaine, www., http) n’est jamais un « lien sans page »', () => {
    // Il est déjà listé dans « Liens externes » : pas de doublon (recette UX du 30/11)
    const ext = [
      pg(A, 'https://app.acme.example/', [
        ['a.p', 'https://partenaire.example/'],
        ['a.w', 'https://www.app.acme.example/tarifs'],
        ['a.h', 'http://app.acme.example/tarifs'],
      ]),
    ];
    expect(deadLinks(ext, null).dead).toEqual([]);
  });
  it('un lien du même site signalé par Safe Browsing reste dans « Liens externes », pas en double ici', () => {
    const flagged = {
      ...pg(A, 'https://app.acme.example/', [
        ['a.piege', 'https://app.acme.example/promo', 'Promo'],
        ['a.ok', 'https://app.acme.example/aide', 'Aide'],
      ]),
    } as StepRow;
    (flagged.html_meta as Record<string, unknown>).security = { blocked: ['https://app.acme.example/promo'] };
    expect(deadLinks([flagged], null).dead.map((d) => d.label)).toEqual(['Aide']);
    // Même étape, panneau « Liens externes » : le lien signalé y est, une seule fois
    expect(externalLinks(flagged).map((l) => l.sel)).toEqual(['a.piege']);
  });
  it('liens laissés volontairement : hors de la liste, dans « ignored »', () => {
    const r = deadLinks(steps, { ignoredLinks: [{ url: 'https://app.acme.example/factures', from: A }] });
    expect(r.dead.map((d) => d.from)).toEqual([B]);
    expect(r.ignored.map((d) => d.from)).toEqual([A]);
  });
});

describe('liens sans page regroupés par destination (lot B)', () => {
  it('une ligne par adresse, avec les pages qui portent le lien', () => {
    const d = (from: string, url: string, label = 'Services') => ({ from, sel: 'a', url, label });
    const g = deadByUrl([
      d('p1', 'https://x.example/services'),
      d('p2', 'https://x.example/services'),
      d('p2', 'https://x.example/aide', 'Aide'),
    ]);
    expect(g.map((x) => [x.url, x.items.map((i) => i.from)])).toEqual([
      ['https://x.example/services', ['p1', 'p2']],
      ['https://x.example/aide', ['p2']],
    ]);
  });
});

describe('couverture du site (Sandbox v2, étape 4a)', () => {
  const site = 'https://crm.exemple.test';
  const steps = [
    page(A, `${site}/`, [
      ['nav a:nth-of-type(1)', `${site}/clients`],
      ['nav a:nth-of-type(2)', `${site}/agenda`],
      ['nav a:nth-of-type(3)', `${site}/aide`],
      ['nav a:nth-of-type(4)', 'https://autre.exemple.test/'],
      ['main a', '#haut'],
    ]),
    // Même destination « /agenda » portée par une seconde page : comptée une fois
    page(B, `${site}/clients`, [
      ['nav a:nth-of-type(2)', `${site}/agenda`],
      ['nav a:nth-of-type(5)', `${site}/factures`],
    ]),
  ];
  it('pages capturées face aux destinations du même site, chacune comptée une fois', () => {
    expect(coverage(steps, {})).toEqual({ captured: 2, missing: 3, left: 0, refused: 0 });
    expect(coverageRatio(coverage(steps, {}))).toBe(40);
  });
  it('liens laissés par l’auteur : à part, hors du total (décision du chef)', () => {
    const sb = { ignoredLinks: [{ from: A, url: `${site}/aide` }] };
    const c = coverage(steps, sb);
    expect(c).toEqual({ captured: 2, missing: 2, left: 1, refused: 0 });
    expect(coverageTotal(c)).toBe(4);
    expect(coverageRatio(c)).toBe(50);
  });
  it('une destination laissée sur une page mais manquante sur une autre reste manquante', () => {
    const sb = { ignoredLinks: [{ from: B, url: `${site}/agenda` }] };
    expect(coverage(steps, sb)).toEqual({ captured: 2, missing: 3, left: 0, refused: 0 });
  });
  it('sans lien ni page : 100 %', () => {
    expect(coverageRatio(coverage([], {}))).toBe(100);
  });
  it('liens refusés par sécurité (déconnexion, suppression, fichier) : à part, hors du total (§5)', () => {
    const risky = [
      page(A, `${site}/`, [
        ['nav a:nth-of-type(1)', `${site}/clients`],
        ['nav a:nth-of-type(2)', `${site}/deconnexion`],
        ['nav a:nth-of-type(3)', `${site}/compte/supprimer`],
        ['main a', `${site}/guide.pdf`],
      ]),
      page(B, `${site}/clients`, [['nav a:nth-of-type(2)', `${site}/deconnexion`]]),
    ];
    const c = coverage(risky, {});
    expect(c).toEqual({ captured: 2, missing: 0, left: 0, refused: 3 });
    expect(coverageTotal(c)).toBe(2);
    expect(coverageRatio(c)).toBe(100);
    // Un lien refusé que l'auteur a aussi laissé reste compté comme refusé, une seule fois
    const sb = { ignoredLinks: [{ from: A, url: `${site}/guide.pdf` }] };
    expect(coverage(risky, sb)).toEqual({ captured: 2, missing: 0, left: 0, refused: 3 });
  });
});

describe('couverture du site (pages liées B)', () => {
  const page = (id: string, url: string, links: Array<{ href: string; label?: string }>) =>
    ({
      id,
      kind: 'html',
      html_meta: { url, links: links.map((l, i) => ({ sel: `a:nth-of-type(${i + 1})`, ...l })) },
    }) as never;
  const S = 'https://crm.exemple.test';
  const steps = [
    page('a', `${S}/`, [
      { href: `${S}/tarifs`, label: 'Tarifs' },
      { href: `${S}/deconnexion`, label: 'Se déconnecter' },
      { href: 'https://autre.exemple.test/', label: 'Partenaire' },
      { href: 'mailto:', label: 'Nous écrire' },
    ]),
    page('b', `${S}/aide/`, []),
  ];
  it('t = capturées + décochées + en échec ; les liens ignorés ne comptent jamais', () => {
    const c = siteCoverage(steps, {
      skipped: [
        { url: `${S}/tarifs`, title: 'Tarifs', reason: 'unchecked' },
        { url: `${S}/faq`, title: 'FAQ', reason: '404' },
        { url: `${S}/aide`, title: 'Aide', reason: 'timeout' },
      ],
    });
    expect(c.linked).toBe(true);
    expect(c.captured).toBe(2);
    expect(c.total).toBe(4);
    expect(c.missing.map((m) => `${m.title}:${m.reason}`)).toEqual(['Tarifs:unchecked', 'FAQ:404']);
    // Jamais un autre site (il reste dans « Liens externes »)
    expect(c.ignored.map((i) => i.reason).sort()).toEqual(['email', 'logout']);
  });
  it('à 100 % : aucune page manquante', () => {
    const c = siteCoverage(steps, null);
    // Sans pages liées : pas de couverture à montrer, le plan garde son sous-titre (nombre de pages)
    expect(c.linked).toBe(false);
    expect(c.total).toBe(c.captured);
    expect(c.missing).toEqual([]);
  });
});
