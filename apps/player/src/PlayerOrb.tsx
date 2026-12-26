import '@flowdsiml/orb/orb.css';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  ArrowRightLeft,
  Captions,
  LoaderCircle,
  Move,
  Pause,
  Play,
  TriangleAlert,
  Volume2,
} from 'lucide-preact';
import { mountOrb, stageSize, type OrbHandle, type OrbLookName, type OrbState } from '@flowdsiml/orb';
import type { OrbPlace } from '@flowdsiml/manifest';

/**
 * Orbe v4 (spec d'intégration §2, §4, §5) : 3e lecteur audio de la voix off, « Orbe ». Le globe est un
 * bouton (lecture, pause) fixé en bas à droite, centré sur la barre du lecteur (72 px ; 48 px sous 600 px,
 * sur la ligne des sous-titres). Au survol ou au focus, une pastille à sa gauche donne le temps et les
 * sous-titres. Le visiteur peut le glisser (état Mouvement, position gardée pour la session) ; si la zone
 * cliquable de l'étape passe dessous, il glisse seul en bas à gauche. Chargé à la demande, comme three.js.
 */
export interface PlayerOrbProps {
  audio: RefObject<HTMLAudioElement>;
  stepId: string;
  durationMs: number;
  /** Son déjà activé pour la session (premier clic fait). */
  soundOn: boolean;
  onPlay: () => void;
  cc: boolean;
  hasCaptions: boolean;
  onCc: () => void;
  dark: boolean;
  look: OrbLookName;
  /** L62 : coin du cadre choisi dans l'éditeur (à 16 px de ses bords), sinon la place automatique. */
  place?: OrbPlace;
  labels: { play: string; pause: string; resume: string; error: string; captions: string };
}

const POS_KEY = 'fd.orb.pos';
/** Durée de Mouvement à un changement d'écran (transition du lecteur, dans la borne 0,6–4 s). */
const SCREEN_CHANGE_MS = 900;
/**
 * Règle UX du 07/12 (proposition orbe-v4-integration/mouvement, 3073e0f4) : la Parole passe avant. Au changement
 * d'écran, Mouvement ne s'affiche qu'après 150 ms sans voix ; si la voix démarre avant, l'orbe passe directement en
 * Parole. Jamais de Mouvement de quelques millisecondes.
 */
const SCREEN_CHANGE_DELAY_MS = 150;
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
type Pos = { x: number; y: number };
const readPos = (): Pos | null => {
  try {
    const p = JSON.parse(sessionStorage.getItem(POS_KEY) ?? 'null') as Pos | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  } catch {
    return null;
  }
};
const savePos = (p: Pos | null) => {
  try {
    if (p) sessionStorage.setItem(POS_KEY, JSON.stringify(p));
    else sessionStorage.removeItem(POS_KEY);
  } catch {
    /* stockage indisponible */
  }
};
const overlaps = (a: DOMRect, b: DOMRect, pad = 8) =>
  a.left - pad < b.right && a.right + pad > b.left && a.top - pad < b.bottom && a.bottom + pad > b.top;

/** Niveau de la voix (RMS de l'élément audio, 0 à 1), par un AnalyserNode créé au premier geste. */
const analysers = new WeakMap<HTMLAudioElement, { an: AnalyserNode; buf: Float32Array<ArrayBuffer> }>();
function levelOf(a: HTMLAudioElement): (() => number) | null {
  let x = analysers.get(a);
  // Sans CORS, une source de l'élément rendrait la voix muette : niveau simulé de la v4
  if (!x && a.crossOrigin !== 'anonymous') return null;
  if (!x) {
    try {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0;
      // La voix passe par l'analyseur puis par la sortie : le son reste celui de l'élément
      ctx.createMediaElementSource(a).connect(an);
      an.connect(ctx.destination);
      x = { an, buf: new Float32Array(an.fftSize) };
      analysers.set(a, x);
    } catch {
      return null;
    }
  }
  const { an, buf } = x;
  if (an.context.state === 'suspended') void (an.context as AudioContext).resume().catch(() => undefined);
  return () => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i]! * buf[i]!;
    // Même échelle que le micro de la v4 : de -52 dB à -12 dB
    const db = 10 * Math.log10(sum / buf.length + 1e-10);
    return Math.min(1, Math.max(0, (db + 52) / 40));
  };
}

