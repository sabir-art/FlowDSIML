// L27 (b) : paquet SCORM d'une démo publiée, fabriqué par le serveur. Le zip est écrit en flux, fichier par fichier :
// la mémoire reste à la taille du plus gros fichier, ce qui garde le plafond de 500 Mo de la spec L16 §4 malgré la
// mémoire limitée d'une fonction Edge. Contenu identique au paquet que l'app assemblait : lecteur hors ligne
// (offline.gen.js), manifeste publié, captures et voix de la version publiée, manifeste IMS.
import {
  imsManifest,
  indexHtml,
  packageJs,
  parseManifest,
  scormFileName,
  strToU8,
  Zip,
  ZipDeflate,
  ZipPassThrough,
} from '../_shared/exports/exports.gen.js';
import { css as offlineCss, js as offlineJs } from '../_shared/exports/offline.gen.js';
import { attachment, jsonResult, refusal, UUID, type Deps, type Result } from './lib.ts';

// ===== Contrat =====

/** Plafond du paquet (spec L16 §4). */
export const MAX_PACKAGE_BYTES = 500 * 1024 * 1024;

export interface ScormOptions {
  version: '1.2' | '2004';
  pass: { kind: 'steps' } | { kind: 'quiz'; min: number };
  stats: boolean;
}

/** Options valides (version, critère de réussite, statistiques), sinon null. */
export function readScormOptions(v: unknown): ScormOptions | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.version !== '1.2' && o.version !== '2004') return null;
  if (typeof o.stats !== 'boolean') return null;
  const p = o.pass as Record<string, unknown> | null;
  if (!p || typeof p !== 'object') return null;
  if (p.kind === 'steps') return { version: o.version, pass: { kind: 'steps' }, stats: o.stats };
  const min = p.min;
  if (p.kind !== 'quiz' || typeof min !== 'number' || !Number.isInteger(min) || min < 0 || min > 100)
    return null;
  return { version: o.version, pass: { kind: 'quiz', min }, stats: o.stats };
}

// ===== Fichiers de la version publiée =====

/** Chemin relatif sûr dans le dossier de la démo : ni adresse, ni « .. », ni chemin absolu. */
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

/** Capture lisible : non vide et de type PNG, JPEG, GIF ou WebP d'après ses premiers octets. */
export function isImage(b: Uint8Array): boolean {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  return (
    b.length > 12 &&
    (at(0, 0x89, 0x50, 0x4e, 0x47) ||
      at(0, 0xff, 0xd8, 0xff) ||
      at(0, 0x47, 0x49, 0x46, 0x38) ||
      (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)))
  );
}

interface Media {
  path: string;
  /** Taille lue avant le flux ; le fichier lu ensuite doit avoir exactement cette taille. */
  size?: number;
  /** Capture : première étape qui l'utilise (cause affichée si elle est illisible) ; voix : null. */
  step: { n: number; id: string } | null;
}

type ManifestStep = {
  id: string;
  image?: { url?: string } | null;
  beforeAfter?: { before: { url?: string } } | null;
  voice?: { src?: string } | null;
};

/** Captures (dont la capture « Avant », L17) puis voix off (L28 035), sans doublon, dans l'ordre des étapes. */
export function mediaOf(steps: ManifestStep[]): Media[] {
  const seen = new Set<string>();
  const out: Media[] = [];
  steps.forEach((s, i) => {
    for (const u of [s.image?.url, s.beforeAfter?.before.url])
      if (u && safePath(u) && !seen.has(u)) {
        seen.add(u);
        out.push({ path: u, step: { n: i + 1, id: s.id } });
      }
  });
  for (const s of steps) {
    const u = s.voice?.src;
    if (u && safePath(u) && !seen.has(u)) {
      seen.add(u);
      out.push({ path: u, step: null });
    }
  }
  return out;
}

