/**
 * L27 (b) : version accessible (HTML) fabriquée par le serveur (fonction Edge `exports`). Le serveur demande lui-même
 * le ticket (règle de l'espace, accès, journal) : l'app n'en demande pas. Le fichier revient dans la réponse.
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

/** Fichier trop lourd pour être fabriqué par le serveur : rien n'a été créé. */
export class ExportTooBig extends Error {}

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

export async function serverHtml(
  demoId: string,
  opts: { images: boolean; text: boolean },
  texts: ServerHtmlTexts,
  signal: AbortSignal,
  fallbackName: string,
): Promise<{ bytes: Uint8Array; name: string }> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/exports`, {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      authorization: `Bearer ${data.session?.access_token ?? SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ demo: demoId, format: 'html', ...opts, texts }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; minutes?: number };
    if (err.error === 'TOO_BIG') throw new ExportTooBig('TOO_BIG');
    if (err.error && /^(RULE_EXPORTS|FORBIDDEN|NOT_PUBLISHED|RATE_LIMIT)$/.test(err.error))
      throw new ExportRefused(err.error, typeof err.minutes === 'number' ? err.minutes : null);
    throw new Error(err.error || `HTTP_${res.status}`);
  }
  return {
    bytes: new Uint8Array(await res.arrayBuffer()),
    name: nameFrom(res.headers.get('content-disposition'), fallbackName),
  };
}
