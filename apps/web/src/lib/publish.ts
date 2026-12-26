import { inParallel } from './parallel';
import {
  DEFAULT_FRAME,
  MASK_RADIUS,
  MASK_TINT_ALPHA,
  maskIntensity,
  maskPixelBlock,
  maskTintColor,
  type Mask,
} from '@flowdsiml/manifest';
import type { Json } from '@flowdsiml/supabase-types';
import { LAYER_RADIUS, LAYER_SHADOW } from './layers';
import { bakeStepCrop, croppedUrl, stepCut } from './publishCrop';
import { htmlEdits, type PublishedHtml } from './publishHtml';
import { bakeStepMasks, fullPageFrame, maskedFullPageUrl, maskedUrl, showsFullPage } from './publishMasks';
import { redrawCover } from './cover';
import { supabase } from './supabase';

interface PublishResult {
  versionId: string;
  number: number;
  manifest: Record<string, unknown> & {
    steps: Array<{
      id: string;
      blurs: Mask[];
      image: { url: string; width: number; height: number } | null;
      /** L25-02 : recadrage ; masques et images ajoutées sont relatifs au cadre recadré. */
      options?:
        ({ crop?: Frame | null; fullPage?: { url?: string } | null } & Record<string, unknown>) | null;
      /** L17 : capture « Avant » d'une étape Avant / Après (flous incrustés comme blurs). */
      beforeAfter?: { before: { url: string }; beforeBlurs: Mask[] } | null;
      /** A8 : page HTML ; ses modifications sont appliquées au fichier publié. */
      html?: PublishedHtml | null;
      hotspots?: Array<{ sel?: string | null }>;
    }>;
  };
  /** F7 / A8 : bucket source (captures par défaut ; videos, copiées sans retouche, ou html). */
  copies: Array<{
    from: string;
    to: string;
    bucket?: 'videos' | 'html' | 'html_live' | 'voices';
    /** Images ajoutées visibles de l'étape (chemins du bucket captures), du dessous vers le dessus. */
    images?: Array<Frame & { path: string; opacity?: number; rounded?: boolean; shadow?: boolean }>;
  }>;
}

type Frame = { x: number; y: number; w: number; h: number };
/** Image ajoutée prête à être dessinée (retours client du 24/11 §1). */
export type BurnLayer = Frame & {
  image: CanvasImageSource;
  opacity?: number;
  rounded?: boolean;
  shadow?: boolean;
};

/**
 * Masque réellement les zones sensibles dans les pixels (et pas seulement en CSS) :
 * l'image publiée ne doit pas contenir la donnée d'origine.
 * - Flou : pixellisation forte + flou, pour résister à un « dé-floutage » naïf ;
 * - Pixels (L12-01) : gros pixels nets ;
 * - Aplat (L12-01) : couleur pleine, texte facultatif ; rien de l'original n'est lisible.
 */
export function burnBlurs(
  src: Blob,
  blurs: Array<Partial<Mask> & Pick<Mask, 'x' | 'y' | 'w' | 'h'>>,
): Promise<Blob> {
  return burnStep(src, { blurs });
}

/**
 * Image publiée d'une étape : les images ajoutées sont dessinées sur la capture, puis les masques
 * par-dessus (un masque couvre donc aussi une image ajoutée). Positions relatives au cadre de l'étape :
 * avec un recadrage, elles sont ramenées dans l'image entière, que le lecteur recadre à l'affichage.
 */
