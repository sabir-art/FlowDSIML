import { useCallback, useEffect, useRef, useState } from 'react';
import { imageRefusal, inspect, overMessage, type FileKind, type Refusal } from './attachFiles';
import { clearAgentFiles, uploadAgentFile } from './agentFileClient';

/**
 * AGENT-01 §4.1 (c) : fichiers joints au prochain message. Chaque fichier passe par « Vérification… » (contrôles du
 * navigateur, puis envoi à agent-file qui les refait et masque les données), puis « Prêt » ou « Refusé » (§4.2). Un
 * refus n'envoie rien au modèle. Réglage d'espace coupé : rien n'est joint et la note « désactivés » s'affiche
 * (§4.1), y compris pour un fichier glissé ou collé. À la fermeture du panneau, les fichiers envoyés sont effacés.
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
  /** Identifiant rendu par agent-file : cité par le message (bloc `file`). */
  serverId?: string;
  /** Données personnelles masquées par le serveur (« · 3 masquées »). */
  masked?: number;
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

export function useAttachments(enabled: boolean, target: { ws: string; demo: string } | null) {
  const [items, setItems] = useState<Attachment[]>([]);
  const [offNote, setOffNote] = useState(0);
  const live = useRef(items);
  live.current = items;
  const sent = useRef(false);
  const where = useRef(target);
  where.current = target;
  // Fermeture du panneau (la conversation est effacée) : les fichiers envoyés le sont aussi côté serveur
  useEffect(
    () => () => {
      if (sent.current && where.current) void clearAgentFiles(where.current.ws, where.current.demo);
    },
    [],
  );
  const patch = (id: string, r: Partial<Attachment>) =>
    setItems((cur) => cur.map((x) => (x.id === id ? { ...x, ...r } : x)));
  /** Contrôle du navigateur, puis envoi au serveur (qui refait tout). */
  const run = useCallback(async (a: Attachment) => {
    const local = await check(a.file);
    const to = where.current;
    if (local.state !== 'ready' || !to) return patch(a.id, local);
    const up = await uploadAgentFile(to.ws, to.demo, a.file);
    if (!up.ok) return patch(a.id, { ...local, state: 'refused', reason: up.reason });
    sent.current = true;
    patch(a.id, {
      ...local,
      kind: up.kind,
      pages: up.pages ?? local.pages,
      serverId: up.id,
      masked: up.masked,
    });
  }, []);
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
      for (const a of next.filter((x) => x.state === 'checking')) void run(a);
    },
    [enabled, run],
  );
  /** « Réessayer » d'une puce en échec réseau. */
  const retry = useCallback(
    (id: string) => {
      const a = live.current.find((x) => x.id === id);
      if (!a) return;
      patch(id, { state: 'checking', reason: undefined });
      void run({ ...a, state: 'checking' });
    },
    [run],
  );
  const remove = useCallback((id: string) => setItems((cur) => cur.filter((a) => a.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);
  return { items, add, remove, retry, clear, offNote: offNote > 0, hideOffNote: () => setOffNote(0) };
}
