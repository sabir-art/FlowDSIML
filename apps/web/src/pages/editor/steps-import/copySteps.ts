import type { HotspotRow, StepRow } from '../types';
import { relinkHotspot, relinkOptions } from './relink';

/**
 * P1-2 « Depuis une autre démo » (spec editeur-densite-p1.md §2.4) : copie de plusieurs étapes d'une autre démo de
 * l'espace dans celle-ci, tout ou rien.
 *  1. chaque fichier (capture, image avant, copie fixe, voix, vidéo, page HTML) est copié par le stockage dans le
 *     dossier de cette démo : aucun fichier partagé entre deux démos ;
 *  2. les étapes, puis les hotspots, sont insérés en une fois chacun, avec des identifiants tirés ici, pour que les
 *     liens entre étapes copiées suivent leurs copies (relink.ts) ;
 *  3. au moindre échec, ce qui a été créé est retiré (étapes, donc leurs hotspots, et fichiers copiés) : jamais
 *     d'étape à moitié créée ni de fichier orphelin.
 * L'enregistrement vivant d'une page HTML n'est pas copié (comme « Coller ») ; chapitre et formulaire non plus.
 */
export interface CopyDeps {
  copy: (bucket: string, from: string, to: string) => PromiseLike<{ error: unknown }>;
  remove: (bucket: string, paths: string[]) => PromiseLike<unknown>;
  insertSteps: (rows: Record<string, unknown>[]) => PromiseLike<{ data: unknown[] | null; error: unknown }>;
  insertSpots: (rows: Record<string, unknown>[]) => PromiseLike<{ data: unknown[] | null; error: unknown }>;
  deleteSteps: (ids: string[]) => PromiseLike<unknown>;
  uuid: () => string;
}

export interface CopyTarget {
  demoId: string;
  workspaceId: string;
  /** Position de la première étape insérée. */
  position: number;
}

export interface CopyResult {
  steps: StepRow[];
  hotspots: HotspotRow[];
  /** Liens de la suite du parcours repassés à « Étape suivante ». */
  relinked: number;
  /** Pages vivantes (Sandbox v2) copiées en image fixe : l'enregistrement vivant ne suit pas. */
  inert: number;
}

const FILES = [
  ['image_path', 'captures'],
  ['before_image_path', 'captures'],
  ['snapshot_path', 'captures'],
  ['voice_path', 'voices'],
  ['video_path', 'videos'],
  ['html_path', 'html'],
] as const;

/** Champs propres à la ligne d'origine, jamais recopiés. */
const omit = <T extends Record<string, unknown>>(row: T, keys: string[]) =>
  Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)));

export async function copySteps(
  src: { steps: StepRow[]; hotspots: HotspotRow[] },
  to: CopyTarget,
  deps: CopyDeps,
): Promise<CopyResult> {
  const ids = new Map(src.steps.map((s) => [s.id, deps.uuid()]));
  const copied: Array<[string, string]> = [];
  let inserted: string[] = [];
  const undo = async () => {
    if (inserted.length) await Promise.resolve(deps.deleteSteps(inserted)).catch(() => undefined);
    const byBucket = new Map<string, string[]>();
    for (const [b, p] of copied) byBucket.set(b, [...(byBucket.get(b) ?? []), p]);
    for (const [b, paths] of byBucket) await Promise.resolve(deps.remove(b, paths)).catch(() => undefined);
  };
  try {
    let relinked = 0;
    const rows: Record<string, unknown>[] = [];
    for (const [i, s] of src.steps.entries()) {
      const files: Record<string, string | null> = {};
      for (const [field, bucket] of FILES) {
        const from = s[field as keyof StepRow] as string | null | undefined;
        if (!from) {
          files[field] = null;
          continue;
        }
        const ext = from.includes('.') ? from.slice(from.lastIndexOf('.')) : '';
        const path = `${to.workspaceId}/${to.demoId}/${deps.uuid()}${ext}`;
        const { error } = await deps.copy(bucket, from, path);
        if (error) throw error;
        copied.push([bucket, path]);
        files[field] = path;
      }
      const [options, n] = relinkOptions(s.options, ids);
      relinked += n;
      rows.push({
        ...omit(s as unknown as Record<string, unknown>, ['created_at', 'updated_at']),
        ...files,
        id: ids.get(s.id),
        demo_id: to.demoId,
        workspace_id: to.workspaceId,
        position: to.position + i,
        options,
        chapter_id: null,
        gate_form_id: null,
        html_live_path: null,
      });
    }
    const st = await deps.insertSteps(rows);
    if (st.error || !st.data) throw st.error ?? new Error('insert');
    inserted = rows.map((r) => String(r.id));
    const spots = src.hotspots
      .filter((h) => ids.has(h.step_id))
      .map((h) => {
        const [action, n] = relinkHotspot(h.action, ids);
        relinked += n;
        return {
          ...omit(h as unknown as Record<string, unknown>, ['id', 'created_at', 'updated_at']),
          step_id: ids.get(h.step_id),
          demo_id: to.demoId,
          workspace_id: to.workspaceId,
          action,
        };
      });
    let made: unknown[] = [];
    if (spots.length) {
      const hs = await deps.insertSpots(spots);
      if (hs.error || !hs.data) throw hs.error ?? new Error('insert');
      made = hs.data;
    }
    const inert = src.steps.filter((s) => !!s.html_live_path).length;
    return { steps: st.data as StepRow[], hotspots: made as HotspotRow[], relinked, inert };
  } catch (e) {
    await undo();
    throw e;
  }
}
