import type { OrbLook, OrbState } from './states';

export interface Engine {
  setState(s: OrbState): void;
  setLook(k: OrbLook): void;
  setDark(d: boolean): void;
  setVoice(fn: (() => number) | null): void;
  setListen(fn: (() => number) | null): void;
  setVisible(v: boolean): void;
  readonly running: boolean;
  /** Mouvement réduit seulement : l'état en cours tout de suite, sans transition. */
  settle(): void;
  manual(on: boolean): void;
  advance(seconds: number): void;
  probe(): Record<string, number | boolean>;
  destroy(): void;
}

export function createEngine(
  three: unknown,
  opts: {
    canvas: HTMLCanvasElement;
    stage: HTMLElement;
    state?: OrbState;
    look?: OrbLook;
    dark?: boolean;
    voice?: (() => number) | null;
    listen?: (() => number) | null;
  },
): Engine;
