// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectTargets, MAX_TARGETS, prepareTargets, roleOf, type RawTarget } from './targets';

const vp = { width: 1000, height: 500 };
const raw = (left: number, top: number, label: string, role: RawTarget['role'] = 'button'): RawTarget => ({
  rect: { left, top, width: 100, height: 20 },
  label,
  role,
});

describe('AGENT-01 : cibles enregistrées à l’envoi', () => {
  it('boîtes relatives à la fenêtre, identifiants t1… dans l’ordre de lecture', () => {
    const t = prepareTargets([raw(500, 100, 'Exporter'), raw(10, 10, 'Accueil', 'link')], vp, []);
    expect(t).toEqual([
      { id: 't1', rect: { x: 0.01, y: 0.02, w: 0.1, h: 0.04 }, label: 'Accueil', role: 'link' },
      { id: 't2', rect: { x: 0.5, y: 0.2, w: 0.1, h: 0.04 }, label: 'Exporter', role: 'button' },
    ]);
  });
  it('retire une cible sous une zone floutée', () => {
    const t = prepareTargets([raw(10, 10, 'Jean Martin'), raw(500, 100, 'Exporter')], vp, [
      { x: 0, y: 0, w: 0.2, h: 0.1 },
    ]);
    expect(t.map((x) => x.label)).toEqual(['Exporter']);
  });
  it('retire une cible dont le libellé contient une donnée personnelle', () => {
    const t = prepareTargets(
      [
        raw(10, 10, 'Écrire à camille.durand@exemple.fr'),
        raw(10, 60, 'Appeler le 06 12 34 56 78'),
        raw(10, 110, 'IBAN : FR76 3000 6000 0112 3456 7890 189'),
        raw(10, 160, 'Paramètres'),
      ],
      vp,
      [],
    );
    expect(t.map((x) => x.label)).toEqual(['Paramètres']);
  });
  it('sans libellé ou hors de la fenêtre : ignorée ; doublons retirés ; libellé nettoyé et borné', () => {
    const t = prepareTargets(
      [
        raw(10, 10, '   '),
        raw(2000, 10, 'Hors champ'),
        raw(10, 10, '  Créer\n un   projet '),
        raw(11, 11, 'Créer un projet (doublon)'),
        raw(10, 100, 'x'.repeat(200)),
      ],
      vp,
      [],
    );
    expect(t.map((x) => x.label.length <= 80 && x.label)).toEqual(['Créer un projet', 'x'.repeat(80)]);
  });
  it('60 cibles au plus, les plus grandes gardées ; rôle inconnu → other', () => {
    const many: RawTarget[] = Array.from({ length: 80 }, (_, i) => ({
      rect: { left: (i % 10) * 100, top: Math.floor(i / 10) * 60, width: 10 + i, height: 10 },
      label: `Élément ${i}`,
      role: (i === 79 ? 'inconnu' : 'button') as RawTarget['role'],
    }));
    const t = prepareTargets(many, vp, []);
    expect(t).toHaveLength(MAX_TARGETS);
    expect(t.some((x) => x.label === 'Élément 0')).toBe(false);
    expect(t.find((x) => x.label === 'Élément 79')?.role).toBe('other');
    // Taille ajoutée au plafond : moins de 10 Ko
    expect(JSON.stringify(t).length).toBeLessThan(10_000);
  });
  it('ancienne capture sans relevé : aucune cible', () => {
    expect(prepareTargets(undefined, vp, [])).toEqual([]);
  });
});

describe('AGENT-01 : relevé dans la page', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });
  /** jsdom ne calcule pas la mise en page : boîte lue dans data-box="left,top,width,height". */
  const layout = () =>
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [l, t, w, h] = (this.getAttribute('data-box') ?? '0,0,0,0').split(',').map(Number);
      return { left: l, top: t, width: w, height: h, right: l! + w!, bottom: t! + h!, x: l, y: t } as DOMRect;
    });

  it('rôles déduits de la balise ou du role explicite', () => {
    document.body.innerHTML = `<a href="#">a</a><button>b</button><input type="checkbox"><input type="email">
      <select></select><div role="tab">t</div><div role="menuitemradio">m</div><div role="grid">g</div>`;
    expect([...document.body.children].map(roleOf)).toEqual([
      'link',
      'button',
      'checkbox',
      'textbox',
      'combobox',
      'tab',
      'menuitem',
      'other',
    ]);
  });

  it('éléments visibles avec libellé, jamais la valeur d’un champ ni l’interface de l’extension', () => {
    layout();
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 500);
    document.body.innerHTML = `
      <button data-box="10,10,100,30">Exporter</button>
      <a href="#" data-box="990,480,40,40">Aide</a>
      <input data-box="10,60,200,30" aria-label="Rechercher" value="secret saisi">
      <button data-box="10,100,100,30" style="visibility:hidden">Caché</button>
      <button data-box="10,600,100,30">Sous la fenêtre</button>
      <button data-box="10,140,2,2">Minuscule</button>
      <div data-fd-ui=""><button data-box="10,180,100,30">Barre de capture</button></div>
      <div aria-hidden="true"><button data-box="10,220,100,30">Masqué</button></div>
      <button data-box="10,260,100,30"></button>`;
    const t = collectTargets();
    expect(t.map((x) => x.label)).toEqual(['Exporter', 'Aide', 'Rechercher']);
    expect(JSON.stringify(t)).not.toContain('secret saisi');
    // Boîte coupée au bord de la fenêtre
    expect(t[1]!.rect).toEqual({ left: 990, top: 480, width: 10, height: 20 });
    vi.unstubAllGlobals();
  });
});
