// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookOf, mountOrb, ORB_STATES, stageSize } from './index';

describe('Orbe v4 : réglages', () => {
  it('affichage enregistré → affichage de la v4, Aura par défaut', () => {
    expect(lookOf('medallion')).toBe('B');
    expect(lookOf('aura')).toBe('C');
    expect(lookOf('pearl')).toBe('D');
    expect(lookOf(undefined)).toBe('C');
    expect(lookOf('or')).toBe('C');
  });
  it('dix états, et une scène qui laisse la place du halo autour du globe', () => {
    expect(ORB_STATES).toHaveLength(10);
    expect(stageSize(72)).toBe(129);
    expect(stageSize(28)).toBe(50);
  });
});

describe('Orbe v4 : montage sans WebGL', () => {
  it('globe CSS, état et affichage portés par des attributs, rien ne reste après destroy', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const h = mountOrb(host, { state: 'stopped', look: 'pearl', dark: false, size: 36 });
    const root = host.querySelector<HTMLElement>('.fd-orb')!;
    expect(root.dataset.gl).toBe('off');
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.dataset.look).toBe('D');
    expect(root.style.getPropertyValue('--orb-size')).toBe('36px');
    expect(host.querySelector('.fd-orb__fallback')).not.toBeNull();
    h.update({ state: 'listening', dark: true });
    expect(root.dataset.state).toBe('listening');
    expect(root.dataset.look).toBe('dark');
    expect(h.engine).toBeNull();
    h.destroy();
    expect(host.querySelector('.fd-orb')).toBeNull();
  });
  it('la présence de WebGL est demandée une seule fois par page, même si l’orbe est monté plusieurs fois', async () => {
    vi.resetModules();
    const fresh = await import('./orb');
    const asked = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const opts = { state: 'stopped', look: 'aura', dark: false, size: 24 } as const;
    fresh.mountOrb(document.createElement('div'), opts).destroy();
    const first = asked.mock.calls.length;
    fresh.mountOrb(document.createElement('div'), opts).destroy();
    expect(first).toBeGreaterThan(0);
    expect(asked.mock.calls.length).toBe(first);
    asked.mockRestore();
  });
});

describe('Orbe v4 : un seul moteur par page', () => {
  const opts = { state: 'stopped', look: 'aura', dark: false, size: 24 } as const;
  /** Moteur factice : journal des ouvertures, des arrêts et des libérations. */
  const setup = async () => {
    vi.resetModules();
    const log: string[] = [];
    vi.doMock('three', () => ({}));
    vi.doMock('./engine.js', () => ({
      createEngine: () => {
        const id = log.filter((x) => x.startsWith('ouvre')).length + 1;
        log.push(`ouvre ${id}`);
        const noop = () => undefined;
        return {
          manual: (on: boolean) => log.push(on ? `arrête ${id}` : `reprend ${id}`),
          destroy: () => log.push(`libère ${id}`),
          setState: (s: string) => log.push(`état ${s}`),
          setLook: noop,
          setDark: noop,
          setVoice: noop,
          setListen: noop,
          setVisible: noop,
          settle: () => log.push('sans transition si réduit'),
        };
      },
    }));
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame'] });
    const { mountOrb: mount } = await import('./orb');
    const open = async (o: Parameters<typeof mount>[1] = opts) => {
      const host = document.createElement('div');
      const orb = mount(host, o);
      // Chargement à la demande (imports), puis attente du prochain affichage
      await vi.waitFor(async () => {
        await vi.advanceTimersByTimeAsync(50);
        expect(host.querySelector<HTMLElement>('.fd-orb')!.dataset.gl).not.toBe('loading');
      });
      return { orb, host, root: host.querySelector<HTMLElement>('.fd-orb')! };
    };
    return { log, open, mount };
  };
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.doUnmock('three');
    vi.doUnmock('./engine.js');
  });

  it('orbe retirée puis une autre montée : même moteur, à son nouvel état, sans rien rouvrir', async () => {
    const { log, open, mount } = await setup();
    const a = await open();
    const canvas = a.host.querySelector('canvas');
    a.orb.destroy();
    expect(a.host.childElementCount).toBe(0);
    expect(log).toEqual(['ouvre 1', 'arrête 1']);
    // Dès le montage : ni chargement, ni attente
    const host = document.createElement('div');
    const b = mount(host, { ...opts, state: 'thinking' });
    expect(b.engine).not.toBeNull();
    expect(host.querySelector('canvas')).toBe(canvas);
    expect(host.querySelector<HTMLElement>('.fd-orb')!.dataset.gl).toBe('on');
    expect(log.slice(2)).toEqual(['arrête 1', 'état thinking', 'sans transition si réduit', 'reprend 1']);
    // Globe CSS le temps de la première image, puis fondu
    const stage = host.querySelector('.fd-orb__stage')!;
    expect(stage.classList.contains('gl-ok')).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(stage.classList.contains('gl-ok')).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(log.some((x) => x.startsWith('libère'))).toBe(false);
  });
  it('sans nouvelle orbe : la carte graphique est libérée après un délai, et un moteur neuf sert ensuite', async () => {
    const { log, open } = await setup();
    const a = await open();
    a.orb.destroy();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(log).not.toContain('libère 1');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(log).toContain('libère 1');
    const b = await open();
    expect(b.root.dataset.gl).toBe('on');
    expect(log).toContain('ouvre 2');
  });
  it('deux orbes à la fois : la dernière prend le moteur, l’autre garde un globe CSS', async () => {
    const { log, open } = await setup();
    const a = await open();
    const b = await open();
    expect([a.root.dataset.gl, b.root.dataset.gl]).toEqual(['off', 'on']);
    expect(a.orb.engine).toBeNull();
    expect(a.host.querySelector('.fd-orb__fallback')).not.toBeNull();
    expect(log.filter((x) => x.startsWith('ouvre'))).toEqual(['ouvre 1']);
    a.orb.destroy();
    expect(b.orb.engine).not.toBeNull();
  });
});
