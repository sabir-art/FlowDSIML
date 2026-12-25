import { manifestSchema, type Manifest } from '@flowdsiml/manifest';
import { signPublished, versionFile } from '../api';

/**
 * VE-01 : une version publiée, relue pour l'Aperçu. Le fichier est celui servi aux visiteurs (masquages déjà appliqués),
 * avec des adresses signées pour ses images. Mêmes règles que la fonction `open-demo` : toute adresse « assets/… » est
 * signée, et une page dont un contenu est masqué ou remplacé montre sa copie fixe.
 */
const ASSET = /^assets\//;
const MASKS = new Set(['blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart']);

function collect(v: unknown, out: Set<string>) {
  if (typeof v === 'string') {
    if (ASSET.test(v)) out.add(v);
  } else if (v && typeof v === 'object') Object.values(v).forEach((x) => collect(x, out));
}
function withUrls(v: unknown, urls: Map<string, string>): unknown {
  if (typeof v === 'string') return ASSET.test(v) ? (urls.get(v) ?? '') : v;
  if (Array.isArray(v)) return v.map((x) => withUrls(x, urls));
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withUrls(x, urls)]));
  return v;
}

/** Contenu masqué ou remplacé : jamais l'enregistrement vivant de la page. */
export function fixedWhenMasked<T>(manifest: T): T {
  const steps = (manifest as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) return manifest;
  return {
    ...manifest,
    steps: steps.map((s: { html?: { ops?: Array<{ op?: unknown }>; live?: unknown } | null }) =>
      s?.html && Array.isArray(s.html.ops) && s.html.ops.some((o) => MASKS.has(String(o?.op)))
        ? { ...s, html: { ...s.html, live: null } }
        : s,
    ),
  };
}

/** Manifeste d'une version, prêt pour le lecteur ; null si son fichier manque ou n'est plus lisible. */
export async function versionManifest(demoId: string, number: number): Promise<Manifest | null> {
  const { data, error } = await versionFile(demoId, number);
  if (error || !data) return null;
  try {
    const raw = fixedWhenMasked(JSON.parse(await data.text()) as Record<string, unknown>);
    const paths = new Set<string>();
    collect(raw, paths);
    const urls = new Map<string, string>();
    if (paths.size) {
      const signed = await signPublished([...paths].map((p) => `${demoId}/${p}`));
      if (signed.error) return null;
      for (const u of signed.data)
        if (u.path && u.signedUrl) urls.set(u.path.slice(demoId.length + 1), u.signedUrl);
    }
    const parsed = manifestSchema.safeParse(withUrls(raw, urls));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
