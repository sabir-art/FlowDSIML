// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import fr from '../../locales/fr.json';
import { fakeName, isIgnored, missedByStep, missedNames, namesInPage, setIgnored } from './missedNames';

/** Noms fictifs. */
const op = (kind: string, sel: string, value?: string) =>
  ({ id: `o-${kind}`, op: kind, sel, scope: 'step', value }) as Parameters<typeof namesInPage>[1][number];

describe('noms oubliés par la détection d’avant', () => {
  it('accents et apostrophes seulement : un nom déjà vu à la capture n’est pas redit', () => {
    expect(missedNames('Suivi par Élodie LEFÈVRE et Camille DURAND')).toEqual(['Élodie LEFÈVRE']);
    expect(missedNames('Marie ANDRÉ')).toEqual(['Marie ANDRÉ']);
    expect(missedNames('Zoé D’ALMEIDA')).toEqual(['Zoé D’ALMEIDA']);
    expect(missedNames('Any JSX')).toEqual([]);
  });
  it('page HTML : lisible, puis masquée à la capture ou dans l’éditeur', () => {
    const page =
      '<body><p id="a">Élodie LEFÈVRE</p><p data-fd-blurred="">Marie ANDRÉ</p><script>"Hélène BENOÎT"</script></body>';
    expect(namesInPage(page, [])).toEqual(['Élodie LEFÈVRE']);
    for (const k of ['blur', 'mask', 'hide', 'remove']) expect(namesInPage(page, [op(k, '#a')])).toEqual([]);
    expect(namesInPage(page, [op('text', '#a', 'Client')])).toEqual([]);
    expect(namesInPage(page, [op('text', '#a', 'Éric ÇELIK')])).toEqual(['Éric ÇELIK']);
    expect(namesInPage(page, [op('hide', 'body')])).toEqual([]);
    expect(namesInPage(page, [op('blur', '#[')])).toEqual(['Élodie LEFÈVRE']);
  });
  it('par étape : titre, bulles et page ; un même nom compte une fois', () => {
    const s = (id: string, title: string, html_path: string | null = null) => ({
      id,
      title,
      kind: html_path ? ('html' as const) : ('image' as const),
      html_path,
      html_ops: [],
      element_meta: {},
    });
    expect(
      missedByStep(
        [s('1', 'Cliquez sur « Élodie LEFÈVRE »'), s('2', 'Fiche', 'p'), s('3', 'Accueil')],
        [
          { step_id: '1', title: '', body: '<p>Fiche d’<b>Élodie</b> LEFÈVRE</p>' },
          { step_id: '3', title: 'Bonjour', body: null },
        ],
        new Map([['p', '<p>Élodie LEFÈVRE</p><p>Marie ANDRÉ</p>']]),
      ),
    ).toEqual([1, 2, 0]);
  });
  it('ED-07-a : nom fictif stable, jamais repéré à son tour', () => {
    const fakes = fr.editor.detect.fakeNames.split(', ');
    for (const n of ['Élodie LEFÈVRE', 'Marie ANDRÉ', 'Zoé D’ALMEIDA', 'Éric ÇELIK']) {
      expect(fakes).toContain(fakeName(n, fakes));
      expect(fakeName(n, fakes)).toBe(fakeName(n, fakes));
    }
    for (const f of fakes) expect(missedNames(`Suivi par ${f}, lundi`)).toEqual([]);
  });
  it('ED-07 : un nom ignoré le reste tant que son texte ne change pas, et peut revenir ; le nom n’est pas écrit', () => {
    const step = {
      id: '1',
      title: '',
      kind: 'html' as const,
      html_path: 'p',
      html_ops: [],
      element_meta: { pii: [{ type: 'email', blurred: true }] },
    };
    const page = (nom: string) => new Map([['p', `<p>${nom}</p><p>Marie ANDRÉ</p>`]]);
    const off = { ...step, element_meta: setIgnored(step, 'Élodie LEFÈVRE', true) };
    expect(JSON.stringify(off.element_meta)).not.toContain('LEFÈVRE');
    expect((off.element_meta as { pii: unknown[] }).pii).toHaveLength(2);
    expect(isIgnored(off, 'Élodie LEFÈVRE')).toBe(true);
    expect(missedByStep([step], [], page('Élodie LEFÈVRE'))).toEqual([2]);
    expect(missedByStep([off], [], page('Élodie LEFÈVRE'))).toEqual([1]);
    expect(missedByStep([off], [], page('Élodie LEFÈBVRE'))).toEqual([2]);
    expect(setIgnored(off, 'Élodie LEFÈVRE', true)).toEqual(off.element_meta);
    expect(setIgnored(off, 'Élodie LEFÈVRE', false)).toEqual(step.element_meta);
  });
});