export async function burnStep(
  src: Blob,
  {
    blurs = [],
    layers = [],
    crop = null,
    cut = false,
    type = 'image/webp',
  }: {
    blurs?: Array<Partial<Mask> & Pick<Mask, 'x' | 'y' | 'w' | 'h'>>;
    layers?: BurnLayer[];
    crop?: Frame | null;
    /** Dette 1 : image de sortie découpée au cadre (la zone hors cadre n'est pas publiée). */
    cut?: boolean;
    /** Format de sortie : WebP pour la publication, PNG pour « Télécharger la capture » (P1-1). */
    type?: 'image/webp' | 'image/png';
  },
): Promise<Blob> {
  const bmp = await createImageBitmap(src);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  // Cadre de l'étape dans l'image (l'image entière sans recadrage)
  const fx = (crop?.x ?? 0) * bmp.width;
  const fy = (crop?.y ?? 0) * bmp.height;
  const fw = (crop?.w ?? 1) * bmp.width;
  const fh = (crop?.h ?? 1) * bmp.height;
  // EXT-02 §6.2 : les réglages sont donnés à l'échelle d'un cadre de 1 280 px de large
  const scale = fw / 1280;
  for (const l of layers) {
    const w = Math.max(1, Math.round(l.w * fw));
    const h = Math.max(1, Math.round(l.h * fh));
    const tile = document.createElement('canvas');
    tile.width = w;
    tile.height = h;
    const tctx = tile.getContext('2d')!;
    if (l.rounded) {
      tctx.beginPath();
      tctx.roundRect(0, 0, w, h, Math.min(LAYER_RADIUS * scale, w / 2, h / 2));
      tctx.clip();
    }
    tctx.drawImage(l.image, 0, 0, w, h);
    ctx.save();
    // Rien hors du cadre de l'étape
    ctx.beginPath();
    ctx.rect(fx, fy, fw, fh);
    ctx.clip();
    ctx.globalAlpha = Math.min(100, Math.max(10, l.opacity ?? 100)) / 100;
    if (l.shadow) {
      ctx.shadowColor = LAYER_SHADOW.canvas;
      ctx.shadowBlur = LAYER_SHADOW.blur * scale;
      ctx.shadowOffsetY = LAYER_SHADOW.y * scale;
    }
    ctx.drawImage(tile, Math.round(fx + l.x * fw), Math.round(fy + l.y * fh));
    ctx.restore();
  }
  for (const b of blurs) {
    const x = Math.floor(fx + b.x * fw);
    const y = Math.floor(fy + b.y * fh);
    // Jusqu'au dernier pixel de la zone, arrondis compris
    const w = Math.max(1, Math.ceil(fx + (b.x + b.w) * fw) - x);
    const h = Math.max(1, Math.ceil(fy + (b.y + b.h) * fh) - y);
    const style = b.style ?? 'blur';
    const tuned = typeof b.intensity === 'number';
    ctx.save();
    // Forme : tout ce qui suit est limité à la zone (arrondi, ellipse inscrite, ou rectangle d'une zone
    // réglée). Une zone d'avant ce réglage est rendue comme avant, sans découpe.
    if (b.shape === 'ellipse' || b.shape === 'rounded' || tuned) {
      ctx.beginPath();
      if (b.shape === 'ellipse') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else if (b.shape === 'rounded') ctx.roundRect(x, y, w, h, Math.min(MASK_RADIUS * scale, w / 2, h / 2));
      else ctx.rect(x, y, w, h);
      ctx.clip();
    }
    if (style === 'solid') {
      ctx.fillStyle = /^#[0-9a-fA-F]{6}$/.test(b.color ?? '') ? b.color! : '#2A2F3A';
      ctx.fillRect(x, y, w, h);
      if (b.text) {
        const size = Math.max(10, Math.min(h * 0.45, 28 * scale));
        ctx.font = `600 ${size}px system-ui, sans-serif`;
        ctx.fillStyle = textOn(ctx.fillStyle as string);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.text, x + w / 2, y + h / 2, w - 8);
      }
      ctx.restore();
      continue;
    }
    // Réduction puis agrandissement : c'est elle qui rend le texte illisible, quel que soit le réglage.
    // Pavés : agrandissement sans lissage. Flou : agrandissement lissé, puis flou de l'intensité choisie.
    // Une zone sans réglage garde le rendu d'origine (pavés de 12 px, réduction par 16 et flou de 6 px).
    const factor = style === 'pixels' ? (tuned ? Math.max(8, maskPixelBlock(b) * scale) : 12) : 16;
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(w / factor));
    small.height = Math.max(1, Math.round(h / factor));
    const sctx = small.getContext('2d')!;
    // Vraie moyenne de chaque bloc, comme dans l'aperçu de l'éditeur
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, x, y, w, h, 0, 0, small.width, small.height);
    if (style === 'pixels') {
      ctx.imageSmoothingEnabled = false;
    } else {
      ctx.imageSmoothingEnabled = true;
      // Zone remplacée d'abord, puis adoucie par le flou
      ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
      ctx.filter = tuned ? `blur(${Math.max(1, maskIntensity(b) * scale)}px)` : 'blur(6px)';
    }
    ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
    ctx.filter = 'none';
    const tint = maskTintColor({ ...b, style });
    if (tint) {
      ctx.globalAlpha = MASK_TINT_ALPHA;
      ctx.fillStyle = tint;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }
  bmp.close();
  const out = cut && crop ? cutFrame(canvas, fx, fy, crop) : canvas;
  return new Promise((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), type, 0.88),
  );
}