// (sans propriétés de paramètre : le faux Supabase des e2e importe ce fichier avec Node, types seulement retirés)
/**
 * Taille exacte du zip écrit par fflate (entrées sans compression ou déjà compressées, en flux) : en-tête local
 * (30 octets + nom), données, descripteur (16), entrée du répertoire central (46 + nom), fin de répertoire (22).
 * Vérifiée par scorm_test.ts contre la sortie réelle : l'app compare cette taille aux octets reçus.
 */
export function zipSize(entries: Array<{ name: string; bytes: number }>): number {
  const enc = new TextEncoder();
  return entries.reduce((n, e) => n + 30 + 16 + 46 + 2 * enc.encode(e.name).length + e.bytes, 22);
}

/** Taille d'un texte compressé exactement comme dans le flux (même classe ZipDeflate, niveau 6). */
function deflatedSize(name: string, bytes: Uint8Array): number {
  let n = 0;
  const z = new Zip();
  z.ondata = (_e: Error | null, c: Uint8Array) => {
    n += c.length;
  };
  const f = new ZipDeflate(name, { level: 6 });
  z.add(f);
  f.push(bytes, true);
  z.end();
  return n - zipSize([{ name, bytes: 0 }]);
}

class Failure extends Error {
  status: number;
  body: Record<string, unknown>;
  constructor(status: number, body: Record<string, unknown>) {
    super(String(body.error));
    this.status = status;
    this.body = body;
  }
}

// ===== Fabrication =====

/**
 * POST { demo, format: 'scorm', options } : paquet SCORM de la version publiée, en flux.
 * Avant le premier octet : refus du ticket (403, 409, 429), capture absente (422 IMAGE) ou illisible
 * (422 IMAGE_UNREADABLE, d'après ses premiers octets), avec l'étape ; paquet trop
 * lourd (413 TOO_BIG), autre échec (500 FAILED) ; la ligne du journal passe alors en « Échec ».
 * Pendant le flux : une capture illisible ou un fichier manquant coupe le flux (le client voit une erreur réseau) et
 * la ligne passe en « Échec » ; à la fin, elle est notée « serveur » avec la taille réelle.
 */