export function PlayerOrb(p: PlayerOrbProps) {
  const small = useSmall();
  const size = small ? 48 : 72;
  const corner = p.place ?? 'auto';
  const [state, setState] = useState<OrbState>('stopped');
  const [at, setAt] = useState(0);
  const [pos, setPos] = useState<Pos | null>(null);
  const [avoid, setAvoid] = useState(false);
  const [moving, setMoving] = useState(false);
  /**
   * État Mouvement : SEUL point de branchement (proposition de l'UX validée par le client,
   * orbe-v4-integration/mouvement) : changement d'écran (étape suivante ou précédente, page du Sandbox),
   * le temps de la transition ; glissement de l'orbe ; écart automatique d'une zone cliquable. `hold` :
   * durée de l'événement, de 0,6 à 4 s, puis l'état d'avant. En mouvement réduit, le moteur ne déplace
   * pas l'orbe : seul l'éclairage change.
   */
  const moveTimer = useRef(0);
  /** Mouvement d'un changement d'écran en attente (150 ms sans voix). */
  const screenTimer = useRef(0);
  /** Ce qui a déclenché Mouvement : l'icône `move` est réservée au glissement (arbitrage du chef). */
  const [moveBy, setMoveBy] = useState<'drag' | 'screen' | 'avoid'>('screen');
  const moveByRef = useRef(moveBy);
  const cueMoving = (on: boolean, hold?: number, by: 'drag' | 'screen' | 'avoid' = 'screen') => {
    clearTimeout(moveTimer.current);
    clearTimeout(screenTimer.current);
    setMoving(on);
    if (on) {
      moveByRef.current = by;
      setMoveBy(by);
    }
    if (on && hold)
      moveTimer.current = window.setTimeout(() => setMoving(false), Math.min(4000, Math.max(600, hold)));
  };
  useEffect(
    () => () => {
      clearTimeout(moveTimer.current);
      clearTimeout(screenTimer.current);
    },
    [],
  );
  // Changement d'écran : Mouvement pendant la transition du lecteur (pas au premier affichage)
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    // La voix de l'étape qui démarre dans les 150 ms annule l'attente (événement `playing`)
    clearTimeout(screenTimer.current);
    screenTimer.current = window.setTimeout(() => cueMoving(true, SCREEN_CHANGE_MS), SCREEN_CHANGE_DELAY_MS);
  }, [p.stepId]);
  const host = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const orb = useRef<OrbHandle | null>(null);
  const userPaused = useRef(false);
  const voice = useRef<(() => number) | null>(null);

  // Montage du globe (WebGL ou globe CSS), une fois ; l'état, l'affichage et la taille suivent
  useEffect(() => {
    if (!host.current) return;
    const h = mountOrb(host.current, { state: 'stopped', look: p.look, dark: p.dark, size });
    orb.current = h;
    (box.current as unknown as { orb?: OrbHandle }).orb = h;
    return () => {
      h.destroy();
      orb.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shown: OrbState = moving ? 'moving' : state;
  useEffect(() => {
    orb.current?.update({ state: shown, look: p.look, dark: p.dark, size, voice: voice.current });
  }, [shown, p.look, p.dark, size]);

  // États branchés sur l'élément audio (spec §4)
  const audio = p.audio;
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    let wait = 0;
    const clear = () => {
      clearTimeout(wait);
      wait = 0;
    };
    const on: Record<string, () => void> = {
      playing: () => {
        clear();
        // La voix joue vraiment : Parole prend le relais d'un Mouvement de changement d'écran, affiché ou en attente
        clearTimeout(screenTimer.current);
        if (moveByRef.current !== 'drag') cueMoving(false);
        userPaused.current = false;
        voice.current = voice.current ?? levelOf(a);
        orb.current?.update({ voice: voice.current });
        setState('speaking');
      },
      // Connexion seulement au-delà de 300 ms d'attente ; sinon l'état précédent reste
      waiting: () => {
        clear();
        wait = window.setTimeout(() => setState('connecting'), 300);
      },
      canplay: clear,
      pause: () => {
        clear();
        if (!a.ended) setState(userPaused.current ? 'paused' : 'stopped');
      },
      ended: () => {
        clear();
        setState('stopped');
      },
      emptied: () => {
        clear();
        userPaused.current = false;
        setState('stopped');
      },
      error: () => {
        clear();
        // Piste servie sans CORS : relue sans analyseur (niveau simulé), plutôt qu'une voix muette
        if (a.crossOrigin && !analysers.has(a)) {
          a.removeAttribute('crossorigin');
          a.load();
          return;
        }
        setState('error');
      },
      timeupdate: () => setAt(a.currentTime * 1000),
      seeked: () => setAt(a.currentTime * 1000),
    };
    for (const [k, f] of Object.entries(on)) a.addEventListener(k, f);
    setState(a.error ? 'error' : !a.paused && !a.ended ? 'speaking' : 'stopped');
    setAt(a.currentTime * 1000);
    return () => {
      clear();
      for (const [k, f] of Object.entries(on)) a.removeEventListener(k, f);
    };
  }, [audio, p.stepId]);

  function toggle() {
    const a = audio.current;
    if (!a || state === 'error') return;
    if (a.paused) {
      p.onPlay();
      userPaused.current = false;
      void a.play().catch(() => undefined);
    } else {
      userPaused.current = true;
      a.pause();
    }
  }

  // Place par défaut : bas à droite, centré sur la barre (ou la ligne des sous-titres sous 600 px)
  const [home, setHome] = useState<Pos>({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const ctl = document.querySelector('.p-controls')?.getBoundingClientRect();
      const cc = document.querySelector('.p-voice-cc')?.getBoundingClientRect();
      const W = innerWidth;
      const H = innerHeight;
      const right = small ? 16 : 24;
      const cy = small
        ? cc
          ? cc.top + cc.height / 2
          : (ctl?.top ?? H) - 8 - size / 2
        : ctl
          ? ctl.top + ctl.height / 2
          : H - 24 - size / 2;
      // Le halo déborde du globe de (scène - globe) / 2 : il reste entier au-dessus du bas de la fenêtre
      const halo = Math.ceil((stageSize(size) - size) / 2);
      // L62 (recette UX du 02/12) : coin choisi dans l'éditeur, à 16 px des bords de la zone du lecteur,
      // hors de la carte d'une étape texte : l'orbe ne recouvre jamais le contenu ni le bouton de l'étape
      const stage = document.querySelector('.p-stage-wrap')?.getBoundingClientRect();
      if (corner !== 'auto' && stage) {
        // Les 16 px se comptent depuis l'élément le plus à l'extérieur : le badge d'état déborde du globe
        // de 4 px (5 px en petit) à droite et en bas (.p-orb-badge)
        const over = small ? 5 : 4;
        const x = corner.endsWith('left') ? stage.left + 16 : stage.right - 16 - over - size;
        const y = corner.startsWith('top') ? stage.top + 16 : stage.bottom - 16 - over - size;
        return setHome({
          x: Math.round(Math.min(Math.max(0, x), W - size)),
          y: Math.round(Math.min(Math.max(0, y), H - size - halo)),
        });
      }
      setHome({ x: W - right - size, y: Math.round(Math.min(cy - size / 2, H - size - halo)) });
    };
    place();
    addEventListener('resize', place);
    const ro = new ResizeObserver(place);
    const ctl = document.querySelector('.p-controls');
    if (ctl) ro.observe(ctl);
    const stageEl = document.querySelector('.p-stage-wrap');
    if (stageEl) ro.observe(stageEl);
    return () => {
      removeEventListener('resize', place);
      ro.disconnect();
    };
  }, [small, size, p.cc, p.hasCaptions, p.stepId, corner]);
  useEffect(() => setPos(readPos()), []);
  // Premier affichage : l'orbe est à sa place d'emblée, sans traverser l'écran. Il ne glisse qu'ensuite
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    let f = requestAnimationFrame(() => (f = requestAnimationFrame(() => setPlaced(true))));
    return () => cancelAnimationFrame(f);
  }, []);
  const base = pos
    ? {
        x: Math.min(Math.max(0, pos.x * innerWidth), innerWidth - size),
        y: Math.min(Math.max(0, pos.y * innerHeight), innerHeight - size),
      }
    : home;
  // Zone de l'étape sous l'orbe : il passe du côté opposé (à gauche par défaut, à droite s'il y était déjà)
  const at2 = avoid
    ? { x: corner.endsWith('left') ? innerWidth - (small ? 16 : 24) - size : small ? 16 : 24, y: home.y }
    : base;

  // La zone cliquable de l'étape passe sous l'orbe : il glisse seul en bas à gauche (état Mouvement)
  useEffect(() => {
    const check = () => {
      const me = box.current?.querySelector('.p-orb-btn')?.getBoundingClientRect();
      if (!me) return;
      const r = new DOMRect(base.x, base.y, size, size);
      const zones = [...document.querySelectorAll('.p-spotlight, .p-beacon')].map((z) =>
        z.getBoundingClientRect(),
      );
      const hit = zones.some((z) => overlaps(r, z));
      setAvoid((was) => {
        if (was !== hit) cueMoving(true, 900, 'avoid');
        return hit;
      });
    };
    const t = window.setTimeout(check, 350);
    addEventListener('resize', check);
    return () => {
      clearTimeout(t);
      removeEventListener('resize', check);
    };
  }, [p.stepId, base.x, base.y, size]);

  // Glisser l'orbe (pointeur) : au-delà de 4 px c'est un déplacement, sinon un clic
  const drag = useRef<{ dx: number; dy: number; x0: number; y0: number; moved: boolean } | null>(null);
  const [dragAt, setDragAt] = useState<Pos | null>(null);
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    drag.current = {
      dx: e.clientX - at2.x,
      dy: e.clientY - at2.y,
      x0: e.clientX,
      y0: e.clientY,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
    if (!d.moved) cueMoving(true, undefined, 'drag');
    d.moved = true;
    setDragAt({
      x: Math.min(Math.max(0, e.clientX - d.dx), innerWidth - size),
      y: Math.min(Math.max(0, e.clientY - d.dy), innerHeight - size),
    });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) return toggle();
    cueMoving(false);
    if (dragAt) {
      const next = { x: dragAt.x / innerWidth, y: dragAt.y / innerHeight };
      savePos(next);
      setPos(next);
      setAvoid(false);
    }
    setDragAt(null);
  };

  const label =
    state === 'error'
      ? p.labels.error
      : state === 'speaking' || state === 'connecting'
        ? p.labels.pause
        : state === 'paused'
          ? p.labels.resume
          : p.labels.play;
  const Icon =
    shown === 'error'
      ? TriangleAlert
      : shown === 'moving'
        ? moveBy === 'drag'
          ? Move
          : ArrowRightLeft
        : shown === 'paused'
          ? Pause
          : shown === 'connecting'
            ? LoaderCircle
            : shown === 'speaking'
              ? Volume2
              : Play;
  const where = dragAt ?? at2;
  // La pastille s'ouvre du côté où il y a le plus de place (à droite si l'orbe est dans la moitié gauche)
  const pillRight = where.x + size / 2 < innerWidth / 2;
  return (
    <div
      ref={box}
      class={`p-orb${small ? ' is-small' : ''}${dragAt ? ' is-dragging' : ''}${placed ? '' : ' is-placing'}${pillRight ? ' is-left' : ''}`}
      data-state={shown}
      style={{ '--orb': `${size}px`, '--orb-x': `${where.x}px`, '--orb-y': `${where.y}px` }}
    >
      <div class="p-orb-pill">
        {state === 'error' ? (
          <span class="p-orb-err">{p.labels.error}</span>
        ) : (
          <span class="p-voice-time">
            {clock(at)} / {clock(p.durationMs)}
          </span>
        )}
        {p.hasCaptions && (
          <button
            type="button"
            class="p-voice-cc-btn"
            aria-pressed={p.cc}
            aria-label={p.labels.captions}
            aria-keyshortcuts="C"
            onClick={p.onCc}
          >
            <Captions size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      <div
        class="p-orb-btn"
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-pressed={state === 'speaking' || state === 'connecting'}
        aria-disabled={state === 'error' ? true : undefined}
        title={state === 'error' ? p.labels.error : undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drag.current = null;
          setDragAt(null);
          cueMoving(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            toggle();
          }
        }}
      >
        <span ref={host} class="p-orb-host" />
        <span class="p-orb-badge" aria-hidden="true">
          <Icon size={small ? 12 : 14} strokeWidth={2.25} />
        </span>
      </div>
    </div>
  );
}

function useSmall() {
  const q = '(max-width: 599px)';
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}
