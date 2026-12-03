import { useSyncExternalStore } from 'react';
import type { Json } from '@flowdsiml/supabase-types';
import type { WebcamPos, WebcamSize } from '@flowdsiml/player-core';

/** F7 : réglages d'une étape vidéo (colonne steps.video), lus prudemment. Temps en ms (origine). */
export interface VideoPause {
  id: string;
  t: number;
  title: string;
  body: string;
}
export interface VideoCaption {
  from: number;
  to: number;
  text: string;
}
export interface VideoConfig {
  cuts: Array<{ from: number; to: number }>;
  pauses: VideoPause[];
  captions: VideoCaption[];
  captionsDefault: boolean;
  autoplayMuted: boolean;
  hasVoice: boolean;
  /** VIDEO-ZOOM-01 §2 : piste son (son de l'onglet ou micro). */
  hasSound: boolean;
  frames: Record<string, string>;
  /**
   * VIDEO-ZOOM-01 §1 : réglages de la bulle webcam (le fichier est dans steps.webcam_path). Gardés tels quels à
   * chaque enregistrement de l'étape ; null s'ils n'ont jamais été posés.
   */
  webcam: VideoWebcam | null;
}

export interface VideoWebcam {
  show: boolean;
  pos: WebcamPos;
  size: WebcamSize;
}

const POS: readonly WebcamPos[] = ['tl', 'tr', 'bl', 'br'];
const SIZES: readonly WebcamSize[] = ['s', 'm', 'l'];

/** Réglages de la bulle, valeurs par défaut de la spec (affichée, en bas à droite, taille moyenne). */
export function asWebcam(raw: unknown): VideoWebcam | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  return {
    show: o.show !== false,
    pos: POS.find((p) => p === o.pos) ?? 'br',
    size: SIZES.find((x) => x === o.size) ?? 'm',
  };
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown) => (typeof x === 'string' ? x : '');

export function asVideo(raw: Json | null | undefined): VideoConfig {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const arr = (k: string) => (Array.isArray(o[k]) ? (o[k] as Array<Record<string, unknown>>) : []);
  return {
    cuts: arr('cuts')
      .map((c) => ({ from: num(c.from), to: num(c.to) }))
      .filter((c): c is { from: number; to: number } => c.from !== null && c.to !== null && c.to > c.from),
    pauses: arr('pauses')
      .map((p) => ({ id: str(p.id), t: num(p.t) ?? -1, title: str(p.title), body: str(p.body) }))
      .filter((p) => p.id && p.t >= 0)
      .sort((a, b) => a.t - b.t),
    captions: arr('captions')
      .map((c) => ({ from: num(c.from) ?? -1, to: num(c.to) ?? -1, text: str(c.text) }))
      .filter((c) => c.from >= 0 && c.to > c.from && c.text)
      .sort((a, b) => a.from - b.from),
    captionsDefault: o.captionsDefault === true,
    autoplayMuted: o.autoplayMuted !== false,
    hasVoice: o.hasVoice === true,
    // Vidéo d'avant le son de l'onglet : une voix enregistrée veut dire une piste son
    hasSound: o.hasSound === true || o.hasVoice === true,
    frames:
      o.frames && typeof o.frames === 'object' && !Array.isArray(o.frames)
        ? Object.fromEntries(
            Object.entries(o.frames as Record<string, unknown>).filter(
              (e): e is [string, string] => typeof e[1] === 'string',
            ),
          )
        : {},
    webcam: asWebcam(o.webcam),
  };
}

/** Limites de la base (video_options_ok). */
export const MAX_PAUSES = 50;
export const MAX_CUTS = 50;
export const MAX_CAPTIONS = 500;

export const newPauseId = () => `p-${crypto.randomUUID().slice(0, 8)}`;

/** « 01:05 » (minutes:secondes), comme la maquette du montage. */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * VIDEO-ZOOM-01 §3 : graduations de la règle des temps. Sous 10 s, une par seconde ; au-delà, aux quarts de la durée.
 * Jamais deux graduations au même libellé.
 */
export function scaleTicks(dur: number): Array<{ t: number; label: string }> {
  const d = Math.max(0, dur);
  const times =
    d < 10000
      ? Array.from({ length: Math.floor(d / 1000) + 1 }, (_, i) => i * 1000)
      : Array.from({ length: 5 }, (_, i) => (d * i) / 4);
  const seen = new Set<string>();
  return times
    .map((t) => ({ t, label: mmss(t) }))
    .filter((x) => (seen.has(x.label) ? false : (seen.add(x.label), true)));
}

/**
 * État partagé du montage (canevas, pistes et panneau sont des composants séparés) : temps courant,
 * pause sélectionnée, début de coupe en attente. Un seul montage ouvert à la fois.
 */
interface EditState {
  stepId: string | null;
  t: number;
  pause: string | null;
  cutStart: number | null;
  playing: boolean;
}
let state: EditState = { stepId: null, t: 0, pause: null, cutStart: null, playing: false };
const subs = new Set<() => void>();
export function setVideoEdit(patch: Partial<EditState>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export function useVideoEdit(stepId: string): EditState {
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
  // Autre étape : état remis à zéro (lecture du nouvel état au prochain rendu)
  if (s.stepId !== stepId) {
    state = { stepId, t: 0, pause: null, cutStart: null, playing: false };
    return state;
  }
  return s;
}
/** Élément <video> du canevas (piloté par les pistes et le panneau). */
export const videoEl: { current: HTMLVideoElement | null } = { current: null };

/**
 * VIDEO-ZOOM-01 §3 : demande de la frise au panneau Étape (clic sur un sous-titre : les modifier ;
 * « Générer » : la transcription automatique). Le panneau s'ouvre (événement `fd:open-step-panel`) puis
 * lit la demande en attente.
 */
export type CaptionsRequest = 'edit' | 'generate';
let captionsReq: CaptionsRequest | null = null;
const reqSubs = new Set<() => void>();
export function requestCaptions(r: CaptionsRequest) {
  captionsReq = r;
  reqSubs.forEach((f) => f());
  window.dispatchEvent(new Event('fd:open-step-panel'));
}
/** Demande en attente (null une fois prise). */
export function useCaptionsRequest(): CaptionsRequest | null {
  return useSyncExternalStore(
    (f) => {
      reqSubs.add(f);
      return () => reqSubs.delete(f);
    },
    () => captionsReq,
  );
}
export function takeCaptionsRequest() {
  captionsReq = null;
  reqSubs.forEach((f) => f());
}

/**
 * VIDEO-ZOOM-01 §1 : un clic sur la barre Webcam de la frise ouvre le panneau Étape sur la section Webcam (focus sur
 * « Afficher »). Même principe que les sous-titres.
 */
let webcamReq = 0;
const camSubs = new Set<() => void>();
export function requestWebcam() {
  webcamReq += 1;
  camSubs.forEach((f) => f());
  window.dispatchEvent(new Event('fd:open-step-panel'));
}
/** Numéro de la dernière demande (0 : aucune). */
export function useWebcamRequest(): number {
  return useSyncExternalStore(
    (f) => {
      camSubs.add(f);
      return () => camSubs.delete(f);
    },
    () => webcamReq,
  );
}
