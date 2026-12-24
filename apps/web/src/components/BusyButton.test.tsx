// @vitest-environment jsdom
import { act, createElement, type FormEvent } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BusyButton } from './BusyButton';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

function render(busy: boolean, disabled = false) {
  const onClick = vi.fn();
  const onSubmit = vi.fn((e: FormEvent) => e.preventDefault());
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  act(() =>
    root!.render(
      createElement(
        'form',
        { onSubmit },
        createElement(
          BusyButton,
          { type: 'submit', variant: 'danger', busy, busyLabel: 'Suppression…', disabled, onClick },
          'Supprimer',
        ),
      ),
    ),
  );
  return { btn: host.querySelector('button')!, onClick, onSubmit };
}

describe('BusyButton', () => {
  it('occupé : aria-busy, libellé gardé, texte en cours annoncé, jamais désactivé, ni clic ni envoi du formulaire', () => {
    const { btn, onClick, onSubmit } = render(true, true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn.disabled).toBe(false);
    expect(btn.hasAttribute('aria-disabled')).toBe(false);
    expect(btn.textContent).toBe('Supprimer');
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Suppression…');
    expect(btn.querySelector('svg.spin')).not.toBeNull();
    act(() => btn.click());
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('au repos : le clic agit et envoie le formulaire', () => {
    const { btn, onClick, onSubmit } = render(false);
    expect(btn.hasAttribute('aria-busy')).toBe(false);
    act(() => btn.click());
    expect(onClick).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledOnce();
  });
  it('indisponible : vraiment désactivé', () => {
    expect(render(false, true).btn.disabled).toBe(true);
  });
});
