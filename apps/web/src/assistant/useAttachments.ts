import { useCallback, useEffect, useRef, useState } from 'react';
import { imageRefusal, inspect, overMessage, type FileKind, type Refusal } from './attachFiles';

/**
 * AGENT-01 §4.1 (c) : fichiers joints au prochain message. Chaque fichier passe par « Vérification… », puis « Prêt » ou
 * « Refusé » (§4.2). Un refus n'envoie rien. Réglage d'espace coupé : rien n'est joint et la note « désactivés »
 * s'affiche (§4.1), y compris pour un fichier glissé ou collé.
 */
export interface Attachment {
  id: string;
  file: File;
  name: string;
  size: number;
  state: 'checking' | 'ready' | 'refused';
  kind?: FileKind;
  pages?: number;
  reason?: Refusal;
}

const OFF_NOTE_MS = 6000;
let seq = 0;

/** Côté le plus long d'une image, décodée par le navigateur (null : illisible). */
async function measure(file: File): Promise<{ w: number; h: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const r = { w: bmp.width, h: bmp.height };
    bmp.close();
    return r;
  } catch {
    return null;
  }
}

async function check(file: File): Promise<Partial<Attachment>> {
  // Taille d'abord : un fichier de plus de 10 Mo n'est pas lu
  const head = file.size > 10 * 1024 * 1024 ? new Uint8Array() : new Uint8Array(await file.arrayBuffer());
  const r = inspect(file.name, file.size, head);
  if (r.refusal) return { state: 'refused', kind: r.kind, reason: r.refusal, pages: r.pages };
  if (r.kind === 'png' || r.kind === 'jpeg' || r.kind === 'webp') {
    const dim = await measure(file);
    if (!dim) return { state: 'refused', kind: r.kind, reason: 'broken' };
    const big = imageRefusal(dim.w, dim.h);
    if (big) return { state: 'refused', kind: r.kind, reason: big };
  }
  return { state: 'ready', kind: r.kind, pages: r.pages };
}

export function useAttachments(enabled: boolean) {
  const [items, setItems] = useState<Attachment[]>([]);
  const [offNote, setOffNote] = useState(0);
  const live = useRef(items);
  live.current = items;
  useEffect(() => {
    if (!offNote) return;
    const id = window.setTimeout(() => setOffNote(0), OFF_NOTE_MS);
    return () => window.clearTimeout(id);
  }, [offNote]);

  const add = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      if (!enabled) {
        setOffNote((n) => n + 1);
        return;
      }
      const held = live.current.filter((a) => a.state !== 'refused');
      const next: Attachment[] = [];
      for (const file of files) {
        const base = { id: `f${++seq}`, file, name: file.name || 'image.png', size: file.size };
        if (overMessage([...held, ...next.filter((a) => a.state !== 'refused')], file.size)) {
          next.push({ ...base, state: 'refused', reason: 'count' });
          continue;
        }
        next.push({ ...base, state: 'checking' });
      }
      setItems((cur) => [...cur, ...next]);
      for (const a of next.filter((x) => x.state === 'checking')) {
        void check(a.file).then((r) =>
          setItems((cur) => cur.map((x) => (x.id === a.id ? { ...x, ...r } : x))),
        );
      }
    },
    [enabled],
  );
  const remove = useCallback((id: string) => setItems((cur) => cur.filter((a) => a.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  return { items, add, remove, clear, offNote: offNote > 0, hideOffNote: () => setOffNote(0) };
}
