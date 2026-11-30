/**
 * Sandbox v2, étape 4 (docs/tech/sandbox-v2.md §3.2 et §10) : pages liées d'une capture. À partir des
 * pages déjà capturées (adresse et liens relevés), la liste des destinations du même site, avec leur état
 * (capturée ou à capturer), et la prochaine passe de la capture en série. Fonctions pures, sans navigateur.
 */

import { isRisky, riskReason, RISK_REASONS, type RiskReason } from '@flowdsiml/core';

export interface CapturedPage {
  url: string;
  links: Array<{ href: string; label?: string }>;
}

export interface LinkedPage {
  /** Adresse normalisée (sans ancre ni barre finale ; une route « #/… » est gardée). */
  url: string;
  /** Libellé du premier lien qui y mène. */
  label: string;
  /** Nombre de pages capturées qui portent un lien vers elle. */
  from: number;
  state: 'captured' | 'todo' | 'risky';
}

/** Même normalisation que l'éditeur (normUrl de draftManifest) : les routes « #/… » sont des pages. */
export function normUrl(u: string): string {
  const i = u.indexOf('#');
  const base = (i < 0 ? u : u.slice(0, i)).replace(/\/$/, '');
  const frag = i < 0 ? '' : u.slice(i);
  return base + (/^#[/!]./.test(frag) ? frag.replace(/\/$/, '') : '');
}

// Règle partagée avec le plan de l'éditeur (étape 4, décision du chef) : @flowdsiml/core
export { isRisky };

/**
 * Destinations du même site que la première page capturée, sans ancre seule ni adresse non web. Une
 * route vue pendant la capture (application à page unique) compte comme une destination.
 */
export function linkedPages(pages: CapturedPage[], routes: string[] = []): LinkedPage[] {
  const first = pages[0];
  if (!first) return [];
  let origin: string;
  try {
    origin = new URL(first.url).origin;
  } catch {
    return [];
  }
  const captured = new Set(pages.map((p) => normUrl(p.url)));
  const out = new Map<string, LinkedPage>();
  const add = (href: string, base: string, label: string, count: boolean) => {
    // Ancre seule (« #haut ») : même page ; une route « #/… » est une page
    if (!href || (href.startsWith('#') && !/^#[/!]./.test(href))) return;
    let u: URL;
    try {
      u = new URL(href, base);
    } catch {
      return;
    }
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.origin !== origin) return;
    const url = normUrl(u.href);
    const cur = out.get(url);
    if (cur) {
      if (count) cur.from++;
      if (!cur.label && label) cur.label = label;
      return;
    }
    out.set(url, {
      url,
      label,
      from: count ? 1 : 0,
      state: captured.has(url) ? 'captured' : isRisky(u.href, label) ? 'risky' : 'todo',
    });
  };
  for (const p of pages) {
    const seen = new Set<string>();
    for (const l of p.links.slice(0, 300)) {
      let key: string;
      try {
        key = normUrl(new URL(l.href, p.url).href);
      } catch {
        continue;
      }
      // Un même lien répété sur une page ne compte qu'une fois pour elle
      const again = seen.has(key);
      seen.add(key);
      add(l.href, p.url, (l.label ?? '').trim(), !again);
    }
  }
  for (const r of routes) add(r, first.url, '', false);
  // Les pages capturées sont dans la liste, même sans lien qui y mène
  for (const p of pages) add(p.url, p.url, '', false);
  return [...out.values()];
}

/** Prochaine passe de la capture en série : destinations à capturer, dans l'ordre, 20 au plus. */
export function nextBatch(list: LinkedPage[], max = 20): LinkedPage[] {
  return list.filter((p) => p.state === 'todo').slice(0, max);
}

/** Pages liées, variante B : une page proposée ou ignorée, nommée par le libellé du lien qui y mène. */
export interface SitePage {
  url: string;
  title: string;
}
export interface SiteSummary {
  /** Nouvelles pages du site, ni capturées ni dangereuses, dans l'ordre où elles ont été vues. */
  todo: SitePage[];
  /** Pages déjà dans la démo. */
  already: number;
  /** Liens jamais ouverts, avec leur raison (déconnexion, suppression, autre site, e-mail, fichier…). */
  ignored: Array<SitePage & { reason: RiskReason }>;
}

/** Nom lisible d'une page : libellé du lien, sinon le dernier segment de son chemin. */
export function pageTitle(url: string, label = ''): string {
  const l = label.replace(/\s+/g, ' ').trim();
  if (l) return l.slice(0, 80);
  try {
    const u = new URL(url);
    const seg = decodeURIComponent(u.pathname.replace(/\/$/, '').split('/').pop() ?? '');
    return seg ? seg.replace(/[-_]+/g, ' ').slice(0, 80) : u.hostname;
  } catch {
    return url.slice(0, 80);
  }
}

/**
 * Résumé du panneau « Autres pages » : nouvelles pages à capturer, pages déjà dans la démo, liens ignorés
 * par sécurité (dont ceux d'un autre site et les adresses e-mail, que linkedPages écarte sans les compter).
 */
export function siteSummary(pages: CapturedPage[], routes: string[] = []): SiteSummary {
  const list = linkedPages(pages, routes);
  const origin = (() => {
    try {
      return new URL(pages[0]?.url ?? '').origin;
    } catch {
      return '';
    }
  })();
  const ignored = new Map<string, SitePage & { reason: RiskReason }>();
  for (const p of list)
    if (p.state === 'risky')
      ignored.set(p.url, {
        url: p.url,
        title: pageTitle(p.url, p.label),
        reason: riskReason(p.url, p.label, origin) ?? 'delete',
      });
  // E-mail : relevé à part (hors du site, ce n'est pas une destination). Un lien vers un autre site n'est
  // pas une page de ce site : il n'est compté nulle part ici, il reste dans « Liens externes » (30/11)
  for (const p of pages)
    for (const l of p.links.slice(0, 300)) {
      let href = l.href;
      try {
        href = /^mailto:/i.test(href) ? href : new URL(href, p.url).href;
      } catch {
        continue;
      }
      const r = riskReason(href, l.label ?? '', origin);
      // Un lien e-mail est relevé sans son adresse : on le distingue par son libellé
      const key = r === 'email' ? `mailto:${l.label ?? ''}` : href;
      if (r === 'email' && !ignored.has(key))
        ignored.set(key, {
          url: href,
          title: r === 'email' ? l.label || 'e-mail' : pageTitle(href, l.label),
          reason: r,
        });
    }
  return {
    todo: list
      .filter((p) => p.state === 'todo')
      .map((p) => ({ url: p.url, title: pageTitle(p.url, p.label) })),
    already: list.filter((p) => p.state === 'captured').length,
    ignored: [...ignored.values()],
  };
}

/** Raisons des liens ignorés, dans l'ordre de la spec, deux au plus puis « … ». */
export function reasonsOf(ignored: Array<{ reason: RiskReason }>, names: Record<RiskReason, string>): string {
  const set = RISK_REASONS.filter((r) => ignored.some((i) => i.reason === r));
  return (
    set
      .slice(0, 2)
      .map((r) => names[r])
      .join(', ') + (set.length > 2 ? '…' : '')
  );
}

/** « t1, t2 et t3 », ou « t1, t2, t3 et k autres » au-delà de 3 titres. */
/**
 * Nom du site sous le titre du panneau (spec amendée du 30/11), dans cet ordre : og:site_name, meta
 * application-name, segment commun des titres coupés sur « | - – — · » s'il revient sur au moins 2 pages,
 * l'hôte sans www ni port. Jamais le titre d'une seule page (« Bienvenue », « Accueil »).
 */
export function siteNameOf(o: {
  og?: string | null;
  app?: string | null;
  titles: string[];
  host: string;
}): string {
  const og = o.og?.trim();
  if (og) return og;
  const app = o.app?.trim();
  if (app) return app;
  const seen = new Map<string, { n: number; split: boolean }>();
  for (const t of o.titles) {
    const parts = t
      .split(/\s+[|\-–—·]\s+/)
      .map((x) => x.trim())
      .filter(Boolean);
    for (const p of new Set(parts)) {
      const e = seen.get(p) ?? { n: 0, split: false };
      e.n++;
      e.split ||= parts.length > 1;
      seen.set(p, e);
    }
  }
  let best = '';
  let bestN = 1;
  for (const [p, e] of seen) if (e.split && e.n >= 2 && e.n > bestN) [best, bestN] = [p, e.n];
  return best || o.host.replace(/^www\./, '').replace(/:\d+$/, '');
}

export function titlesOf(titles: string[], and: string, more: (list: string, k: number) => string): string {
  if (titles.length <= 1) return titles[0] ?? '';
  if (titles.length <= 3) return `${titles.slice(0, -1).join(', ')} ${and} ${titles.at(-1)}`;
  return more(titles.slice(0, 3).join(', '), titles.length - 3);
}

/** Taille d'une passe de la capture en série. */
export const PASS_MAX = 20;