export async function exportScorm(
  body: Record<string, unknown>,
  deps: Deps,
  trackUrl: string,
): Promise<Result> {
  const demo = String(body.demo ?? '');
  const opts = readScormOptions(body.options);
  if (!UUID.test(demo) || body.format !== 'scorm' || !opts) return jsonResult(400, { error: 'BAD_REQUEST' });

  const t = await deps.ticket(demo, 'scorm');
  if (!t.ok) return refusal(t);

  // ----- Contrôles avant le flux -----
  let plan: {
    name: string;
    texts: Array<[string, Uint8Array]>;
    media: Media[];
    /** Octets des captures, écrites en premier : l'app en tire « Captures n sur N ». */
    imagesBytes: number;
    /** Taille exacte du zip, annoncée à l'app (x-export-size). */
    size: number;
    number: number;
  };
  let versionId: string;
  try {
    const pub = await deps.published(demo);
    if (!pub) throw new Failure(500, { error: 'FAILED' });
    versionId = pub.versionId;
    // Manifeste tel que publié (flous déjà incrustés dans les captures, variables par défaut)
    const json = await deps.asset(demo, `v${pub.number}.json`);
    if (!json) throw new Failure(500, { error: 'FAILED' });
    const manifest = parseManifest(JSON.parse(new TextDecoder().decode(json)));
    const title = manifest.title || pub.title;
    const media = mediaOf(manifest.steps as ManifestStep[]);
    let estimate = 0;
    let imagesBytes = 0;
    for (const m of media) {
      const n = await deps.size(demo, m.path);
      if (n === null || n === 0)
        throw m.step
          ? new Failure(422, { error: 'IMAGE', step: m.step.n, stepId: m.step.id })
          : new Failure(500, { error: 'FAILED' });
      // Capture illisible (pas une image PNG, JPEG, GIF ou WebP) : refusée avant le flux, avec son étape
      if (m.step) {
        const head = await deps.head(demo, m.path);
        if (!head || !isImage(head))
          throw new Failure(422, { error: 'IMAGE_UNREADABLE', step: m.step.n, stepId: m.step.id });
      }
      m.size = n;
      estimate += n;
      if (m.step) imagesBytes += n;
      if (estimate > MAX_PACKAGE_BYTES) throw new Failure(413, { error: 'TOO_BIG' });
    }
    const images = media.filter((m) => m.step).map((m) => m.path);
    const texts: Array<[string, Uint8Array]> = [
      ['index.html', strToU8(indexHtml(title, manifest.locale))],
      ['package.js', strToU8(packageJs(manifest, opts, trackUrl))],
      ['tutoclick.js', strToU8(offlineJs)],
      ['tutoclick.css', strToU8(offlineCss)],
      [
        'imsmanifest.xml',
        strToU8(
          imsManifest(opts.version, {
            id: demo,
            title,
            files: ['index.html', 'package.js', 'tutoclick.js', 'tutoclick.css', ...images],
            mastery: opts.pass.kind === 'quiz' ? opts.pass.min : null,
          }),
        ),
      ],
    ];
    // Textes compressés comme dans le flux, pour la taille exacte
    const size = zipSize([
      ...media.map((m) => ({ name: m.path, bytes: m.size! })),
      ...texts.map(([name, b]) => ({ name, bytes: deflatedSize(name, b) })),
    ]);
    plan = { name: scormFileName(title, opts.version), texts, media, imagesBytes, size, number: pub.number };
  } catch (e) {
    await deps.failed(t.id);
    return e instanceof Failure ? jsonResult(e.status, e.body) : jsonResult(500, { error: 'FAILED' });
  }

  // ----- Flux du zip -----
  let sent = 0;
  let next = 0;
  let closed = false;
  /** Fin du flux (livré, en échec ou interrompu) : la ligne du journal n'est notée qu'une fois. */
  let settled = false;
  const fail = async () => {
    if (settled) return;
    settled = true;
    await deps.failed(t.id);
  };
  const zip = new Zip();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      zip.ondata = (err: Error | null, chunk: Uint8Array, final: boolean) => {
        if (settled) return;
        if (err) return controller.error(err);
        sent += chunk.length;
        controller.enqueue(chunk);
        if (final) closed = true;
      };
    },
    async pull(controller) {
      if (settled) return;
      try {
        const m = plan.media[next++];
        if (m) {
          const bytes = await deps.asset(demo, m.path);
          // Fichier absent, illisible ou changé depuis le contrôle : flux coupé (zip jamais fermé)
          if (!bytes || bytes.length !== m.size || (m.step && !isImage(bytes))) throw new Error('MEDIA');
          if (sent + bytes.length > MAX_PACKAGE_BYTES) throw new Error('TOO_BIG');
          const f = new ZipPassThrough(m.path);
          zip.add(f);
          f.push(bytes, true);
          return;
        }
        // Après les captures et les voix (stockées telles quelles) : textes compressés, dont le lecteur
        for (const [name, bytes] of plan.texts) {
          const f = new ZipDeflate(name, { level: 6 });
          zip.add(f);
          f.push(bytes, true);
        }
        zip.end();
        if (!closed || sent !== plan.size) throw new Error('ZIP');
        if (settled) return;
        settled = true;
        await deps.done(t.id, sent);
        controller.close();
      } catch (e) {
        if (settled) return;
        await fail();
        controller.error(e);
      }
    },
    async cancel() {
      // Téléchargement interrompu par le client : aucun paquet livré
      await fail();
    },
  });
  return {
    status: 200,
    body: stream,
    headers: {
      'content-type': 'application/zip',
      'content-disposition': attachment(plan.name),
      'cache-control': 'no-store',
      'x-export-id': t.id,
      'x-export-size': String(plan.size),
      // Captures écrites en premier : l'app affiche « Captures n sur N » d'après les octets reçus
      'x-export-images': String(plan.media.filter((m) => m.step).length),
      'x-export-images-size': String(plan.imagesBytes),
      'x-export-version': String(plan.number),
      'x-export-version-id': versionId,
    },
  };
}