/** Cadre gardé seul, à la taille que porte le manifeste publié (même arrondi que publishCrop). */
function cutFrame(src: HTMLCanvasElement, fx: number, fy: number, crop: Frame): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(src.width * crop.w));
  out.height = Math.max(1, Math.round(src.height * crop.h));
  out
    .getContext('2d')!
    .drawImage(src, Math.round(fx), Math.round(fy), out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/** Texte lisible (noir ou blanc) sur une couleur de masque. */
export function textOn(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#080808' : '#FFFFFF';
}

/** Fichiers copiés en même temps : assez pour ne plus attendre le réseau, assez peu pour la mémoire (images décodées). */
const COPIES_AT_ONCE = 4;

async function exists(bucket: string, path: string): Promise<boolean> {
  const dir = path.slice(0, path.lastIndexOf('/'));
  const name = path.slice(path.lastIndexOf('/') + 1);
  const { data } = await supabase.storage.from(bucket).list(dir, { search: name, limit: 1 });
  return !!data?.some((f) => f.name === name);
}

/**
 * L25-03 : une démo dont le cadre n'a jamais été réglé est publiée avec le cadre par défaut (celui
 * que montre l'éditeur). Les manifestes publiés avant L25 n'ont pas de cadre.
 */
async function ensureFrame(demoId: string) {
  const d = await supabase.from('demos').select('settings').eq('id', demoId).maybeSingle();
  const settings = (d.data?.settings ?? {}) as { theme?: Record<string, unknown> };
  if (d.error || !d.data || settings.theme?.frame) return;
  await supabase
    .from('demos')
    .update({
      settings: {
        ...settings,
        theme: { ...(settings.theme ?? {}), frame: DEFAULT_FRAME },
      } as NonNullable<Json>,
    })
    .eq('id', demoId);
}

/**
 * Publication en 3 temps :
 * 1. publish_demo (SQL) construit le manifeste immuable et crée la version (pas encore en ligne) ;
 * 2. le client copie les images vers le bucket public (en floutant si besoin) et téléverse le manifeste ;
 * 3. finalize_publication met la version en ligne.
 * Un échec en 2 laisse la version précédente en ligne.
 */
export async function publishDemo(
  demoId: string,
  /** F1 : confirmation RGPD (deux cases) exigée pour toute publication publique, journalisée ; null en mode
   *  « Par domaine e-mail » (D20 : la démo ne sort pas du domaine, aucune case). */
  ack: { reviewed: true; fictional: true } | null,
  onProgress?: (done: number, total: number) => void,
  /** Étapes signalées par la fenêtre Publier (numéros), ajoutées au bilan gardé par la base. */
  pendingSteps: readonly number[] = [],
): Promise<PublishResult> {
  await ensureFrame(demoId);
  const { data, error } = await supabase.rpc('publish_demo', {
    p_demo: demoId,
    p_ack: pendingSteps.length ? { ...ack, pendingSteps: [...pendingSteps] } : ack,
  });
  if (error) throw error;
  const res = data as unknown as PublishResult;
  // L28 035 : le manifeste enregistré porte les voix off (ajoutées par la base) ; pistes copiées en plus
  const ver = await supabase.from('demo_versions').select('manifest').eq('id', res.versionId).single();
  if (ver.error) throw ver.error;
  res.manifest = ver.data.manifest as unknown as PublishResult['manifest'];
  const voiced = await supabase
    .from('steps')
    .select('voice_path')
    .eq('demo_id', demoId)
    .not('voice_path', 'is', null);
  if (voiced.error) throw voiced.error;
  for (const v of voiced.data) {
    const file = v.voice_path?.split('/')[2];
    if (!file) continue;
    res.copies.push({ from: v.voice_path!, to: `${demoId}/assets/voice-${file}`, bucket: 'voices' });
  }
  // r108 : vignette choisie, déjà faite comme l'image publiée (masques incrustés) : copiée telle quelle. La base
  // ne la met dans le manifeste que si le chemin est dans l'espace (migration 20261224110000).
  const coverBlobs = new Map<string, Blob>();
  const cover = typeof res.manifest.cover === 'string' ? res.manifest.cover : null;
  if (cover) {
    const d = await supabase.from('demos').select('cover_path').eq('id', demoId).single();
    if (d.error) throw d.error;
    // Changée entre-temps : la vignette de cette version n'est plus là, on ne copie pas un autre fichier
    if (d.data.cover_path?.endsWith(`/${cover.slice('assets/'.length)}`)) {
      res.copies.push({ from: d.data.cover_path, to: `${demoId}/${cover}` });
      const blob = await redrawCover(d.data.cover_path);
      if (blob) coverBlobs.set(`${demoId}/${cover}`, blob);
    }
  }
  // Masques et recadrage par chemin publié (<demo>/assets/…), pour les appliquer dans les pixels.
  // Dette 1 : une capture recadrée est découpée au cadre (cut) et publiée sous son nom « …-r.webp ».
  const burnByPath = new Map<
    string,
    { blurs: Mask[]; crop: Frame | null; cut: Frame | null; masked?: string }
  >(
    res.manifest.steps
      .filter((s) => s.image)
      .map((s) => [
        `${demoId}/${s.image!.url}`,
        { blurs: s.blurs ?? [], crop: s.options?.crop ?? null, cut: stepCut(s) },
      ]),
  );
  // Page entière : publiée seulement si l'étape la montre (défilement, sans recadrage), avec les masques de l'étape à la
  // place qu'ils ont dans la page. Sinon elle reste dans l'espace ; un fichier déjà publié est mis à jour, pas ajouté.
  const unused = new Set<string>();
  const refresh = new Set<string>();
  for (const s of res.manifest.steps) {
    const url = s.options?.fullPage?.url;
    if (!s.image || !url) continue;
    const path = `${demoId}/${url}`;
    const crop = fullPageFrame(s.options!.fullPage, stepCut(s));
    const shown = showsFullPage(s.options);
    if (s.blurs?.length && crop) {
      const masked = shown ? `${demoId}/${maskedFullPageUrl(s.image.url)}` : path;
      burnByPath.set(path, { blurs: s.blurs, crop, cut: null, masked });
      if (!shown) refresh.add(path);
    } else if (s.blurs?.length || !shown) unused.add(path);
  }
  // L17 : flous de la capture « Avant » incrustés de la même façon
  for (const s of res.manifest.steps)
    if (s.beforeAfter)
      burnByPath.set(`${demoId}/${s.beforeAfter.before.url}`, {
        blurs: s.beforeAfter.beforeBlurs ?? [],
        crop: null,
        cut: null,
      });
  // Page HTML modifiée : ce qui est masqué ou remplacé l'est dans le fichier publié (publishHtml.ts)
  const html = await htmlEdits(demoId, res.manifest.steps, res.copies);
  // Un fichier publié deux fois sous le même nom : le premier compte, comme quand les copies se suivaient
  const seen = new Set<string>();
  const copies = res.copies
    .filter((c) => (c.bucket || !unused.has(c.to)) && !html.held.has(c.to))
    .filter((c) => !seen.has(c.to) && !!seen.add(c.to))
    .map((c) => {
      const burn = c.bucket ? undefined : burnByPath.get(c.to);
      const to = burn?.cut ? croppedUrl(c.to) : c.to;
      // Image masquée ou vignette refaite : son nom à jour, en dernier, après le nom d'avant (publishMasks.ts)
      const masked = burn?.blurs.length ? (burn.masked ?? maskedUrl(to)) : null;
      const cover = !c.bucket && coverBlobs.has(c.to) ? maskedUrl(to) : null;
      return { ...c, key: c.to, names: [...new Set([to, masked ?? cover])].filter((n): n is string => !!n) };
    });
  const total = copies.length + 1;
  let done = 0;

  // Plusieurs fichiers à la fois : un par un, une démo de vingt étapes attendait soixante allers-retours. Le manifeste
  // ne part qu'une fois tous les fichiers déposés ; un échec arrête la publication, la version en ligne reste.
  await inParallel(copies, COPIES_AT_ONCE, async (c) => {
    const edited = c.bucket === 'html' ? html.pages.get(c.key) : undefined;
    const burn = c.bucket ? undefined : burnByPath.get(c.key);
    const blurs = burn?.blurs ?? [];
    const redrawn = c.bucket ? undefined : coverBlobs.get(c.key);
    // Une page modifiée est toujours réécrite : un onglet resté sur l'ancienne app a pu la déposer sans ses modifications
    const there = !edited && (await exists('published', c.names.at(-1)!));
    if (edited || (!c.bucket && refresh.has(c.key) ? there : !there)) {
      const dl = await supabase.storage.from(c.bucket ?? 'captures').download(c.from);
      if (dl.error) throw dl.error;
      // Images ajoutées : lues dans les captures de la démo, dessinées sous les masques
      const layers: BurnLayer[] = [];
      for (const l of c.bucket ? [] : (c.images ?? [])) {
        const img = await supabase.storage.from('captures').download(l.path);
        if (img.error) throw img.error;
        layers.push({ ...l, image: await createImageBitmap(img.data) });
      }
      const cut = burn?.cut ?? null;
      const burned = blurs.length > 0 || layers.length > 0 || !!cut;
      const blob = burned
        ? await burnStep(dl.data, { blurs, layers, crop: cut ?? burn?.crop ?? null, cut: !!cut })
        : (edited ?? redrawn ?? dl.data);
      const options = {
        contentType:
          c.bucket === 'videos'
            ? c.key.endsWith('.mp4')
              ? 'video/mp4'
              : 'video/webm'
            : c.bucket === 'voices'
              ? dl.data.type || 'audio/webm'
              : c.bucket === 'html'
                ? 'text/html'
                : // Sandbox v2 : enregistrement vivant d'une page
                  c.bucket === 'html_live'
                  ? 'application/json'
                  : burned
                    ? 'image/webp'
                    : dl.data.type || 'image/webp',
        cacheControl: '31536000',
        upsert: true,
      };
      for (const name of c.names) {
        const up = await supabase.storage.from('published').upload(name, blob, options);
        if (up.error) throw up.error;
      }
    }
    onProgress?.(++done, total);
  });

  // Un enregistrement retenu (html.held) n'est retiré que du manifeste en ligne : la version enregistrée en base garde
  // son adresse, qui ne mène à aucun fichier et n'est lue que par l'équipe.
  // Les flous sont déjà appliqués dans les pixels : inutile de les rejouer dans le player.
  const manifest = {
    ...res.manifest,
    ...(cover && coverBlobs.size ? { cover: maskedUrl(cover) } : {}),
    steps: res.manifest.steps
      .map(bakeStepCrop)
      .map(bakeStepMasks)
      .map((s) => ({
        ...s,
        blurs: [],
        ...(s.html?.live && html.held.has(`${demoId}/${s.html.live.url}`)
          ? { html: { ...s.html, live: null, fixed: true } }
          : {}),
        ...(s.beforeAfter ? { beforeAfter: { ...s.beforeAfter, beforeBlurs: [] } } : {}),
      })),
  };
  const body = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
  for (const [path, cache] of [
    [`${demoId}/v${res.number}.json`, '31536000'],
    [`${demoId}/latest.json`, '30'],
  ] as const) {
    const up = await supabase.storage
      .from('published')
      .upload(path, body, { contentType: 'application/json', cacheControl: cache, upsert: true });
    if (up.error) throw up.error;
  }
  const fin = await supabase.rpc('finalize_publication', { p_version: res.versionId });
  if (fin.error) throw fin.error;
  onProgress?.(total, total);
  return res;
}

export async function unpublishDemo(demoId: string) {
  const { error } = await supabase.rpc('unpublish_demo', { p_demo: demoId });
  if (error) throw error;
  // Retire le manifeste « latest » : le player affichera « démo non publiée ».
  await supabase.storage.from('published').remove([`${demoId}/latest.json`]);
}
