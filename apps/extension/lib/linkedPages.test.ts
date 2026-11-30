import { describe, expect, it } from 'vitest';
import {
  isRisky,
  linkedPages,
  nextBatch,
  normUrl,
  reasonsOf,
  siteNameOf,
  siteSummary,
  titlesOf,
} from './linkedPages';
import { riskReason } from '@flowdsiml/core';

const S = 'https://crm.exemple.test';

describe('pages liées (Sandbox v2, étape 4)', () => {
  const pages = [
    {
      url: `${S}/`,
      links: [
        { href: `${S}/clients`, label: 'Clients' },
        { href: '/agenda/', label: 'Agenda' },
        { href: '/agenda', label: 'Agenda (pied)' },
        { href: '#haut', label: 'Haut de page' },
        { href: 'https://autre.exemple.test/', label: 'Partenaire' },
        { href: 'mailto:contact@exemple.test', label: 'Écrire' },
        { href: '/deconnexion', label: 'Se déconnecter' },
        { href: '/factures/export.pdf', label: 'Export' },
      ],
    },
    { url: `${S}/clients`, links: [{ href: `${S}/agenda`, label: 'Agenda' }] },
  ];

  it('destinations du même site, une fois chacune, avec leur état', () => {
    const l = linkedPages(pages);
    const by = Object.fromEntries(l.map((x) => [x.url.replace(S, ''), x]));
    expect(Object.keys(by).sort()).toEqual([
      '',
      '/agenda',
      '/clients',
      '/deconnexion',
      '/factures/export.pdf',
    ]);
    expect(by['/clients']!.state).toBe('captured');
    expect(by['']!.state).toBe('captured');
    expect(by['/agenda']).toMatchObject({ state: 'todo', label: 'Agenda', from: 2 });
    expect(by['/deconnexion']!.state).toBe('risky');
    expect(by['/factures/export.pdf']!.state).toBe('risky');
  });

  it('routes d’une application à page unique : des pages', () => {
    const l = linkedPages(
      [{ url: `${S}/app#/accueil`, links: [{ href: '#/clients', label: 'Clients' }] }],
      [`${S}/app#/clients/42`],
    );
    expect(l.map((x) => [x.url.replace(S, ''), x.state])).toEqual([
      ['/app#/clients', 'todo'],
      ['/app#/clients/42', 'todo'],
      ['/app#/accueil', 'captured'],
    ]);
  });

  it('adresses dangereuses : déconnexion, suppression, désabonnement, fichiers', () => {
    for (const [u, label] of [
      [`${S}/logout`, ''],
      [`${S}/account/sign-out`, ''],
      [`${S}/clients/42/delete`, ''],
      [`${S}/clients/42`, 'Supprimer'],
      [`${S}/newsletter?action=unsubscribe`, ''],
      [`${S}/rapport.xlsx`, ''],
    ])
      expect(isRisky(u!, label), u).toBe(true);
    for (const u of [`${S}/clients/42`, `${S}/parametres/profil`, `${S}/deletion-policy-faq`])
      expect(isRisky(u), u).toBe(false);
  });

  it('passe de capture en série : 20 au plus, seulement « à capturer »', () => {
    const many = [
      {
        url: `${S}/`,
        links: Array.from({ length: 30 }, (_, i) => ({ href: `/p${i}`, label: `Page ${i}` })).concat({
          href: '/logout',
          label: 'Quitter',
        }),
      },
    ];
    const b = nextBatch(linkedPages(many));
    expect(b).toHaveLength(20);
    expect(b.every((x) => x.state === 'todo')).toBe(true);
    expect(b[0]!.url).toBe(`${S}/p0`);
  });

  it('normalisation identique à l’éditeur', () => {
    expect(normUrl(`${S}/a/#section`)).toBe(`${S}/a`);
    expect(normUrl(`${S}/app#/x/`)).toBe(`${S}/app#/x`);
  });
});

