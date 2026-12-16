/**
 * L27 (b) : version accessible (HTML) et paquet SCORM fabriqués par le serveur (fonction Edge `exports`). Le serveur
 * demande lui-même le ticket (règle de l'espace, accès, journal) : l'app n'en demande pas. Le fichier revient dans la
 * réponse (le paquet SCORM en flux).
 */
import { supabase } from '../../lib/supabase';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../lib/env';
import { ExportRefused } from './exportTicket';

/** Textes du fichier, dans la langue de la démo ; {{n}}, {{title}} et {{version}} sont remplis par le serveur. */
export interface ServerHtmlTexts {
  skip: string;
  toc: string;
  step: string;
  altCapture: string;
  altTarget: string;
  altVideo: string;
  transcript: string;
  quiz: string;
  noChapter: string;
  allSteps: string;
  generated: string;
}

/** Paquet reçu incomplet (flux coupé) : taille différente de celle annoncée, aucun fichier gardé. */
export class ExportTruncated extends Error {}

/** Fichier trop lourd pour être fabriqué par le serveur : rien n'a été créé. */
export class ExportTooBig extends Error {}

/** Capture absente ou illisible dans la version publiée : numéro (à partir de 1) et identifiant de l'étape. */
export class ExportImageMissing extends Error {
  constructor(readonly step: { n: number; id: string }) {
    super('IMAGE');
  }
}

/** Nom du fichier lu dans content-disposition (filename*, sinon filename), ou le nom de secours. */
export function nameFrom(header: string | null, fallback: string): string {
  const star = header?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star);
    } catch {
      // nom mal codé : on garde le nom simple
    }
  }
  return header?.match(/filename="([^"]+)"/i)?.[1] ?? fallback;
}

/** Appel de la fonction ; une réponse d'erreur devient ExportRefused, ExportTooBig, ExportImageMissing ou Error. */
async function callExports(body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/exports`, {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      authorization: `Bearer ${data.session?.access_token ?? SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
  if (res.ok) return res;
  const err = (await res.json().catch(() => ({}))) as {
    error?: string;
    minutes?: number;
    step?: number;
    stepId?: string;
  };
  if (err.error === 'TOO_BIG') throw new ExportTooBig('TOO_BIG');
  // Capture absente (IMAGE) ou illisible (IMAGE_UNREADABLE) : même écran, avec l'étape à corriger
  if (
    (err.error === 'IMAGE' || err.error === 'IMAGE_UNREADABLE') &&
    typeof err.step === 'number' &&
    typeof err.stepId === 'string'
  )
    throw new ExportImageMissing({ n: err.step, id: err.stepId });
  if (err.error && /^(RULE_EXPORTS|FORBIDDEN|NOT_PUBLISHED|RATE_LIMIT)$/.test(err.error))
    throw new ExportRefused(err.error, typeof err.minutes === 'number' ? err.minutes : null);
  throw new Error(err.error || `HTTP_${res.status}`);
}

export async function serverHtml(
  demoId: string,
  opts: { images: boolean; text: boolean },
  texts: ServerHtmlTexts,
  signal: AbortSignal,
  fallbackName: string,
): Promise<{ bytes: Uint8Array; name: string }> {
  const res = await callExports({ demo: demoId, format: 'html', ...opts, texts }, signal);
  return {
    bytes: new Uint8Array(await res.arrayBuffer()),
    name: nameFrom(res.headers.get('content-disposition'), fallbackName),
  };
}

/** Options du paquet SCORM (mêmes champs que @flowdsiml/exports/scorm). */
export interface ServerScormOptions {
  version: '1.2' | '2004';
  pass: { kind: 'steps' } | { kind: 'quiz'; min: number };
  stats: boolean;
}

export interface ServerScorm {
  bytes: Uint8Array;
  name: string;
  versionId: string;
  versionNumber: number;
}

/**
 * Paquet SCORM de la version publiée, reçu en flux. `onProgress` : captures reçues (le serveur écrit les captures en
 * premier et annonce leur nombre et leurs octets).
 */
export async function serverScorm(
  demoId: string,
  options: ServerScormOptions,
  signal: AbortSignal,
  fallbackName: string,
  onProgress?: (done: number, total: number) => void,
): Promise<ServerScorm> {
  const res = await callExports({ demo: demoId, format: 'scorm', options }, signal);
  const expected = Number(res.headers.get('x-export-size'));
  const images = Number(res.headers.get('x-export-images')) || 0;
  const imagesBytes = Number(res.headers.get('x-export-images-size')) || 0;
  // Recette UX (P3) : le compte ne recule jamais et n'atteint N qu'une fois le paquet reçu et vérifié
  let shown = 0;
  onProgress?.(0, images);
  const chunks: Uint8Array[] = [];
  let received = 0;
  const reader = res.body?.getReader();
  if (!reader) throw new Error('NO_BODY');
  for (;;) {
    // Flux coupé par le serveur (erreur en cours de fabrication) : la lecture échoue
    const { done, value } = await reader.read().catch((e: unknown) => {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      throw new ExportTruncated('TRUNCATED');
    });
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (images && imagesBytes) {
      const n = Math.min(images - 1, Math.floor((images * Math.min(received, imagesBytes)) / imagesBytes));
      if (n > shown) onProgress?.((shown = n), images);
    }
  }
  // Taille reçue différente de la taille annoncée : paquet incomplet, rien n'est gardé
  if (!Number.isFinite(expected) || expected <= 0 || received !== expected)
    throw new ExportTruncated('TRUNCATED');
  onProgress?.(images, images);
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  return {
    bytes,
    name: nameFrom(res.headers.get('content-disposition'), fallbackName),
    versionId: res.headers.get('x-export-version-id') ?? '',
    versionNumber: Number(res.headers.get('x-export-version')) || 1,
  };
}
