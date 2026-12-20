// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { frameOffset, watchFrames } from './frames';

describe('watchFrames : clics dans un cadre', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const focusInto = (frame: HTMLIFrameElement) => {
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => frame });
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(1);
  };

  it('cadre du même site : l’appui est transmis avec son cadre, sans annonce', () => {
    document.body.innerHTML = '<iframe id="f"></iframe>';
    const frame = document.getElementById('f') as HTMLIFrameElement;
    const inside = vi.fn();
    const outside = vi.fn();
    const stop = watchFrames({ inside, outside });
    frame.contentDocument!.dispatchEvent(new Event('pointerdown'));
    expect(inside).toHaveBeenCalledTimes(1);
    expect(inside.mock.calls[0]![1]).toBe(frame);
    focusInto(frame);
    expect(outside).not.toHaveBeenCalled();
    stop();
    frame.contentDocument!.dispatchEvent(new Event('pointerdown'));
    expect(inside).toHaveBeenCalledTimes(1);
  });
  it('cadre non écouté : annoncé quand le focus y entre, une seule fois par cadre', () => {
    document.body.innerHTML = '<iframe id="a"></iframe><iframe id="b"></iframe>';
    const [a, b] = [...document.querySelectorAll('iframe')] as [HTMLIFrameElement, HTMLIFrameElement];
    // Autre site : le navigateur refuse la lecture du document
    Object.defineProperty(a, 'contentDocument', {
      get: () => {
        throw new Error('SecurityError');
      },
    });
    const outside = vi.fn();
    const stop = watchFrames({ inside: vi.fn(), outside });
    focusInto(a);
    focusInto(a);
    expect(outside).toHaveBeenCalledTimes(1);
    expect(outside.mock.calls[0]![0]).toBe(a);
    // Le cadre du même site, lui, est écouté : pas d'annonce
    focusInto(b);
    expect(outside).toHaveBeenCalledTimes(1);
    stop();
  });
  it('focus passé d’un cadre à un autre, sans évènement pour la fenêtre : annoncé quand même', () => {
    document.body.innerHTML = '<iframe id="f"></iframe>';
    const frame = document.getElementById('f') as HTMLIFrameElement;
    const outside = vi.fn();
    const stop = watchFrames({ outside });
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => frame });
    vi.advanceTimersByTime(500);
    expect(outside).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(outside).toHaveBeenCalledTimes(1);
    stop();
  });
  it('mode qui n’écoute aucun cadre : même un cadre du même site est annoncé', () => {
    document.body.innerHTML = '<iframe id="f"></iframe>';
    const frame = document.getElementById('f') as HTMLIFrameElement;
    const outside = vi.fn();
    const stop = watchFrames({ outside });
    focusInto(frame);
    expect(outside).toHaveBeenCalledTimes(1);
    stop();
  });
  it('frameOffset : place du contenu du cadre, bordure comprise', () => {
    document.body.innerHTML = '<iframe id="f"></iframe>';
    const frame = document.getElementById('f') as HTMLIFrameElement;
    frame.getBoundingClientRect = () => ({ left: 100, top: 40 }) as DOMRect;
    Object.defineProperty(frame, 'clientLeft', { value: 2 });
    Object.defineProperty(frame, 'clientTop', { value: 2 });
    expect(frameOffset(frame)).toEqual({ left: 102, top: 42 });
  });
});
