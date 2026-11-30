// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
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
});
