// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { freezeScroll, scrollValue } from './htmlScroll';

describe('scrollValue : format convenu avec le nettoyage', () => {
  it('deux entiers arrondis, sans espace', () => {
    expect(scrollValue(480.4, 0)).toBe('480,0');
    expect(scrollValue(0, 12.6)).toBe('0,13');
  });
  it('zone non défilée : pas d’attribut', () => {
    expect(scrollValue(0, 0)).toBeNull();
    expect(scrollValue(0.2, 0)).toBeNull();
  });
  it('page de droite à gauche : gauche négative écrite 0', () => {
    expect(scrollValue(300, -120)).toBe('300,0');
    expect(scrollValue(0, -120)).toBeNull();
  });
  it('7 chiffres au plus', () => {
    expect(scrollValue(123456789, 0)).toBe('9999999,0');
  });
});

describe('freezeScroll : attribut posé sur la copie', () => {
  const scrolled = (el: Element, top: number, left = 0) => {
    Object.defineProperty(el, 'scrollTop', { value: top, configurable: true });
    Object.defineProperty(el, 'scrollLeft', { value: left, configurable: true });
  };
  it('zone interne défilée marquée ; html, body et zones immobiles laissés', () => {
    document.body.innerHTML = '<div id="grille"><p>a</p></div><div id="fixe"></div>';
    scrolled(document.documentElement, 200);
    scrolled(document.body, 200);
    scrolled(document.getElementById('grille')!, 480);
    const copy = document.documentElement.cloneNode(true) as HTMLElement;
    const map = new Map<Node, Node>([
      [document.documentElement, copy],
      [document.body, copy.querySelector('body')!],
      [document.getElementById('grille')!, copy.querySelector('#grille')!],
      [document.getElementById('fixe')!, copy.querySelector('#fixe')!],
    ]);
    expect(freezeScroll(map)).toBe(1);
    expect(copy.querySelector('#grille')!.getAttribute('data-fd-scroll')).toBe('480,0');
    expect(copy.hasAttribute('data-fd-scroll')).toBe(false);
    expect(copy.querySelector('body')!.hasAttribute('data-fd-scroll')).toBe(false);
    expect(copy.querySelector('#fixe')!.hasAttribute('data-fd-scroll')).toBe(false);
  });
});