describe('pages liées, variante B (résumé)', () => {
  const S2 = 'https://crm.exemple.test';
  const pages = [
    {
      url: `${S2}/`,
      links: [
        { href: `${S2}/clients`, label: 'Clients' },
        { href: '/agenda', label: 'Agenda' },
        { href: '/rapports/mensuels', label: '' },
        { href: 'https://autre.exemple.test/', label: 'Partenaire' },
        { href: 'mailto:contact@exemple.test', label: 'Écrire' },
        { href: '/deconnexion', label: 'Se déconnecter' },
        { href: '/compte/supprimer', label: 'Supprimer mon compte' },
        { href: '/lettre/desabonner', label: 'Se désabonner' },
        { href: '/factures/export.pdf', label: 'Export' },
      ],
    },
    { url: `${S2}/clients`, links: [] },
  ];
  it('nouvelles pages, pages déjà dans la démo, liens ignorés avec leur raison', () => {
    const r = siteSummary(pages);
    expect(r.todo.map((p) => p.title)).toEqual(['Agenda', 'mensuels']);
    expect(r.already).toBe(2);
    expect(Object.fromEntries(r.ignored.map((i) => [i.title, i.reason]))).toEqual({
      'Se déconnecter': 'logout',
      'Supprimer mon compte': 'delete',
      'Se désabonner': 'unsubscribe',
      Export: 'file',
      Partenaire: 'external',
      Écrire: 'email',
    });
  });
  it('raisons dans l’ordre, deux au plus puis « … » ; titres « et k autres »', () => {
    const names = {
      logout: 'déconnexion',
      delete: 'suppression de compte',
      unsubscribe: 'désabonnement',
      external: 'autre site',
      email: 'e-mail',
      file: 'fichier',
    } as const;
    expect(reasonsOf(siteSummary(pages).ignored, names)).toBe('déconnexion, suppression de compte…');
    expect(reasonsOf([{ reason: 'file' }, { reason: 'external' }], names)).toBe('autre site, fichier');
    const more = (l: string, k: number) => `${l} et ${k} autres`;
    expect(titlesOf(['A'], 'et', more)).toBe('A');
    expect(titlesOf(['A', 'B', 'C'], 'et', more)).toBe('A, B et C');
    expect(titlesOf(['A', 'B', 'C', 'D', 'E'], 'et', more)).toBe('A, B, C et 2 autres');
  });
  it('raison d’un lien : ordre de priorité, hors du site', () => {
    expect(riskReason('https://x.test/logout?next=/delete', '', 'https://x.test')).toBe('logout');
    expect(riskReason('https://y.test/', '', 'https://x.test')).toBe('external');
    expect(riskReason('mailto:a@b.test')).toBe('email');
    expect(riskReason('https://x.test/aide', 'Aide', 'https://x.test')).toBeNull();
  });
});

describe('nom du site (spec amendée du 30/11)', () => {
  const base = { titles: ['Bienvenue'], host: 'www.exemple.test:8080' };
  it('og:site_name, puis application-name', () => {
    expect(siteNameOf({ ...base, og: ' ExempleCRM ', app: 'Autre' })).toBe('ExempleCRM');
    expect(siteNameOf({ ...base, og: '', app: 'ExempleApp' })).toBe('ExempleApp');
  });
  it('segment commun des titres coupés, sur au moins 2 pages', () => {
    expect(
      siteNameOf({ titles: ['Produits – ExempleCRM', 'Tarifs | ExempleCRM', 'Accueil'], host: 'x.test' }),
    ).toBe('ExempleCRM');
    expect(siteNameOf({ titles: ['ExempleCRM · Aide', 'Bienvenue — ExempleCRM'], host: 'x.test' })).toBe(
      'ExempleCRM',
    );
    // Trait d'union dans un mot : pas une coupure
    expect(siteNameOf({ titles: ['Pré-vente', 'Pré-vente'], host: 'x.test' })).toBe('x.test');
  });
  it('jamais le titre d’une seule page : l’hôte sans www ni port', () => {
    expect(siteNameOf(base)).toBe('exemple.test');
    expect(siteNameOf({ titles: ['Produits – ExempleCRM'], host: 'localhost' })).toBe('localhost');
    expect(siteNameOf({ titles: [], host: 'localhost' })).toBe('localhost');
  });
});
