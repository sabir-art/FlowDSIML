import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrbMotion, runningOf } from './agentOrbMotion';
import type { ActRow, Item } from './agentRun';

/** Suite des états émis, avec l'instant (ms) de chacun. */
function setup(reduced = false) {
  const log: { o: string; t: number }[] = [];
  const m = new OrbMotion(
    (o, at) => log.push({ o: o ?? 'base', t: at }),
    () => reduced,
    () => Date.now(),
  );
  return { m, log, seq: () => log.map((e) => e.o) };
}

describe('OrbMotion (spec-orbe-a §1 et §2)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => vi.useRealTimers());

  it('action de plus de 150 ms : Mouvement, puis retour après 0,6 s au moins', () => {
    const { m, log, seq } = setup();
    m.setAction(true);
    vi.advanceTimersByTime(149);
    expect(seq()).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(seq()).toEqual(['moving']);
    vi.advanceTimersByTime(200); // l'action finit 200 ms après le début de Mouvement
    m.setAction(false);
    expect(seq()).toEqual(['moving']);
    vi.advanceTimersByTime(400);
    expect(seq()).toEqual(['moving', 'base']);
    expect(log[1]!.t - log[0]!.t).toBe(600);
  });

  it('action de moins de 150 ms : jamais de Mouvement', () => {
    const { m, seq } = setup();
    m.setAction(true);
    vi.advanceTimersByTime(100);
    m.setAction(false);
    vi.advanceTimersByTime(5000);
    expect(seq()).not.toContain('moving');
  });

  it('mouvement réduit : seuil de 250 ms', () => {
    const { m, seq } = setup(true);
    m.setAction(true);
    vi.advanceTimersByTime(200);
    expect(seq()).toEqual([]);
    vi.advanceTimersByTime(50);
    expect(seq()).toEqual(['moving']);
  });

  it('action longue : 4 s de Mouvement au plus, puis Réflexion jusqu’à la fin', () => {
    const { m, seq } = setup();
    m.setAction(true);
    vi.advanceTimersByTime(150 + 4000);
    expect(seq()).toEqual(['moving', 'thinking']);
    vi.advanceTimersByTime(3000);
    m.setAction(false);
    expect(seq()).toEqual(['moving', 'thinking', 'base']);
  });

  it('la Parole passe avant : Mouvement s’arrête aussitôt', () => {
    const { m, seq } = setup();
    m.setAction(true);
    vi.advanceTimersByTime(300);
    m.speak();
    expect(seq()).toEqual(['moving', 'base']);
    vi.advanceTimersByTime(5000);
    expect(seq()).toEqual(['moving', 'base']);
  });

  it('voix off sur 3 étapes : thinking > moving > thinking > moving > thinking, puis l’état de base', () => {
    const { m, log, seq } = setup();
    m.setVoice(true);
    vi.advanceTimersByTime(2000);
    m.voiceStep();
    vi.advanceTimersByTime(2000);
    m.voiceStep();
    vi.advanceTimersByTime(2000);
    m.setVoice(false);
    expect(seq()).toEqual(['thinking', 'moving', 'thinking', 'moving', 'thinking', 'base']);
    expect(log[2]!.t - log[1]!.t).toBe(600);
    expect(log[4]!.t - log[3]!.t).toBe(600);
  });

  it('voix finie pendant un Mouvement : il dure quand même 0,6 s', () => {
    const { m, log, seq } = setup();
    m.setVoice(true);
    m.voiceStep();
    vi.advanceTimersByTime(100);
    m.setVoice(false);
    vi.advanceTimersByTime(600);
    expect(seq()).toEqual(['thinking', 'moving', 'base']);
    expect(log[2]!.t - log[1]!.t).toBe(600);
  });
});

describe('runningOf', () => {
  const act = (rows: Partial<ActRow>[]): Item => ({
    kind: 'act',
    req: 1,
    save: null,
    rows: rows.map((r) => ({ cardId: 'c', tool: 'set_texts', state: 'running', ...r }) as ActRow),
  });
  const voice = (n: number) =>
    ({ voice: { steps: Array.from({ length: n }, () => ({})) } }) as ActRow['edit'];

  it('une ligne en cours est une action ; les cartes de lecture n’en sont pas', () => {
    expect(runningOf([act([{}])])).toEqual({ action: true, voice: null });
    expect(runningOf([{ kind: 'card', cardId: 'r', tool: 'read_demo', state: 'running' }])).toEqual({
      action: false,
      voice: null,
    });
    expect(runningOf([act([{ state: 'done' }])])).toEqual({ action: false, voice: null });
  });

  it('voix off sur plusieurs étapes : suivie à part (fait, total)', () => {
    expect(runningOf([act([{ tool: 'generate_voice', progress: 1, edit: voice(3) }])])).toEqual({
      action: false,
      voice: { done: 1, total: 3 },
    });
    // Une seule étape : action ordinaire
    expect(runningOf([act([{ tool: 'generate_voice', edit: voice(1) }])])).toEqual({
      action: true,
      voice: null,
    });
  });
});
