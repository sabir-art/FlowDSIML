import { act, createElement, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VarTextField } from './VarTextField';

/**
 * main rouge du 10/12 (enregistrement-echec) : `setEditable` de Tiptap émettait « update » par défaut, et
 * `onUpdate` réécrivait en base une valeur inchangée quand le champ passait de lecture seule à modifiable ou que
 * l'éditeur était recréé (libellé chargé après coup). Le champ n'appelle `onChange` que sur une vraie saisie.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

type Props = ComponentProps<typeof VarTextField>;
function render(props: Props) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const draw = (p: Props) =>
    act(() => root!.render(createElement(MemoryRouter, null, createElement(VarTextField, p))));
  draw(props);
  return draw;
}

describe('VarTextField : aucune écriture sans saisie', () => {
  it('passer de lecture seule à modifiable (et retour) n’appelle jamais onChange', async () => {
    const onChange = vi.fn();
    const base: Props = { id: 'f', label: 'Nom', value: 'Écran 1', onChange, catalog: [], singleLine: true };
    const draw = render({ ...base, disabled: true });
    await act(async () => undefined);
    draw({ ...base, disabled: false });
    draw({ ...base, disabled: true });
    await act(async () => undefined);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('éditeur recréé (libellé chargé après coup) : onChange n’est pas appelé', async () => {
    const onChange = vi.fn();
    const base: Props = { id: 'f', label: 'editor.stepSec.name', value: 'Écran 1', onChange, catalog: [] };
    const draw = render(base);
    await act(async () => undefined);
    draw({ ...base, label: 'Nom de l’étape' });
    await act(async () => undefined);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('VarTextField sur une ligne : texte simple', () => {
  const area = () => document.getElementById('f')!;
  it('les * et les crochets restent des caractères, la variable devient une pastille', async () => {
    render({
      id: 'f',
      label: 'Texte',
      value: 'a *b* **c** [d](https://exemple.example) {{company}}',
      onChange: vi.fn(),
      catalog: [],
      singleLine: true,
    });
    await act(async () => undefined);
    expect(area().textContent).toContain('a *b* **c** [d](https://exemple.example) ');
    expect(area().querySelectorAll('.var-chip')).toHaveLength(1);
  });

  it('erreur signalée pendant la frappe : le champ reste le même (focus gardé)', async () => {
    const base: Props = {
      id: 'f',
      label: 'Texte',
      value: 'abc',
      onChange: vi.fn(),
      catalog: [],
      singleLine: true,
    };
    const draw = render(base);
    await act(async () => undefined);
    const before = area();
    draw({ ...base, invalid: true });
    await act(async () => undefined);
    expect(area()).toBe(before);
    expect(before.getAttribute('aria-invalid')).toBe('true');
    draw(base);
    await act(async () => undefined);
    expect(before.hasAttribute('aria-invalid')).toBe(false);
  });
});
