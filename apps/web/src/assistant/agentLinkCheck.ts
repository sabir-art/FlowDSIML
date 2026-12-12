// AGENT-01 §1 bis : adresse web d'origine inconnue. Le serveur décide (provenance calculée en base, demande de
// confirmation jointe à l'appel) ; le navigateur prépare la fenêtre : l'adresse, son domaine réel et l'endroit de la
// démo où l'agent l'a lue (« Trouvée dans : Étape 3 · Texte de la bulle »).
import { agent as core } from '@flowdsiml/core';
import type { ConfirmSpec, Edit, LinkPart, LinkSpot, PreviewLine } from './agentEdits';

/** Ce qu'il faut de la démo pour retrouver l'origine : étapes (dans l'ordre) et bulles, titre et texte. */
export interface LinkSnapshot {
  steps: Array<{ id: string; position: number; title: string | null; body: string | null }>;
  hotspots: Array<{ step_id: string; position: number; title: string | null; body: string | null }>;
}

/** Endroit de la démo où l'adresse (ou son domaine) est écrite en clair, s'il y en a un. */
export function linkOrigin(snap: LinkSnapshot, url: string): ConfirmSpec['origin'] {
  const host = core.hostOf(url);
  const has = (text: unknown) =>
    typeof text === 'string' &&
    !!text &&
    (text.includes(url) || (!!host && text.toLowerCase().includes(host)));
  const steps = [...snap.steps].sort((a, b) => a.position - b.position);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    const bubbles = snap.hotspots.filter((h) => h.step_id === s.id).sort((a, b) => a.position - b.position);
    const b = bubbles.findIndex((h) => has(h.title) || has(h.body));
    if (b >= 0) return { n: i + 1, part: 'bubble', b: b + 1 };
    if (has(s.title) || has(s.body)) return { n: i + 1, part: 'step' };
  }
  return undefined;
}

/** Champ d'une ligne d'aperçu, pour « dans Étape 3 · Corps de la bulle ». */
function partOf(l: PreviewLine): LinkPart {
  if (l.field === 'title') return l.bubble ? 'bubbleTitle' : 'stepTitle';
  if (l.field === 'body') return l.bubble ? 'bubbleBody' : 'stepBody';
  return 'text';
}

/** Texte cliquable d'un lien Markdown vers `url` dans les nouveaux textes de l'aperçu, et le champ qui le porte. */
export function linkInText(preview: PreviewLine[], url: string): Pick<LinkSpot, 'label' | 'where'> {
  for (const l of preview) {
    for (const m of l.after.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      if (m[2] === url) return { label: m[1], where: { n: l.step, part: partOf(l) } };
    }
  }
  return {};
}

/**
 * Modification préparée d'un appel qui pose une adresse inconnue : la carte passe en « À confirmer » avec la fenêtre
 * du lien (et non celle du seuil des 25). `unknown` : adresses signalées par le serveur pour cet appel. Bouton
 * d'action : une adresse ; texte : une fenêtre par adresse, avec le texte du lien (spec 1f380e52).
 */
export function withLinkConfirm(edit: Edit, unknown: string[], snap: LinkSnapshot): Edit {
  const inText = edit.part !== 'cta';
  const links: LinkSpot[] = unknown.map((url) => ({
    url,
    host: core.hostOf(url) ?? '',
    origin: linkOrigin(snap, url),
    ...(inText ? linkInText(edit.preview, url) : {}),
  }));
  const first = links[0] ?? { url: '', host: '' };
  return {
    ...edit,
    link: {
      url: first.url,
      host: first.host,
      ...(inText
        ? { inText, links: links.map((l) => ({ url: l.url, label: l.label, where: l.where })) }
        : {}),
    },
    confirm: {
      kind: 'unknown_link',
      count: 1,
      items: [],
      url: first.url,
      host: first.host,
      origin: first.origin,
      ...(inText ? { inText, links } : {}),
    },
  };
}
