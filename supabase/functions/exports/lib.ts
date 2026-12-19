// L27 (b) : fabrication par le serveur de la version accessible (HTML) d'une démo publiée, et contrat commun de la
// fonction (dépendances, réponses, refus du ticket ; le paquet SCORM est dans scorm.ts). Logique pure : les accès
// (ticket au nom du membre, lecture de la version publiée et des captures, journal) sont passés en dépendances,
// pour les tests Deno. Le fichier est rendu dans la réponse : rien n'est stocké.
import {
  brandOf,
  demoLang,
  fileName,
  parseManifest,
  renderAccessibleHtml,
  stepsFromManifest,
} from '../_shared/exports/exports.gen.js';

// ===== Contrat =====

/** Plafond des captures intégrées (octets) : au-delà, « fichier trop lourd », la ligne passe en « Échec ». */
export const MAX_IMAGES_BYTES = 60 * 1024 * 1024;
/** Plafond d'un texte fourni par l'app (modèles des titres et des alternatives). */
const MAX_TEXT = 300;

/** Textes du fichier, fournis par l'app dans la langue de la démo ; {{n}} et {{title}} remplis ici. */
export interface HtmlTexts {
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
const TEXT_KEYS: Array<keyof HtmlTexts> = [
  'skip',
  'toc',
  'step',
  'altCapture',
  'altTarget',
  'altVideo',
  'transcript',
  'quiz',
  'noChapter',
  'allSteps',
  'generated',
];

export type Ticket = { ok: true; id: string } | { ok: false; code: string; minutes?: number };

export interface Published {
  title: string;
  versionId: string;
  workspace: string;
  number: number;
  manifest: unknown;
}

export interface Deps {
  /** export_begin au nom du membre (règle, accès, publication, plafond, journal). */
  ticket(demo: string, format: 'html' | 'scorm'): Promise<Ticket>;
  /** Version publiée, lue avec la clé de service, seulement après un ticket accordé. */
  published(demo: string): Promise<Published | null>;
  /** Fichier du bucket « published » de la démo (chemin relatif du manifeste), ou null. */
  asset(demo: string, path: string): Promise<Uint8Array | null>;
  /** Taille de ce fichier sans le lire (contrôle avant un paquet en flux), ou null s'il manque. */
  size(demo: string, path: string): Promise<number | null>;
  /** Premiers octets (16) de ce fichier, sans le lire en entier (type d'une capture avant le flux), ou null. */
  head(demo: string, path: string): Promise<Uint8Array | null>;
  /** Ligne du journal : fabriquée par le serveur, avec sa taille ; ou en échec. */
  done(id: string, size: number): Promise<void>;
  failed(id: string): Promise<void>;
}

export interface Result {
  status: number;
  body: Uint8Array<ArrayBuffer> | string | ReadableStream<Uint8Array>;
  headers: Record<string, string>;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const jsonResult = (status: number, body: unknown): Result => ({
  status,
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

/** Refus du ticket : 403 (FORBIDDEN, RULE_EXPORTS), 409 (NOT_PUBLISHED), 429 (RATE_LIMIT, minutes), sans fichier. */
export function refusal(t: { code: string; minutes?: number }): Result {
  const status = t.code === 'RATE_LIMIT' ? 429 : t.code === 'NOT_PUBLISHED' ? 409 : 403;
  return jsonResult(status, { error: t.code, ...(t.minutes ? { minutes: t.minutes } : {}) });
}

/** En-tête de téléchargement (nom simple pour les vieux clients, nom UTF-8 sinon). */
export const attachment = (name: string) =>
  `attachment; filename="${name.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`;

// ===== Entrée =====

/** Textes valides (chaînes, au plus 300 caractères chacune), sinon null. */
export function readTexts(v: unknown): HtmlTexts | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const out = {} as HtmlTexts;
  for (const k of TEXT_KEYS) {
    const s = o[k];
    if (typeof s !== 'string' || s.length > MAX_TEXT) return null;
    out[k] = s;
  }
  return out;
}

/** Modèle rempli : chaque valeur insérée l'est en texte (le rendu échappe tout le HTML ensuite). */
export const fill = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

// ===== Captures =====

/**
 * Chemin relatif sûr dans le dossier de la démo : ni adresse, ni « .. », ni chemin absolu. Les chemins viennent du
 * manifeste publié ; la fonction lit le seau « published » avec la clé de service, d'où ce contrôle (HTML et SCORM).
 */
export function safePath(p: string): boolean {
  return (
    p.length > 0 &&
    p.length <= 300 &&
    !/^(https?:|data:|blob:)/.test(p) &&
    !p.startsWith('/') &&
    !p.includes('\\') &&
    !p.split('/').some((s) => s === '..' || s === '.' || s === '')
  );
}

const MIME: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
};

/** Type d'image d'après l'extension du chemin publié (rien d'autre n'est intégré : ni SVG, ni HTML). */
export function mimeOf(path: string): string | null {
  const ext = path.split('?')[0]!.split('.').pop()?.toLowerCase() ?? '';
  return MIME[ext] ?? null;
}

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

class TooBig extends Error {}

// ===== Fabrication =====

/**
 * POST { demo, format: 'html', images, text, texts } : version accessible de la version publiée.
 * Refus du ticket : 403 (FORBIDDEN, RULE_EXPORTS), 409 (NOT_PUBLISHED), 429 (RATE_LIMIT, minutes), sans fichier.
 */
export async function exportHtml(body: Record<string, unknown>, deps: Deps): Promise<Result> {
  const demo = String(body.demo ?? '');
  const texts = readTexts(body.texts);
  if (!UUID.test(demo) || body.format !== 'html' || !texts) return jsonResult(400, { error: 'BAD_REQUEST' });
  const images = body.images !== false;
  const text = body.text !== false;

  const t = await deps.ticket(demo, 'html');
  if (!t.ok) return refusal(t);
  try {
    const pub = await deps.published(demo);
    if (!pub) throw new Error('NO_VERSION');
    const m = parseManifest(pub.manifest);
    const steps = stepsFromManifest(m);
    // Captures entières (recadrage en CSS) ; étape vidéo : pas d'image (le serveur ne décode pas la vidéo)
    const imgs = new Map<number, string | null>();
    let total = 0;
    if (images)
      for (const [i, st] of steps.entries()) {
        const path = st.imageUrl;
        const mime = path ? mimeOf(path) : null;
        // Adresse, chemin hors du dossier de la démo ou type inconnu : étape sans capture
        if (!path || !mime || !safePath(path)) {
          imgs.set(i, null);
          continue;
        }
        const bytes = await deps.asset(demo, path);
        if (!bytes) throw new Error('IMAGE');
        total += bytes.length;
        if (total > MAX_IMAGES_BYTES) throw new TooBig();
        imgs.set(i, `data:${mime};base64,${base64(bytes)}`);
      }
    const exportDemo = {
      title: m.title || pub.title,
      workspace: m.workspaceName || pub.workspace,
      brand: brandOf(m.theme),
      logo: null,
      version: pub.number,
      url: null,
      context: '',
      showBranding: false,
      device: m.device === 'mobile' ? ('mobile' as const) : ('desktop' as const),
      // D23 (r105) : une seule langue, le document est déclaré en français
      lang: demoLang('fr'),
      chapters: m.chapters.map((c: { id: string; title: string }) => ({ id: c.id, title: c.title })),
      questions: (m.quiz?.questions ?? []).map((q: { prompt: string }) => q.prompt).filter(Boolean),
      steps,
    };
    const html = renderAccessibleHtml(
      exportDemo,
      imgs,
      { images, text, cssCrop: true },
      {
        skip: texts.skip,
        toc: texts.toc,
        stepHeading: (n: number, title: string) => fill(texts.step, { n, title }),
        altCapture: (title: string) => fill(texts.altCapture, { title }),
        altTarget: texts.altTarget,
        altVideo: (title: string) => fill(texts.altVideo, { title }),
        transcript: texts.transcript,
        quiz: texts.quiz,
        noChapter: texts.noChapter,
        allSteps: texts.allSteps,
        generated: fill(texts.generated, { version: pub.number }),
      },
    );
    const bytes = new TextEncoder().encode(html);
    await deps.done(t.id, bytes.length);
    const name = fileName(exportDemo.title, 'accessible.html');
    return {
      status: 200,
      body: bytes,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'content-disposition': attachment(name),
        'cache-control': 'no-store',
        'x-export-id': t.id,
      },
    };
  } catch (e) {
    await deps.failed(t.id);
    return jsonResult(e instanceof TooBig ? 413 : 500, { error: e instanceof TooBig ? 'TOO_BIG' : 'FAILED' });
  }
}
