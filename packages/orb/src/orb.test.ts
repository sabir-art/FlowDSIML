// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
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

describe('Orbe v4 : libération du moteur', () => {
  it('retiré : arrêté et enlevé tout de suite, contexte libéré après l’affichage ou avant le moteur suivant', async () => {
    vi.resetModules();
    const log: string[] = [];
    let n = 0;
    vi.doMock('three', () => ({}));
    vi.doMock('./engine.js', () => ({
      createEngine: () => {
        const id = ++n;
        log.push(`ouvre ${id}`);
        return { manual: () => log.push(`arrête ${id}`), destroy: () => log.push(`libère ${id}`) };
      },
    }));
    const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext;
    const asked = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl);
    // Affichages déclenchés à la main
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((f) => frames.push(f));
    const paint = async () => {
      frames.splice(0).forEach((f) => f(0));
      await new Promise((r) => setTimeout(r, 20));
    };
    const fresh = await import('./orb');
    const opts = { state: 'stopped', look: 'aura', dark: false, size: 24 } as const;
    const host = document.createElement('div');
    const open = async () => {
      const h = fresh.mountOrb(host, opts);
      await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));
      return h;
    };
    const first = await open();
    await paint();
    first.destroy();
    expect(host.childElementCount).toBe(0);
    expect(log).toEqual(['ouvre 1', 'arrête 1']);
    await paint();
    expect(log).toEqual(['ouvre 1', 'arrête 1', 'libère 1']);

    // Le moteur suivant s'ouvre à l'affichage même où l'ancien devait être libéré : un seul contexte vivant
    const second = await open();
    await paint();
    const third = await open();
    second.destroy();
    await paint();
    expect(log.slice(3)).toEqual(['ouvre 2', 'arrête 2', 'libère 2', 'ouvre 3']);
    third.destroy();
    asked.mockRestore();
    raf.mockRestore();
    vi.doUnmock('three');
    vi.doUnmock('./engine.js');
  });
});
