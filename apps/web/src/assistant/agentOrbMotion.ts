/**
 * Orbe de l'assistant, état « Mouvement » (décision D19, option A ; spec-orbe-a.md §1 et §2).
 * SEUL point de branchement de Mouvement dans le panneau de l'agent, sur le modèle de `cueMoving` du lecteur :
 *  - une action modifie la démo (ligne « En cours », texte `agent.act.running.*`) : Mouvement après 150 ms
 *    (250 ms en mouvement réduit), 4 s au plus puis Réflexion jusqu'à la fin ; 0,6 s au moins ;
 *  - voix off sur plusieurs étapes : Réflexion pendant qu'une voix se génère, Mouvement 0,6 s au passage
 *    d'une étape à la suivante ;
 *  - la Parole passe avant : la réponse qui s'affiche arrête Mouvement aussitôt.
 * L'orbe reste décorative (aria-hidden) ; aucune annonce n'est ajoutée.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { OrbState } from '@flowdsiml/orb';
import type { Item } from './agentRun';

// ===== Durées (les mêmes que dans le lecteur) =====

export const MOVE_DELAY_MS = 150;
export const MOVE_DELAY_REDUCED_MS = 250;
export const MOVE_MIN_MS = 600;
export const MOVE_MAX_MS = 4000;

/** Remplacement de l'état de base : Mouvement, ou Réflexion (action longue, voix en cours). */
type Override = 'moving' | 'thinking' | null;

// ===== Machine à états, minuteurs compris (testée seule) =====

export class OrbMotion {
  private over: Override = null;
  private since = 0;
  private action = false;
  private voice = false;
  private delay = 0;
  private hold = 0;

  constructor(
    /** `at` : instant du changement, sur l'horloge des minuteries (posé dans la page, lu par les tests). */
    private readonly emit: (o: Override, at: number) => void,
    private readonly reduced: () => boolean,
    private readonly now: () => number = () => performance.now(),
  ) {}

  private set(o: Override) {
    const at = this.now();
    if (o === 'moving' && this.over !== 'moving') this.since = at;
    this.over = o;
    this.emit(o, at);
  }

  private clear() {
    clearTimeout(this.delay);
    clearTimeout(this.hold);
  }

  /** Fin d'un Mouvement : il dure 0,6 s au moins, puis `then`. */
  private settle(then: Override) {
    clearTimeout(this.hold);
    if (this.over !== 'moving') return this.set(then);
    const left = MOVE_MIN_MS - (this.now() - this.since);
    if (left <= 0) return this.set(then);
    // Revérifié au réveil : une minuterie peut partir une fraction de ms avant l'heure
    this.hold = window.setTimeout(() => this.settle(then), left);
  }

  /** Une action qui modifie la démo commence (`on`) ou se termine. */
  setAction(on: boolean) {
    if (on === this.action) return;
    this.action = on;
    if (this.voice) return;
    clearTimeout(this.delay);
    if (on) {
      this.delay = window.setTimeout(
        () => {
          this.set('moving');
          this.hold = window.setTimeout(() => this.set('thinking'), MOVE_MAX_MS);
        },
        this.reduced() ? MOVE_DELAY_REDUCED_MS : MOVE_DELAY_MS,
      );
    } else this.settle(null);
  }

  /** Voix off : génération en cours (`on`), puis fin. */
  setVoice(on: boolean) {
    if (on === this.voice) return;
    this.voice = on;
    this.clear();
    if (on) this.set('thinking');
    else this.settle(null);
  }

  /** Voix off : une étape est faite, la suivante commence (Mouvement 0,6 s, puis Réflexion). */
  voiceStep() {
    if (!this.voice) return;
    this.clear();
    this.set('moving');
    this.hold = window.setTimeout(() => this.settle('thinking'), MOVE_MIN_MS);
  }

  /** La réponse s'affiche : la Parole passe avant. */
  speak() {
    this.clear();
    if (this.over) this.set(null);
  }

  dispose() {
    this.clear();
  }
}

// ===== Lecture de la carte d'actions =====

/** Actions en cours : une modification (hors voix off) et la voix off sur plusieurs étapes (fait, total). */
export function runningOf(items: Item[]): { action: boolean; voice: { done: number; total: number } | null } {
  let action = false;
  let voice: { done: number; total: number } | null = null;
  for (const it of items) {
    if (it.kind !== 'act') continue;
    for (const r of it.rows) {
      if (r.state !== 'running') continue;
      const total = r.edit?.voice?.steps.length ?? 0;
      if (r.tool === 'generate_voice' && total > 1) voice = { done: r.progress ?? 0, total };
      else action = true;
    }
  }
  return { action, voice };
}

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ===== Crochet du panneau =====

/**
 * État affiché de l'orbe : `base` (événements du flux) remplacé par Mouvement ou Réflexion pendant les actions.
 * `speakTick` change à chaque morceau de réponse reçu (la Parole passe avant). `at` : instant du dernier changement
 * venu de Mouvement (horloge `performance.now()` des minuteries), posé sur l'orbe en `data-at`.
 */
export function useAgentOrb(
  base: OrbState,
  items: Item[],
  speakTick: number,
): { state: OrbState; at: number | undefined } {
  const [{ over, at }, setOver] = useState<{ over: Override; at: number | undefined }>({
    over: null,
    at: undefined,
  });
  const motion = useRef<OrbMotion | null>(null);
  motion.current ??= new OrbMotion((o, t) => setOver({ over: o, at: t }), reducedMotion);
  useEffect(() => () => motion.current?.dispose(), []);

  const run = useMemo(() => runningOf(items), [items]);
  const voiceDone = run.voice?.done ?? -1;
  const voiceTotal = run.voice?.total ?? 0;
  useEffect(() => motion.current?.setAction(run.action), [run.action]);
  useEffect(() => motion.current?.setVoice(voiceTotal > 0), [voiceTotal]);
  // Passage d'une étape à la suivante (pas après la dernière : la génération se termine)
  const lastDone = useRef(-1);
  useEffect(() => {
    if (voiceDone > 0 && voiceDone > lastDone.current && voiceDone < voiceTotal) motion.current?.voiceStep();
    lastDone.current = voiceDone;
  }, [voiceDone, voiceTotal]);
  const firstTick = useRef(speakTick);
  useEffect(() => {
    if (speakTick !== firstTick.current) motion.current?.speak();
  }, [speakTick]);

  if (base === 'error') return { state: base, at };
  return { state: over ?? base, at };
}
