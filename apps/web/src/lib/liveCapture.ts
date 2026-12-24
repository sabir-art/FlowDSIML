/**
 * Capture en direct (r013) : ce que l'extension dit de la capture en cours, contrôlé et prêt à afficher.
 * Contrat : docs/tech/capture-en-direct.md §4.2. Tout reste en mémoire : ni stockage, ni journal, ni requête.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { askLive, askLiveImage } from './extensionLink';

// ===== Contrat =====

const STATES = ['recording', 'paused', 'review', 'sending', 'stopped', 'sent'] as const;
const MODES = ['clicks', 'mobile', 'html', 'sandbox'] as const;
export type LiveState = (typeof STATES)[number];
export interface LiveStep {
  id: string;
  /** Titre masqué par la détection de l'extension ; vide : « Étape n ». */
  title: string;
}
export interface Live {
  state: LiveState;
  demoId: string;
  newDemo: boolean;
  workspaceId: string;
  mode: (typeof MODES)[number];
  afterStepId: string | null;
  steps: LiveStep[];
  /** Étapes envoyées ('sending', 'stopped'). */
  done: number;
}
/** none : pas de capture ; old : extension trop ancienne pour ce message ; absent : aucune réponse. */
export type LiveReply = { live: Live; thumbs: Record<string, string> } | 'none' | 'old' | 'absent';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
const MAX_STEPS = 1000;
/** 1 Mo d'image au plus, en base64. */
const MAX_IMAGE = 1_400_000;
export const liveImageOk = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= MAX_IMAGE && IMAGE.test(v);

/** Réponse brute de l'extension → capture contrôlée. Une réponse mal formée compte comme « aucune capture ». */
export function parseLive(raw: unknown): LiveReply {
  if (!raw || typeof raw !== 'object') return 'absent';
  const r = raw as Record<string, unknown>;
  if (r.ok !== true) return r.error === 'schema' ? 'old' : 'none';
  const state = STATES.find((s) => s === r.state);
  const mode = MODES.find((m) => m === r.mode);
  const id = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
  if (!state || !mode || !id(r.demoId) || typeof r.workspaceId !== 'string' || !Array.isArray(r.steps))
    return 'none';
  const steps: LiveStep[] = [];
  const thumbs: Record<string, string> = {};
  for (const s of r.steps.slice(0, MAX_STEPS) as Array<Record<string, unknown> | null>) {
    if (!s || !id(s.id) || steps.some((x) => x.id === s.id)) continue;
    steps.push({ id: s.id, title: typeof s.title === 'string' ? s.title.slice(0, 200) : '' });
    if (liveImageOk(s.thumb)) thumbs[s.id] = s.thumb;
  }
  const done = typeof r.done === 'number' && r.done > 0 ? Math.min(Math.floor(r.done), steps.length) : 0;
  return {
    live: {
      state,
      mode,
      demoId: r.demoId,
      newDemo: r.newDemo === true,
      workspaceId: r.workspaceId,
      afterStepId: id(r.afterStepId) ? r.afterStepId : null,
      steps,
      done,
    },
    thumbs,
  };
}

// ===== Bandeau (spec UX §4) =====

export type LiveBannerKind =
  'recording' | 'paused' | 'review' | 'sending' | 'stopped' | 'cancelled' | 'old' | 'limitNear' | 'limitFull';
/** Étapes restantes à partir desquelles la limite du plan s'affiche. */
const NEAR = 3;

/** Bandeau de l'état. La limite ne remplace que « Enregistrement » et « Pause » : après, elle n'aide plus à agir. */
export function liveBannerKind(live: Live, existing: number, limit: number | null): LiveBannerKind | null {
  if (live.state === 'sent') return null;
  if (live.state !== 'recording' && live.state !== 'paused') return live.state;
  if (limit !== null) {
    const left = limit - existing - live.steps.length;
    if (left <= 0) return 'limitFull';
    if (left <= NEAR) return 'limitNear';
  }
  return live.state;
}

// ===== Lecture régulière =====

