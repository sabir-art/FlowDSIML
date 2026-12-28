// A8 : téléchargement des ressources d'une page capturée (images, polices, CSS, données), pour le service worker.
// Lot 16 : la barre de capture HTML s'en sert aussi depuis la page, pour les images et les polices (la demande
// porte alors la provenance de la page, exigée par certains serveurs d'images) ; même règle, mêmes limites.
// Déplacé tel quel de entrypoints/background.ts. La règle (adresses, hôtes, types, tailles) est dans assetPolicy.ts.
import {
  ASSET_MAX_BYTES,
  DATA_MAX_BYTES,
  assetDecision,
  assetTimeout,
  assetTooLong,
  assetTypeAllowed,
  type AssetKind,
} from './assetPolicy';

export async function toDataUrl(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(bin)}`;
}
/** Corps lu par morceaux, abandonné dès que la limite est dépassée (la longueur annoncée peut manquer). */
async function readBounded(res: Response, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = res.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(new ArrayBuffer(size));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}
/**
 * Ressource de la page capturée : image en WebP, police, CSS. La demande suit la règle de
 * lib/assetPolicy (adresse, hôte, cookies du site capturé seulement), y compris après une redirection ;
 * le type et la taille de la réponse sont contrôlés avant tout retour à la page.
 */
export async function fetchAsset(
  rawUrl: unknown,
  kind: unknown,
  pageUrl: string | undefined,
): Promise<string | null> {
  return (await fetchAssetTimed(rawUrl, kind, pageUrl)).data;
}
/**
 * 0.4.34 (P1-2) : la même lecture, qui dit aussi si le serveur a été trop lent (`slow`). Une ressource trop lente
 * n'est pas redemandée par un autre chemin : la copie continue sans elle.
 */
export async function fetchAssetTimed(
  rawUrl: unknown,
  kind: unknown,
  pageUrl: string | undefined,
): Promise<{ data: string | null; slow: boolean }> {
  let slow = false;
  const data = await read(rawUrl, kind, pageUrl, () => (slow = true));
  return { data, slow: slow && data === null };
}
async function read(
  rawUrl: unknown,
  kind: unknown,
  pageUrl: string | undefined,
  late: () => void,
): Promise<string | null> {
  const ask = assetDecision(rawUrl, kind, pageUrl);
  if (!ask) return null;
  const k = kind as AssetKind;
  const stop = new AbortController();
  const timer = setTimeout(() => {
    late();
    stop.abort();
  }, assetTimeout(k));
  try {
    const res = await fetch(ask.url, {
      credentials: ask.credentials,
      redirect: 'follow',
      signal: stop.signal,
    });
    if (!res.ok) return null;
    // Redirection : l'adresse finale doit satisfaire la même règle
    if (res.url && res.url !== ask.url && !assetDecision(res.url, k, pageUrl)) return null;
    const type = res.headers.get('content-type');
    if (!assetTypeAllowed(k, type) || assetTooLong(res.headers.get('content-length'))) return null;
    const bytes = await readBounded(res, ASSET_MAX_BYTES);
    if (!bytes) return null;
    const blob = new Blob([bytes], { type: (type ?? '').split(';')[0]!.trim() });
    if (k === 'css' || k === 'js') return await blob.text();
    // Sandbox v2 : réponse relue pour être rejouée (type et statut gardés, 1 Mo au plus)
    if (k === 'data')
      return bytes.length > DATA_MAX_BYTES
        ? null
        : JSON.stringify({ type: blob.type, status: res.status, body: await blob.text() });
    if (k === 'font') return toDataUrl(blob);
    if (/svg/.test(blob.type)) return toDataUrl(new Blob([blob], { type: 'image/svg+xml' }));
    try {
      const bmp = await createImageBitmap(blob);
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      c.getContext('2d')!.drawImage(bmp, 0, 0);
      return toDataUrl(await c.convertToBlob({ type: 'image/webp', quality: 0.82 }));
    } catch {
      return toDataUrl(blob);
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