const ACTIVE_MS = 2000;
/** Aucune capture : un appel de loin en loin, pour ne pas réveiller l'extension sans raison. */
const IDLE_MS = 10_000;

/** Fin de la capture : envoyée, annulée, ou inconnue (page masquée pendant l'envoi : à vérifier en base). */
export interface LiveEnd {
  how: 'sent' | 'cancelled' | 'unknown';
  last: Live;
}

/**
 * Capture en cours dans ce navigateur. `demoId` : la démo ouverte dans l'éditeur, ou null (Mes démos, vue de la
 * capture). Une capture d'un autre espace que `wsId` n'est jamais montrée.
 */
export function useLiveCapture(demoId: string | null, wsId: string | undefined, enabled = true) {
  const [live, setLive] = useState<Live | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [end, setEnd] = useState<LiveEnd | null>(null);
  /** Première réponse reçue : avant, on ne sait pas s'il y a une capture. */
  const [known, setKnown] = useState(false);
  const [old, setOld] = useState(false);
  const seen = useRef<{ live: Live; at: number } | null>(null);
  const have = useRef<Record<string, string>>({});
  /** Démo dont l'envoi est déjà annoncé (l'extension rend « sent » pendant 10 s). */
  const told = useRef<string | null>(null);
  const clearEnd = useCallback(() => setEnd(null), []);

  useEffect(() => {
    if (!enabled || !wsId) return;
    let stopped = false;
    let timer = 0;
    let busy = false;
    const finish = (how: LiveEnd['how'], last: Live) => {
      seen.current = null;
      have.current = {};
      setLive(null);
      setThumbs({});
      setEnd({ how, last });
    };
    const check = async () => {
      window.clearTimeout(timer);
      if (busy || stopped || document.hidden) return;
      busy = true;
      const r = parseLive(await askLive(demoId, Object.keys(have.current).slice(-200)));
      busy = false;
      if (stopped) return;
      setKnown(true);
      setOld(r === 'old');
      // Pas d'extension, ou trop ancienne : nouvel essai au retour sur la page seulement
      if (r === 'old' || r === 'absent') return;
      const now = r !== 'none' && r.live.workspaceId === wsId ? r : null;
      const before = seen.current;
      if (now?.live.state === 'sent') {
        if (told.current !== now.live.demoId) {
          told.current = now.live.demoId;
          finish('sent', now.live);
        }
      } else if (now) {
        told.current = null;
        if (before && before.live.demoId !== now.live.demoId) have.current = {};
        const kept = { ...have.current, ...now.thumbs };
        for (const id of Object.keys(kept)) if (!now.live.steps.some((s) => s.id === id)) delete kept[id];
        const same =
          Object.keys(kept).length === Object.keys(have.current).length && !Object.keys(now.thumbs).length;
        have.current = kept;
        if (!same) setThumbs(kept);
        if (JSON.stringify(before?.live) !== JSON.stringify(now.live)) setLive(now.live);
        seen.current = { live: now.live, at: Date.now() };
        setEnd(null);
      } else if (before) {
        // Disparue sans « sent » : annulée, sauf si l'envoi a pu finir pendant que la page était masquée
        const fresh = Date.now() - before.at < ACTIVE_MS * 4;
        finish(fresh && before.live.state !== 'sending' ? 'cancelled' : 'unknown', before.live);
      }
      timer = window.setTimeout(() => void check(), seen.current ? ACTIVE_MS : IDLE_MS);
    };
    void check();
    const back = () => void check();
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', back);
    };
  }, [demoId, wsId, enabled]);

  return { live: enabled ? live : null, thumbs, end, clearEnd, known, old };
}

/** Image de l'étape choisie, demandée une fois ; la vignette sert en attendant. */
export function useLiveImage(id: string | null): string | null {
  const [got, setGot] = useState<{ id: string; image: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void askLiveImage(id).then((r) => {
      if (alive && r?.ok && liveImageOk(r.image)) setGot({ id, image: r.image });
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return got && got.id === id ? got.image : null;
}
